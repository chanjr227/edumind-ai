const prisma = require("../config/prisma");
const getGeminiClient = require("../config/gemini");

const EXAM_STATUSES = ["DRAFT", "PUBLISHED", "CLOSED"];
const QUESTION_TYPES = ["MULTIPLE_CHOICE", "TRUE_FALSE"];

const parsePositiveInt = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const normalizeQuestions = (questions) => {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw Object.assign(new Error("Minimal satu soal wajib ditambahkan."), {
      status: 400,
    });
  }

  return questions.map((question, index) => {
    if (
      typeof question.prompt !== "string" ||
      !question.prompt.trim() ||
      typeof question.correctAnswer !== "string" ||
      !question.correctAnswer.trim()
    ) {
      throw Object.assign(new Error(`Soal nomor ${index + 1} tidak lengkap.`), {
        status: 400,
      });
    }

    const type = QUESTION_TYPES.includes(question.type)
      ? question.type
      : "MULTIPLE_CHOICE";

    if (type === "MULTIPLE_CHOICE") {
      if (
        !Array.isArray(question.options) ||
        question.options.length < 2 ||
        question.options.some(
          (option) => typeof option !== "string" || !option.trim(),
        )
      ) {
        throw Object.assign(
          new Error(`Pilihan soal nomor ${index + 1} tidak valid.`),
          { status: 400 },
        );
      }
      if (!question.options.includes(question.correctAnswer)) {
        throw Object.assign(
          new Error(`Jawaban benar soal nomor ${index + 1} tidak ada di pilihan.`),
          { status: 400 },
        );
      }
    } else if (!["true", "false"].includes(question.correctAnswer.toLowerCase())) {
      throw Object.assign(
        new Error(`Jawaban benar soal nomor ${index + 1} harus true atau false.`),
        { status: 400 },
      );
    }

    const points = parsePositiveInt(question.points) ?? 1;

    return {
      type,
      prompt: question.prompt.trim(),
      options:
        type === "MULTIPLE_CHOICE"
          ? question.options.map((option) => option.trim())
          : ["true", "false"],
      correctAnswer: question.correctAnswer.trim(),
      points,
      order: index,
    };
  });
};

const validateExamPayload = (body) => {
  if (
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 200
  ) {
    throw Object.assign(new Error("Judul ujian tidak valid."), { status: 400 });
  }

  const courseId = parsePositiveInt(body.courseId);
  const durationMinutes = parsePositiveInt(body.durationMinutes);
  const passingScore = Number(body.passingScore ?? 70);

  if (!courseId || !durationMinutes) {
    throw Object.assign(
      new Error("Course dan durasi ujian harus berupa angka positif."),
      { status: 400 },
    );
  }
  if (
    !Number.isFinite(passingScore) ||
    passingScore < 0 ||
    passingScore > 100
  ) {
    throw Object.assign(new Error("Nilai kelulusan harus antara 0 sampai 100."), {
      status: 400,
    });
  }

  return {
    courseId,
    title: body.title.trim(),
    description:
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : null,
    durationMinutes,
    passingScore: Math.round(passingScore),
    startAt: body.startAt ? new Date(body.startAt) : null,
    endAt: body.endAt ? new Date(body.endAt) : null,
    shuffleQuestions: Boolean(body.shuffleQuestions),
    shuffleOptions: Boolean(body.shuffleOptions),
  };
};

const validateDateRange = (payload) => {
  if (
    (payload.startAt && Number.isNaN(payload.startAt.getTime())) ||
    (payload.endAt && Number.isNaN(payload.endAt.getTime()))
  ) {
    throw Object.assign(new Error("Format tanggal ujian tidak valid."), {
      status: 400,
    });
  }
  if (payload.startAt && payload.endAt && payload.endAt <= payload.startAt) {
    throw Object.assign(new Error("Tanggal selesai harus setelah tanggal mulai."), {
      status: 400,
    });
  }
};

const parseGeneratedQuestionJson = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    throw Object.assign(new Error("Gemini tidak menghasilkan soal."), {
      status: 502,
    });
  }

  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");

  try {
    return JSON.parse(cleaned);
  } catch {
    throw Object.assign(
      new Error("Gemini menghasilkan format soal yang tidak valid."),
      { status: 502 },
    );
  }
};

