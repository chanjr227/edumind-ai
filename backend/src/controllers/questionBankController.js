const ExcelJS = require("exceljs");
const prisma = require("../config/prisma");

const TEMPLATE_HEADERS = [
  "type",
  "prompt",
  "option1",
  "option2",
  "option3",
  "option4",
  "correctAnswer",
  "points",
  "difficulty",
];

const normalizeDifficulty = (value) => {
  const normalized = String(value ?? "sedang").trim().toLowerCase();
  return ["mudah", "sedang", "sulit"].includes(normalized)
    ? normalized
    : "sedang";
};

const normalizeQuestion = (row, rowNumber) => {
  const type = String(row.type ?? "").trim().toUpperCase();
  const prompt = String(row.prompt ?? "").trim();
  const correctAnswer = String(row.correctAnswer ?? "").trim();
  const points = Number(row.points ?? 1);
  const errors = [];

  if (!prompt) errors.push("Pertanyaan wajib diisi.");
  if (!["MULTIPLE_CHOICE", "TRUE_FALSE"].includes(type)) {
    errors.push("type harus MULTIPLE_CHOICE atau TRUE_FALSE.");
  }
  if (!Number.isInteger(points) || points < 1 || points > 5) {
    errors.push("points harus angka bulat 1 sampai 5.");
  }
  if (!correctAnswer) errors.push("correctAnswer wajib diisi.");

  let options = null;
  if (type === "MULTIPLE_CHOICE") {
    options = [row.option1, row.option2, row.option3, row.option4].map(
      (option) => String(option ?? "").trim(),
    );
    if (options.some((option) => !option)) {
      errors.push("Keempat option wajib diisi untuk pilihan ganda.");
    } else if (!options.includes(correctAnswer)) {
      errors.push("correctAnswer harus persis sama dengan salah satu option.");
    }
  } else if (type === "TRUE_FALSE") {
    options = ["true", "false"];
    const normalizedTrueFalse = String(correctAnswer)
      .trim()
      .toLowerCase();
    const trueFalseAnswer =
      ["benar", "true", "ya"].includes(normalizedTrueFalse)
        ? "true"
        : ["salah", "false", "tidak"].includes(normalizedTrueFalse)
          ? "false"
          : normalizedTrueFalse;
    if (!["true", "false"].includes(trueFalseAnswer)) {
      errors.push("correctAnswer TRUE_FALSE harus true atau false.");
    } else {
      return {
        rowNumber,
        valid: errors.length === 0,
        errors,
        question: {
          type,
          prompt,
          options,
          correctAnswer: trueFalseAnswer,
          points: Number.isInteger(points) ? points : 1,
          difficulty: normalizeDifficulty(row.difficulty),
          source: "EXCEL",
        },
      };
    }
  }

  return {
    rowNumber,
    valid: errors.length === 0,
    errors,
    question: {
      type,
      prompt,
      options,
      correctAnswer,
      points: Number.isInteger(points) ? points : 1,
      difficulty: normalizeDifficulty(row.difficulty),
      source: "EXCEL",
    },
  };
};

const downloadTemplate = async (req, res) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EduMind AI";

  const sheet = workbook.addWorksheet("Question Template");
  sheet.addRow(TEMPLATE_HEADERS);
  sheet.addRow([
    "MULTIPLE_CHOICE",
    "Contoh pertanyaan?",
    "Pilihan A",
    "Pilihan B",
    "Pilihan C",
    "Pilihan D",
    "Pilihan B",
    1,
    "sedang",
  ]);
  sheet.addRow([
    "TRUE_FALSE",
    "Contoh pernyataan benar.",
    "",
    "",
    "",
    "",
    "true",
    1,
    "mudah",
  ]);

  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF3478F6" },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach((column) => {
    column.width = Math.max(14, column.header?.length + 4 || 14);
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="edumind-question-template.xlsx"',
  );
  await workbook.xlsx.write(res);
  res.end();
};

const parseWorkbook = async (filePath) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw Object.assign(new Error("Workbook tidak memiliki sheet."), {
      status: 400,
    });
  }

  const headerRow = sheet.getRow(1);
  const headers = TEMPLATE_HEADERS.map((header, index) =>
    String(headerRow.getCell(index + 1).value ?? "").trim(),
  );

  if (
    headers.length !== TEMPLATE_HEADERS.length ||
    headers.some((header, index) => header !== TEMPLATE_HEADERS[index])
  ) {
    throw Object.assign(
      new Error(
        "Header Excel tidak sesuai template. Unduh template terbaru.",
      ),
      { status: 400 },
    );
  }

  const rows = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = {};
    TEMPLATE_HEADERS.forEach((header, index) => {
      values[header] = row.getCell(index + 1).value;
    });
    if (TEMPLATE_HEADERS.some((header) => values[header] !== null && values[header] !== undefined && String(values[header]).trim())) {
      rows.push(normalizeQuestion(values, rowNumber));
    }
  });

  if (rows.length === 0) {
    throw Object.assign(new Error("File Excel tidak memiliki soal."), {
      status: 400,
    });
  }
  if (rows.length > 500) {
    throw Object.assign(new Error("Maksimal 500 soal per upload."), {
      status: 400,
    });
  }

  return rows;
};

