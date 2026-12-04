const prisma = require("../config/prisma");
const MIN_AGGREGATE_GROUP_SIZE = 5;

const getTeacherAnalytics = async (user, requestedCourseId) => {
  const where = user.role === "TEACHER" ? { createdById: Number(user.id) } : {};
  const courses = await prisma.course.findMany({
    where,
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      status: true,
      enrollments: { select: { id: true } },
      sections: {
        select: {
          lessons: { select: { id: true } },
        },
      },
      exams: { select: { id: true } },
    },
  });

  const courseSummaries = courses.map((course) => ({
    id: course.id,
    title: course.title,
    status: course.status,
    studentCount: course.enrollments.length,
    lessonCount: course.sections.reduce(
      (total, section) => total + section.lessons.length,
      0,
    ),
    examCount: course.exams.length,
  }));

  if (requestedCourseId === undefined) {
    return {
      courses: courseSummaries,
      selectedCourse: null,
      students: [],
      summary: null,
    };
  }

  const courseId = Number(requestedCourseId);
  if (!Number.isSafeInteger(courseId) || courseId <= 0) {
    return { error: { status: 400, message: "Course ID tidak valid." } };
  }

  const selectedCourse = courses.find((course) => course.id === courseId);
  if (!selectedCourse) {
    return {
      error: { status: 404, message: "Kursus tidak ditemukan atau tidak dapat diakses." },
    };
  }

  const [enrollments, attempts, lessonProgress] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { courseId },
      orderBy: { enrolledAt: "asc" },
      select: {
        studentId: true,
        enrolledAt: true,
        student: { select: { name: true } },
      },
    }),
    prisma.examAttempt.findMany({
      where: {
        status: "SUBMITTED",
        exam: { courseId },
      },
      orderBy: { submittedAt: "desc" },
      select: {
        studentId: true,
        score: true,
        submittedAt: true,
        exam: {
          select: {
            id: true,
            title: true,
            passingScore: true,
          },
        },
      },
    }),
    prisma.lessonProgress.findMany({
      where: {
        lesson: {
          section: { courseId },
        },
      },
      select: {
        studentId: true,
        lessonId: true,
        isCompleted: true,
        lastAccessedAt: true,
        lesson: {
          select: {
            title: true,
            section: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  const totalLessons = selectedCourse.sections.reduce(
    (total, section) => total + section.lessons.length,
    0,
  );
  const attemptsByStudent = new Map();
  for (const attempt of attempts) {
    const studentAttempts = attemptsByStudent.get(attempt.studentId) || [];
    studentAttempts.push(attempt);
    attemptsByStudent.set(attempt.studentId, studentAttempts);
  }

  const progressByStudent = new Map();
  for (const progress of lessonProgress) {
    const studentProgress = progressByStudent.get(progress.studentId) || [];
    studentProgress.push(progress);
    progressByStudent.set(progress.studentId, studentProgress);
  }

  const students = enrollments.map((enrollment) => {
    const studentAttempts =
      attemptsByStudent.get(enrollment.studentId) || [];
    const scores = studentAttempts
      .map((attempt) => attempt.score)
      .filter((score) => typeof score === "number");
    const studentLessonProgress = [
      ...(progressByStudent.get(enrollment.studentId) || []),
    ].sort(
      (left, right) =>
        right.lastAccessedAt.getTime() - left.lastAccessedAt.getTime(),
    );
    const completedLessons = studentLessonProgress.filter(
      (progress) => progress.isCompleted,
    ).length;
    const passedExams = studentAttempts.filter(
      (attempt) =>
        typeof attempt.score === "number" &&
        attempt.score >= attempt.exam.passingScore,
    ).length;

    return {
      studentId: enrollment.studentId,
      name: enrollment.student.name,
      enrolledAt: enrollment.enrolledAt,
      lessonsAccessed: studentLessonProgress.length,
      lessonsCompleted: completedLessons,
      totalLessons,
      lessonProgress:
        totalLessons > 0
          ? Math.round((completedLessons / totalLessons) * 100)
          : 0,
      examsSubmitted: studentAttempts.length,
      averageScore:
        scores.length > 0
          ? Number(
              (
                scores.reduce((total, score) => total + score, 0) /
                scores.length
              ).toFixed(1),
            )
          : null,
      latestScore:
        typeof studentAttempts[0]?.score === "number"
          ? studentAttempts[0].score
          : null,
      passedExams,
      examResults: studentAttempts.map((attempt) => ({
        examId: attempt.exam.id,
        examTitle: attempt.exam.title,
        score: attempt.score,
        passingScore: attempt.exam.passingScore,
        passed:
          typeof attempt.score === "number" &&
          attempt.score >= attempt.exam.passingScore,
        submittedAt: attempt.submittedAt,
      })),
      recentLessons: studentLessonProgress.slice(0, 3).map((progress) => ({
        title: progress.lesson.title,
        sectionTitle: progress.lesson.section.title,
        isCompleted: progress.isCompleted,
        lastAccessedAt: progress.lastAccessedAt,
      })),
    };
  });

  const allScores = attempts
    .map((attempt) => attempt.score)
    .filter((score) => typeof score === "number");
  const passedAttemptCount = attempts.filter(
    (attempt) =>
      typeof attempt.score === "number" &&
      attempt.score >= attempt.exam.passingScore,
  ).length;
  const lessonEngagement = new Map();

  for (const progress of lessonProgress) {
    const topic = lessonEngagement.get(progress.lessonId) || {
      title: progress.lesson.title,
      sectionTitle: progress.lesson.section.title,
      learners: 0,
      completions: 0,
    };
    topic.learners += 1;
    if (progress.isCompleted) topic.completions += 1;
    lessonEngagement.set(progress.lessonId, topic);
  }

  return {
    courses: courseSummaries,
    selectedCourse: {
      id: selectedCourse.id,
      title: selectedCourse.title,
      status: selectedCourse.status,
    },
    students,
    summary: {
      studentCount: enrollments.length,
      submittedExams: attempts.length,
      averageScore:
        allScores.length > 0
          ? Number(
              (
                allScores.reduce((total, score) => total + score, 0) /
                allScores.length
              ).toFixed(1),
            )
          : null,
      passRate:
        allScores.length > 0
          ? Math.round((passedAttemptCount / allScores.length) * 100)
          : null,
      averageProgress:
        students.length > 0
          ? Math.round(
              students.reduce(
                (total, student) => total + student.lessonProgress,
                0,
              ) / students.length,
            )
          : 0,
      lessonEngagement: [...lessonEngagement.values()].sort(
        (left, right) => right.learners - left.learners,
      ),
    },
  };
};

const createPrivacySafeAnalysisData = (analytics) => {
  if (analytics.students.length < MIN_AGGREGATE_GROUP_SIZE) {
    return {
      error: {
        status: 422,
        message:
          "Analisis AI agregat tersedia setelah kursus memiliki minimal 5 murid.",
      },
    };
  }

  const scores = analytics.students.flatMap((student) =>
    student.examResults
      .map((result) => result.score)
      .filter((score) => typeof score === "number"),
  );
  const scoreStudentCount = new Set(
    analytics.students
      .filter((student) => student.averageScore !== null)
      .map((student) => student.studentId),
  ).size;
  const canShareExamAggregates =
    scoreStudentCount >= MIN_AGGREGATE_GROUP_SIZE;
  const scoreGroups = canShareExamAggregates
    ? [
        { range: "0-49", count: scores.filter((score) => score < 50).length },
        {
          range: "50-69",
          count: scores.filter((score) => score >= 50 && score < 70).length,
        },
        {
          range: "70-84",
          count: scores.filter((score) => score >= 70 && score < 85).length,
        },
        { range: "85-100", count: scores.filter((score) => score >= 85).length },
      ]
    : [];

  return {
    course: analytics.selectedCourse.title,
    studentCount: analytics.summary.studentCount,
    averageLessonProgress: analytics.summary.averageProgress,
    examDataSuppressed: !canShareExamAggregates,
    examSubmissionCount: canShareExamAggregates
      ? analytics.summary.submittedExams
      : null,
    averageExamScore: canShareExamAggregates
      ? analytics.summary.averageScore
      : null,
    examPassRate: canShareExamAggregates
      ? analytics.summary.passRate
      : null,
    scoreDistribution: scoreGroups,
    engagedTopics: analytics.summary.lessonEngagement
      .filter((topic) => topic.learners >= MIN_AGGREGATE_GROUP_SIZE)
      .slice(0, 8)
      .map((topic) => ({
        lesson: topic.title,
        section: topic.sectionTitle,
        learnersEngaged: topic.learners,
        completions: topic.completions,
      })),
  };
};

module.exports = {
  createPrivacySafeAnalysisData,
  getTeacherAnalytics,
};