const generateExamQuestionsFromPdfs = async (req, res) => {
  try {
    const documentIds = Array.isArray(req.body.documentIds)
      ? [...new Set(req.body.documentIds.map(Number).filter((id) =>
          Number.isSafeInteger(id) && id > 0,
        ))]
      : [];
    const questionCount = Number(req.body.questionCount ?? 10);
    const type = typeof req.body.type === "string"
      ? req.body.type
      : "MIXED";
    const topic =
      typeof req.body.topic === "string" && req.body.topic.trim()
        ? req.body.topic.trim().slice(0, 500)
        : "";

    if (documentIds.length === 0 || documentIds.length > 10) {
      return res.status(400).json({
        success: false,
        message: "Pilih antara 1 sampai 10 dokumen PDF.",
      });
    }
    if (
      !Number.isInteger(questionCount) ||
      questionCount < 1 ||
      questionCount > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Jumlah soal harus antara 1 sampai 50.",
      });
    }
    if (!["MIXED", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Tipe soal tidak valid.",
      });
    }

    const documents = await prisma.ragDocument.findMany({
      where: {
        id: { in: documentIds },
        userId: req.user.id,
        status: "READY",
      },
      include: {
        chunks: {
          orderBy: [{ chunkIndex: "asc" }],
          select: {
            chunkIndex: true,
            content: true,
          },
        },
      },
    });

    if (documents.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Tidak ada PDF READY yang dipilih.",
      });
    }

    const contextParts = [];
    let contextLength = 0;
    const contextLimit = 28000;
    const maxCharsPerDocument = Math.floor(contextLimit / documents.length);

    for (const document of documents) {
      let documentChars = 0;
      const documentChunks = document.chunks;

      if (documentChunks.length === 0) continue;

      const stride = Math.max(
        1,
        Math.floor(documentChunks.length / Math.max(1, 12)),
      );

      for (let index = 0; index < documentChunks.length && documentChars < maxCharsPerDocument; index += stride) {
        const chunk = documentChunks[index];
        const remainingDocument = maxCharsPerDocument - documentChars;
        const remainingTotal = contextLimit - contextLength;
        const allowedLength = Math.min(remainingDocument, remainingTotal);

        if (allowedLength <= 0) break;

        const content = chunk.content.slice(0, allowedLength).trim();
        if (!content) continue;

        contextParts.push(
          `DOKUMEN: ${document.originalName}\nBAGIAN: ${chunk.chunkIndex + 1}\n${content}`,
        );
        documentChars += content.length;
        contextLength += content.length;
      }
    }

    if (contextParts.length === 0) {
      return res.status(400).json({
        success: false,
        message: "PDF yang dipilih tidak memiliki materi yang dapat dibaca.",
      });
    }

    const prompt = `
Kamu adalah pembuat soal ujian edukatif.
Buat tepat ${questionCount} soal dalam Bahasa Indonesia.
Tipe soal yang diminta: ${type}.
Topik tambahan: ${topic || "Mengikuti materi PDF secara umum"}.

ATURAN WAJIB:
1. Semua soal dan jawaban hanya boleh berasal dari konteks PDF.
2. Sebarkan soal secara proporsional ke semua PDF yang dipilih.
3. Jangan mengarang fakta.
4. Untuk pilihan ganda, buat tepat 4 pilihan dan tentukan correctAnswer persis sama dengan salah satu pilihan.
5. Untuk benar/salah, correctAnswer harus berupa "true" atau "false".
6. Untuk tipe MIXED, campur pilihan ganda dan benar/salah.
7. Setiap soal memiliki points bernilai 1 sampai 5.
8. Buat difficulty dengan nilai mudah, sedang, atau sulit.
9. Gunakan format JSON saja, tanpa markdown atau teks pembuka.
10. Kembalikan objek dengan field:
{
  "questions": [
    {
      "type": "MULTIPLE_CHOICE",
      "prompt": "...",
      "options": ["...", "...", "...", "..."],
      "correctAnswer": "...",
      "points": 1,
      "difficulty": "sedang"
    }
  ]
}

KONTEKS PDF:
${contextParts.join("\n\n---\n\n")}
`;

    const ai = await getGeminiClient();
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        systemInstruction:
          "Kamu adalah pembuat soal ujian. Jawab hanya dengan JSON yang valid dan berdasarkan PDF.",
        temperature: 0.35,
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
      },
    });

    const parsed = parseGeneratedQuestionJson(response.text);
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw Object.assign(new Error("Gemini tidak mengembalikan daftar soal."), {
        status: 502,
      });
    }

    const normalized = [];
    for (const [index, question] of parsed.questions.entries()) {
      if (
        typeof question.prompt !== "string" ||
        !question.prompt.trim() ||
        typeof question.correctAnswer !== "string"
      ) {
        continue;
      }

      const questionType = QUESTION_TYPES.includes(question.type)
        ? question.type
        : "MULTIPLE_CHOICE";

      let options = [];
      if (questionType === "MULTIPLE_CHOICE") {
        if (
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          question.options.some(
            (option) => typeof option !== "string" || !option.trim(),
          )
        ) {
          continue;
        }
        options = question.options.map((option) => option.trim());
        if (!options.includes(question.correctAnswer.trim())) {
          continue;
        }
      } else {
        if (
          !["true", "false"].includes(
            question.correctAnswer.trim().toLowerCase(),
          )
        ) {
          continue;
        }
        options = ["true", "false"];
      }

      normalized.push({
        type: questionType,
        prompt: question.prompt.trim(),
        options,
        correctAnswer: question.correctAnswer.trim(),
        points: Number.isInteger(question.points)
          ? Math.min(5, Math.max(1, question.points))
          : 1,
        difficulty: ["mudah", "sedang", "sulit"].includes(question.difficulty)
          ? question.difficulty
          : "sedang",
        order: index,
      });
    }

    if (normalized.length === 0) {
      throw Object.assign(new Error("Semua soal hasil AI tidak valid."), {
        status: 502,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Soal berhasil dibuat dari PDF.",
      data: {
        questions: normalized,
        sourceDocuments: documents.map((document) => ({
          id: document.id,
          name: document.originalName,
        })),
      },
    });
  } catch (error) {
    console.error("Generate exam questions error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status
        ? error.message
        : "Gagal membuat soal dari PDF.",
    });
  }
};

