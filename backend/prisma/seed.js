require("dotenv").config();

const prisma = require("../src/config/prisma");
const bcrypt = require("bcryptjs");

const DEMO_COURSE_SLUG = "demo-dasar-pengembangan-web";
const DEMO_TEACHER_EMAIL = "demo.guru@edumind.test";
const demoStudents = [
  { name: "Alya Pratama", email: "demo.murid01@edumind.test" },
  { name: "Bima Saputra", email: "demo.murid02@edumind.test" },
  { name: "Citra Lestari", email: "demo.murid03@edumind.test" },
  { name: "Dimas Wijaya", email: "demo.murid04@edumind.test" },
  { name: "Nadia Putri", email: "demo.murid05@edumind.test" },
];

const demoSections = [
  {
    title: "HTML: Struktur Halaman",
    description: "Mengenal struktur dan elemen dasar HTML.",
    lessons: [
      {
        title: "Mengenal HTML",
        durationMinutes: 8,
        isPreview: true,
        content:
          "<h2>Tujuan pembelajaran</h2><p>HTML digunakan untuk menyusun struktur konten halaman web. Setelah lesson ini, murid dapat mengenali elemen dan atribut HTML.</p><h3>Contoh sederhana</h3><pre><code>&lt;h1&gt;Halo, dunia!&lt;/h1&gt;\n&lt;p&gt;Ini halaman web pertama saya.&lt;/p&gt;</code></pre><p>Elemen heading memberi judul, sedangkan paragraf berisi teks penjelas.</p>",
      },
      {
        title: "Elemen Semantik",
        durationMinutes: 10,
        isPreview: false,
        content:
          "<h2>Gunakan elemen sesuai maknanya</h2><p>Elemen semantik membantu browser dan pembaca memahami bagian halaman.</p><table><thead><tr><th>Elemen</th><th>Fungsi</th></tr></thead><tbody><tr><td>&lt;header&gt;</td><td>Bagian pengantar halaman</td></tr><tr><td>&lt;main&gt;</td><td>Konten utama</td></tr><tr><td>&lt;footer&gt;</td><td>Informasi penutup</td></tr></tbody></table><pre><code>&lt;main&gt;\n  &lt;article&gt;Materi utama&lt;/article&gt;\n&lt;/main&gt;</code></pre>",
      },
      {
        title: "Membuat Formulir",
        durationMinutes: 12,
        isPreview: false,
        content:
          "<h2>Formulir HTML</h2><p>Formulir menerima masukan dari pengguna. Pasangkan label dengan input agar formulir lebih mudah digunakan.</p><pre><code>&lt;label for=\"nama\"&gt;Nama&lt;/label&gt;\n&lt;input id=\"nama\" name=\"nama\" type=\"text\"&gt;</code></pre><p>Atribut <code>name</code> memberi nama data saat formulir dikirim.</p>",
      },
    ],
  },
  {
    title: "CSS: Tampilan Halaman",
    description: "Mengatur warna, jarak, dan tata letak dengan CSS.",
    lessons: [
      {
        title: "Selector dan Properti CSS",
        durationMinutes: 9,
        isPreview: false,
        content:
          "<h2>Memilih elemen untuk diberi gaya</h2><p>Selector menentukan elemen yang akan diubah. Deklarasi berisi nama properti dan nilainya.</p><pre><code>p {\n  color: #1d4ed8;\n  line-height: 1.6;\n}</code></pre><p>Properti <code>color</code> mengatur warna teks, sedangkan <code>line-height</code> mengatur jarak antarbaris.</p>",
      },
      {
        title: "Box Model",
        durationMinutes: 11,
        isPreview: false,
        content:
          "<h2>Memahami box model</h2><p>Setiap elemen dapat dipahami sebagai kotak yang memiliki content, padding, border, dan margin.</p><table><thead><tr><th>Bagian</th><th>Kegunaan</th></tr></thead><tbody><tr><td>Padding</td><td>Jarak di dalam border</td></tr><tr><td>Border</td><td>Garis tepi elemen</td></tr><tr><td>Margin</td><td>Jarak di luar elemen</td></tr></tbody></table><pre><code>.card {\n  padding: 16px;\n  border: 1px solid #cbd5e1;\n  margin: 12px;\n}</code></pre>",
      },
      {
        title: "Tata Letak Responsif",
        durationMinutes: 13,
        isPreview: false,
        content:
          "<h2>Halaman untuk berbagai ukuran layar</h2><p>Flexbox dan media query membantu menyesuaikan tata letak pada ponsel maupun desktop.</p><pre><code>.lesson-list {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));\n  gap: 16px;\n}</code></pre><p>Uji tampilan pada beberapa lebar layar untuk memastikan konten tetap mudah dibaca.</p>",
      },
    ],
  },
];