const previewExcelImport = async (req, res) => {
  let filePath = null;
  try {
    const courseId = Number(req.body.courseId);
    if (!Number.isSafeInteger(courseId) || courseId <= 0) {
      return res.status(400).json({
        success: false,
        message: "courseId wajib berupa angka positif.",
      });
    }
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "File Excel wajib dipilih.",
      });
    }

    filePath = req.file.path;
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true },
    });
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Kursus tidak ditemukan.",
      });
    }

    const preview = await parseWorkbook(filePath);
    const validCount = preview.filter((item) => item.valid).length;

    return res.status(200).json({
      success: true,
      message: "Preview Excel berhasil divalidasi.",
      data: {
        course,
        totalRows: preview.length,
        validCount,
        invalidCount: preview.length - validCount,
        rows: preview,
      },
    });
  } catch (error) {
    console.error("Preview Excel import error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status
        ? error.message
        : "Gagal memproses file Excel.",
    });
  } finally {
    if (filePath) {
      const fs = require("fs/promises");
      await fs.unlink(filePath).catch(() => {});
    }
  }
};

const importQuestionBank = async (req, res) => {
  try {
    const courseId = Number(req.body.courseId);
    const questions = req.body.questions;

    if (!Number.isSafeInteger(courseId) || courseId <= 0) {
      return res.status(400).json({
        success: false,
        message: "courseId wajib berupa angka positif.",
      });
    }
    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Minimal satu soal harus dikonfirmasi.",
      });
    }
    if (questions.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Maksimal 500 soal per import.",
      });
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Kursus tidak ditemukan.",
      });
    }

    const normalized = [];
    for (const [index, question] of questions.entries()) {
      const preview = normalizeQuestion(
        {
          type: question.type,
          prompt: question.prompt,
          option1: question.options?.[0],
          option2: question.options?.[1],
          option3: question.options?.[2],
          option4: question.options?.[3],
          correctAnswer: question.correctAnswer,
          points: question.points,
          difficulty: question.difficulty,
        },
        index + 2,
      );
      if (!preview.valid) {
        return res.status(400).json({
          success: false,
          message: `Soal nomor ${index + 1} tidak valid.`,
          data: { errors: preview.errors },
        });
      }
      normalized.push(preview.question);
    }

    const created = await prisma.questionBankItem.createMany({
      data: normalized.map((question) => ({
        courseId,
        createdById: req.user.id,
        type: question.type,
        prompt: question.prompt,
        options: question.options,
        correctAnswer: question.correctAnswer,
        points: question.points,
        difficulty: question.difficulty,
        source: question.source,
      })),
    });

    return res.status(201).json({
      success: true,
      message: `${created.count} soal berhasil ditambahkan ke Question Bank.`,
      data: { importedCount: created.count },
    });
  } catch (error) {
    console.error("Import Question Bank error:", error);
    if (error.code === "P2003") {
      return res.status(400).json({
        success: false,
        message: "Course atau user pembuat soal tidak valid.",
        ...(process.env.NODE_ENV === "development" && {
          error: error.message,
        }),
      });
    }
    return res.status(500).json({
      success: false,
      message: "Gagal mengimpor Question Bank.",
      ...(process.env.NODE_ENV === "development" && {
        error:
          typeof error.message === "string"
            ? error.message
            : "Unknown database error.",
      }),
    });
  }
};

const getQuestionBank = async (req, res) => {
  try {
    const courseId = Number(req.query.courseId);
    if (!Number.isSafeInteger(courseId) || courseId <= 0) {
      return res.status(400).json({
        success: false,
        message: "courseId wajib berupa angka positif.",
      });
    }

    const questions = await prisma.questionBankItem.findMany({
      where: { courseId },
      orderBy: { createdAt: "desc" },
      include: {
        creator: { select: { id: true, name: true } },
      },
    });

    return res.status(200).json({
      success: true,
      data: { total: questions.length, questions },
    });
  } catch (error) {
    console.error("Get Question Bank error:", error);
    return res.status(500).json({
      success: false,
      message: "Gagal mengambil Question Bank.",
    });
  }
};

module.exports = {
  downloadTemplate,
  previewExcelImport,
  importQuestionBank,
  getQuestionBank,
};