const createExam = async (req, res) => {
  try {
    const payload = validateExamPayload(req.body);
    validateDateRange(payload);
    const questions = normalizeQuestions(req.body.questions);

    const course = await prisma.course.findUnique({
      where: { id: payload.courseId },
      select: { id: true },
    });
    if (!course) {
      return res.status(404).json({ success: false, message: "Kursus tidak ditemukan." });
    }

    const exam = await prisma.exam.create({
      data: {
        ...payload,
        createdById: req.user.id,
        questions: { create: questions },
      },
      include: {
        course: { select: { id: true, title: true } },
        questions: { orderBy: { order: "asc" } },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Ujian berhasil dibuat.",
      data: { exam },
    });
  } catch (error) {
    console.error("Create exam error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : "Gagal membuat ujian.",
    });
  }
};

const getAdminExams = async (req, res) => {
  try {
    const status =
      typeof req.query.status === "string" &&
      EXAM_STATUSES.includes(req.query.status)
        ? req.query.status
        : undefined;

    const exams = await prisma.exam.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true } },
        creator: { select: { id: true, name: true } },
        _count: { select: { questions: true, attempts: true } },
      },
    });

    return res.status(200).json({
      success: true,
      data: { total: exams.length, exams },
    });
  } catch (error) {
    console.error("Get admin exams error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil daftar ujian.",
    });
  }
};