const examQuestions = [
  {
    prompt: "Apa fungsi utama HTML pada halaman web?",
    options: [
      "Menyusun struktur konten",
      "Mengelola koneksi internet",
      "Mengompres gambar",
      "Menyimpan kata sandi",
    ],
    correctAnswer: "Menyusun struktur konten",
  },
  {
    prompt: "Elemen mana yang paling sesuai untuk konten utama halaman?",
    options: ["<aside>", "<main>", "<footer>", "<small>"],
    correctAnswer: "<main>",
  },
  {
    prompt: "Properti CSS apa yang mengatur warna teks?",
    options: ["font-size", "background", "color", "padding"],
    correctAnswer: "color",
  },
  {
    prompt: "Bagian box model yang memberi jarak di luar border adalah...",
    options: ["content", "padding", "border", "margin"],
    correctAnswer: "margin",
  },
  {
    prompt: "Apa kegunaan media query?",
    options: [
      "Menyesuaikan gaya berdasarkan kondisi layar",
      "Membuat tabel database",
      "Mengirim email otomatis",
      "Mengubah HTML menjadi gambar",
    ],
    correctAnswer: "Menyesuaikan gaya berdasarkan kondisi layar",
  },
];

async function createDemoUser(name, email, role, hashedPassword) {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    if (existingUser.role !== role) {
      throw new Error(
        `Reserved demo email ${email} is already assigned to another role.`,
      );
    }
    return existingUser;
  }

  return prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role,
      isActive: true,
    },
  });
}