const getStudentExams = async (req, res) => {
  try {
    const enrollments = await prisma.courseEnrollment.findMany({
      where: { studentId: req.user.id },
      select: { courseId: true },
    });
    const courseIds = enrollments.map((item) => item.courseId);
    const now = new Date();

    const exams = await prisma.exam.findMany({
      where: {
        courseId: { in: courseIds },
        status: "PUBLISHED",
        OR: [{ startAt: null }, { startAt: { lte: now } }],
        AND: [{ OR: [{ endAt: null }, { endAt: { gte: now } }] }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { questions: true } },
        attempts: {
          where: { studentId: req.user.id },
          select: { id: true, status: true, score: true, submittedAt: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: { total: exams.length, exams },
    });
  } catch (error) {
    console.error("Get student exams error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil daftar ujian.",
    });
  }
};

const getExamDetail = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        course: { select: { id: true, title: true } },
        questions: {
          orderBy: { order: "asc" },
          select:
            req.user.role === "STUDENT"
              ? {
                  id: true,
                  type: true,
                  prompt: true,
                  options: true,
                  points: true,
                  order: true,
                }
              : undefined,
        },
        attempts:
          req.user.role === "STUDENT"
            ? { where: { studentId: req.user.id } }
            : true,
      },
    });

    if (!exam) {
      return res.status(404).json({ success: false, message: "Ujian tidak ditemukan." });
    }
    if (req.user.role === "STUDENT" && exam.status !== "PUBLISHED") {
      return res.status(403).json({ success: false, message: "Ujian belum tersedia." });
    }

    return res.status(200).json({
      success: true,
      data: { exam },
    });
  } catch (error) {
    console.error("Get exam detail error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil detail ujian.",
    });
  }
};

const publishExam = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { _count: { select: { questions: true } } },
    });
    if (!exam) {
      return res.status(404).json({ success: false, message: "Ujian tidak ditemukan." });
    }
    if (exam._count.questions === 0) {
      return res.status(400).json({
        success: false,
        message: "Tambahkan minimal satu soal sebelum mempublish ujian.",
      });
    }

    const updated = await prisma.exam.update({
      where: { id: examId },
      data: { status: "PUBLISHED" },
    });
    return res.status(200).json({
      success: true,
      message: "Ujian berhasil dipublish.",
      data: { exam: updated },
    });
  } catch (error) {
    console.error("Publish exam error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mempublish ujian.",
    });
  }
};

const closeExam = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }
    const exam = await prisma.exam.update({
      where: { id: examId },
      data: { status: "CLOSED" },
    });
    return res.status(200).json({
      success: true,
      message: "Ujian ditutup.",
      data: { exam },
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ success: false, message: "Ujian tidak ditemukan." });
    }
    console.error("Close exam error:", error);
    return res.status(500).json({ success: false, message: "Gagal menutup ujian." });
  }
};

const deleteExam = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }
    await prisma.exam.delete({ where: { id: examId } });
    return res.status(200).json({
      success: true,
      message: "Ujian berhasil dihapus.",
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ success: false, message: "Ujian tidak ditemukan." });
    }
    console.error("Delete exam error:", error);
    return res.status(500).json({ success: false, message: "Gagal menghapus ujian." });
  }
};

const startExamAttempt = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        questions: { orderBy: { order: "asc" } },
      },
    });
    if (!exam || exam.status !== "PUBLISHED") {
      return res.status(404).json({ success: false, message: "Ujian tidak tersedia." });
    }

    const enrollment = await prisma.courseEnrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: req.user.id,
          courseId: exam.courseId,
        },
      },
    });
    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "Anda belum terdaftar pada kursus ujian ini.",
      });
    }

    const now = new Date();
    if (exam.startAt && now < exam.startAt) {
      return res.status(400).json({ success: false, message: "Ujian belum dimulai." });
    }
    if (exam.endAt && now > exam.endAt) {
      return res.status(400).json({ success: false, message: "Ujian sudah berakhir." });
    }

    const existing = await prisma.examAttempt.findUnique({
      where: {
        examId_studentId: {
          examId,
          studentId: req.user.id,
        },
      },
    });
    if (existing?.status === "SUBMITTED") {
      return res.status(409).json({
        success: false,
        message: "Anda sudah mengumpulkan ujian ini.",
        data: { attempt: existing },
      });
    }

    const attempt =
      existing ??
      (await prisma.examAttempt.create({
        data: { examId, studentId: req.user.id },
      }));

    const deadline = new Date(
      attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000,
    );
    if (now > deadline) {
      return res.status(400).json({
        success: false,
        message: "Waktu ujian sudah habis.",
      });
    }

    let questions = exam.questions.map(({ correctAnswer, ...question }) => question);
    if (exam.shuffleQuestions) {
      questions = [...questions].sort(() => Math.random() - 0.5);
    }
    if (exam.shuffleOptions) {
      questions = questions.map((question) => ({
        ...question,
        options: Array.isArray(question.options)
          ? [...question.options].sort(() => Math.random() - 0.5)
          : question.options,
      }));
    }

    return res.status(200).json({
      success: true,
      data: {
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          durationMinutes: exam.durationMinutes,
          passingScore: exam.passingScore,
        },
        attempt,
        deadline,
        questions,
      },
    });
  } catch (error) {
    console.error("Start exam attempt error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal memulai ujian.",
    });
  }
};

const submitExamAttempt = async (req, res) => {
  try {
    const examId = parsePositiveInt(req.params.id);
    if (!examId) {
      return res.status(400).json({ success: false, message: "Exam ID tidak valid." });
    }
    if (!req.body || !Array.isArray(req.body.answers)) {
      return res.status(400).json({
        success: false,
        message: "Daftar jawaban tidak valid.",
      });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { questions: true },
    });
    if (!exam || exam.status !== "PUBLISHED") {
      return res.status(404).json({ success: false, message: "Ujian tidak tersedia." });
    }

    const attempt = await prisma.examAttempt.findUnique({
      where: {
        examId_studentId: {
          examId,
          studentId: req.user.id,
        },
      },
    });
    if (!attempt) {
      return res.status(400).json({
        success: false,
        message: "Mulai ujian terlebih dahulu.",
      });
    }
    if (attempt.status === "SUBMITTED") {
      return res.status(409).json({
        success: false,
        message: "Ujian sudah dikumpulkan.",
      });
    }

    const deadline = new Date(
      attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000,
    );
    if (new Date() > deadline) {
      await prisma.examAttempt.update({
        where: { id: attempt.id },
        data: { status: "SUBMITTED", submittedAt: new Date(), score: 0 },
      });
      return res.status(400).json({
        success: false,
        message: "Waktu ujian sudah habis.",
      });
    }

    const answerMap = new Map(
      req.body.answers
        .filter(
          (item) =>
            item &&
            parsePositiveInt(item.questionId) &&
            typeof item.answer === "string",
        )
        .map((item) => [Number(item.questionId), item.answer.trim()]),
    );

    const totalPoints = exam.questions.reduce(
      (total, question) => total + question.points,
      0,
    );
    let awardedPoints = 0;
    const answerRecords = [];

    for (const question of exam.questions) {
      const answer = answerMap.get(question.id) ?? "";
      const isCorrect =
        answer.length > 0 &&
        answer.toLowerCase() === question.correctAnswer.trim().toLowerCase();
      const pointsAwarded = isCorrect ? question.points : 0;
      awardedPoints += pointsAwarded;
      answerRecords.push({
        questionId: question.id,
        answer,
        isCorrect,
        pointsAwarded,
      });
    }

    const score =
      totalPoints > 0 ? Number(((awardedPoints / totalPoints) * 100).toFixed(2)) : 0;

    const submitted = await prisma.examAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "SUBMITTED",
        score,
        submittedAt: new Date(),
        answers: { create: answerRecords },
      },
      include: { answers: true },
    });

    return res.status(200).json({
      success: true,
      message: "Ujian berhasil dikumpulkan.",
      data: {
        attempt: submitted,
        score,
        passingScore: exam.passingScore,
        passed: score >= exam.passingScore,
      },
    });
  } catch (error) {
    console.error("Submit exam attempt error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengumpulkan ujian.",
    });
  }
};

module.exports = {
  createExam,
  generateExamQuestionsFromPdfs,
  getAdminExams,
  getStudentExams,
  getExamDetail,
  publishExam,
  closeExam,
  deleteExam,
  startExamAttempt,
  submitExamAttempt,
};