async function seedDemoData() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo data seeding is disabled in production.");
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (typeof demoPassword !== "string" || demoPassword.length < 12) {
    throw new Error(
      "Set SEED_DEMO_PASSWORD to a password with at least 12 characters.",
    );
  }

  const hashedPassword = await bcrypt.hash(demoPassword, 12);
  const teacher = await createDemoUser(
    "Guru Demo",
    DEMO_TEACHER_EMAIL,
    "TEACHER",
    hashedPassword,
  );
  const students = await Promise.all(
    demoStudents.map(({ name, email }) =>
      createDemoUser(name, email, "STUDENT", hashedPassword),
    ),
  );

  const existingCourse = await prisma.course.findUnique({
    where: { slug: DEMO_COURSE_SLUG },
    select: { id: true, createdById: true },
  });
  if (existingCourse && existingCourse.createdById !== teacher.id) {
    throw new Error(
      `Reserved demo course slug ${DEMO_COURSE_SLUG} belongs to another teacher.`,
    );
  }

  const publishedAt = new Date();
  const course = await prisma.course.upsert({
    where: { slug: DEMO_COURSE_SLUG },
    update: {
      title: "Demo: Dasar Pengembangan Web",
      description:
        "Materi pengantar HTML dan CSS dengan lesson artikel, progres murid, dan ujian contoh.",
      level: "BEGINNER",
      status: "PUBLISHED",
      publishedAt,
      createdById: teacher.id,
    },
    create: {
      title: "Demo: Dasar Pengembangan Web",
      slug: DEMO_COURSE_SLUG,
      description:
        "Materi pengantar HTML dan CSS dengan lesson artikel, progres murid, dan ujian contoh.",
      level: "BEGINNER",
      status: "PUBLISHED",
      publishedAt,
      createdById: teacher.id,
    },
  });

  const lessons = [];
  for (const [sectionIndex, sectionData] of demoSections.entries()) {
    const section = await prisma.courseSection.upsert({
      where: {
        courseId_order: { courseId: course.id, order: sectionIndex },
      },
      update: {
        title: sectionData.title,
        description: sectionData.description,
      },
      create: {
        courseId: course.id,
        title: sectionData.title,
        description: sectionData.description,
        order: sectionIndex,
      },
    });

    for (const [lessonIndex, lessonData] of sectionData.lessons.entries()) {
      const lesson = await prisma.courseLesson.upsert({
        where: {
          sectionId_order: { sectionId: section.id, order: lessonIndex },
        },
        update: {
          title: lessonData.title,
          content: lessonData.content,
          durationMinutes: lessonData.durationMinutes,
          isPreview: lessonData.isPreview,
        },
        create: {
          sectionId: section.id,
          title: lessonData.title,
          content: lessonData.content,
          durationMinutes: lessonData.durationMinutes,
          order: lessonIndex,
          isPreview: lessonData.isPreview,
        },
      });
      lessons.push(lesson);
    }
  }

  const now = new Date();
  const completedLessonCounts = [1, 2, 3, 5, 6];
  for (const [studentIndex, student] of students.entries()) {
    await prisma.courseEnrollment.upsert({
      where: {
        studentId_courseId: { studentId: student.id, courseId: course.id },
      },
      update: {},
      create: { studentId: student.id, courseId: course.id },
    });

    for (const [lessonIndex, lesson] of lessons.entries()) {
      const isCompleted =
        lessonIndex < completedLessonCounts[studentIndex];
      const lastAccessedAt = new Date(
        now.getTime() - (studentIndex * lessons.length + lessonIndex + 1) * 3600000,
      );
      const completedAt = isCompleted
        ? new Date(
            now.getTime() -
              ((students.length - studentIndex + lessons.length - lessonIndex) *
                86400000),
          )
        : null;

      await prisma.lessonProgress.upsert({
        where: {
          studentId_lessonId: {
            studentId: student.id,
            lessonId: lesson.id,
          },
        },
        update: { isCompleted, completedAt, lastAccessedAt },
        create: {
          studentId: student.id,
          lessonId: lesson.id,
          isCompleted,
          completedAt,
          lastAccessedAt,
        },
      });
    }
  }

  const examTitle = "Kuis Demo: Dasar Pengembangan Web";
  const existingExam = await prisma.exam.findFirst({
    where: {
      courseId: course.id,
      createdById: teacher.id,
      title: examTitle,
    },
    select: { id: true },
  });
  const examData = {
    courseId: course.id,
    createdById: teacher.id,
    title: examTitle,
    description: "Ujian latihan untuk materi HTML dan CSS.",
    status: "PUBLISHED",
    durationMinutes: 20,
    passingScore: 70,
    startAt: null,
    endAt: null,
    shuffleQuestions: false,
    shuffleOptions: false,
  };
  const exam = existingExam
    ? await prisma.exam.update({
        where: { id: existingExam.id },
        data: examData,
      })
    : await prisma.exam.create({ data: examData });

  const questions = [];
  for (const [order, questionData] of examQuestions.entries()) {
    const question = await prisma.examQuestion.upsert({
      where: { examId_order: { examId: exam.id, order } },
      update: {
        type: "MULTIPLE_CHOICE",
        prompt: questionData.prompt,
        options: questionData.options,
        correctAnswer: questionData.correctAnswer,
        points: 20,
      },
      create: {
        examId: exam.id,
        type: "MULTIPLE_CHOICE",
        prompt: questionData.prompt,
        options: questionData.options,
        correctAnswer: questionData.correctAnswer,
        points: 20,
        order,
      },
    });
    questions.push(question);
  }

  const scores = [40, 60, 80, 80, 100];
  for (const [studentIndex, student] of students.entries()) {
    const submittedAt = new Date(
      now.getTime() - (students.length - studentIndex) * 86400000,
    );
    const attempt = await prisma.examAttempt.upsert({
      where: {
        examId_studentId: { examId: exam.id, studentId: student.id },
      },
      update: {
        status: "SUBMITTED",
        score: scores[studentIndex],
        startedAt: new Date(submittedAt.getTime() - 20 * 60000),
        submittedAt,
      },
      create: {
        examId: exam.id,
        studentId: student.id,
        status: "SUBMITTED",
        score: scores[studentIndex],
        startedAt: new Date(submittedAt.getTime() - 20 * 60000),
        submittedAt,
      },
    });

    const correctAnswers = Math.round(scores[studentIndex] / 20);
    for (const [questionIndex, question] of questions.entries()) {
      const isCorrect = questionIndex < correctAnswers;
      const correctAnswer = examQuestions[questionIndex].correctAnswer;
      await prisma.examAnswer.upsert({
        where: {
          attemptId_questionId: {
            attemptId: attempt.id,
            questionId: question.id,
          },
        },
        update: {
          answer: isCorrect ? correctAnswer : "Tidak tahu",
          isCorrect,
          pointsAwarded: isCorrect ? 20 : 0,
        },
        create: {
          attemptId: attempt.id,
          questionId: question.id,
          answer: isCorrect ? correctAnswer : "Tidak tahu",
          isCorrect,
          pointsAwarded: isCorrect ? 20 : 0,
        },
      });
    }
  }

  const reviews = [
    { student: students[0], rating: 5, comment: "Materinya jelas dan mudah diikuti." },
    { student: students[2], rating: 4, comment: "Contoh kode membantu memahami konsep." },
    { student: students[4], rating: 5, comment: "Latihan dan lesson tersusun dengan baik." },
  ];
  for (const review of reviews) {
    await prisma.courseReview.upsert({
      where: {
        studentId_courseId: {
          studentId: review.student.id,
          courseId: course.id,
        },
      },
      update: { rating: review.rating, comment: review.comment },
      create: {
        studentId: review.student.id,
        courseId: course.id,
        rating: review.rating,
        comment: review.comment,
      },
    });
  }

  const certificateStudent = students[students.length - 1];
  const existingCertificate = await prisma.courseCertificate.findUnique({
    where: {
      studentId_courseId: {
        studentId: certificateStudent.id,
        courseId: course.id,
      },
    },
  });
  if (!existingCertificate) {
    await prisma.courseCertificate.create({
      data: {
        studentId: certificateStudent.id,
        courseId: course.id,
        certificateNumber: "DEMO-2026-WEB-0001",
        studentName: certificateStudent.name,
        courseTitle: "Demo: Dasar Pengembangan Web",
        completedAt: now,
      },
    });
  }

  console.log("Demo data seeded successfully.");
  console.log(
    JSON.stringify({
      teacher: DEMO_TEACHER_EMAIL,
      students: demoStudents.map((student) => student.email),
      course: DEMO_COURSE_SLUG,
      lessons: lessons.length,
      examAttempts: students.length,
    }),
  );
}

async function seedSuperAdmin() {
  const name = process.env.SEED_ADMIN_NAME;
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      "SEED_ADMIN_NAME, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD must be configured in .env",
    );
  }

  if (password.length < 12) {
    throw new Error("SUPER_ADMIN password must be at least 12 characters");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const hashedPassword = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: {
      email: normalizedEmail,
    },
    update: {
      name: name.trim(),
      role: "SUPER_ADMIN",
      isActive: true,
    },
    create: {
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "SUPER_ADMIN",
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  console.log("SUPER_ADMIN seeder completed!");
  console.log(admin);
}

async function main() {
  if (process.env.SEED_DEMO_DATA === "true") {
    await seedDemoData();
    return;
  }
  await seedSuperAdmin();
}

main()
  .catch((error) => {
    console.error("Seeder failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
