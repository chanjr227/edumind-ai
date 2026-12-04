const dotenv = require("dotenv");

// Load environment variables first
dotenv.config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

// Database
const prisma = require("./config/prisma");

// Routes
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const courseRoutes = require("./routes/courseRoutes");
const enrollmentRoutes = require("./routes/enrollmentRoutes");
const sectionRoutes = require("./routes/sectionRoutes");
const lessonRoutes = require("./routes/lessonRoutes");
const learningRoutes = require("./routes/learningRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const certificateRoutes = require("./routes/certificateRoutes");
const aiRoutes = require("./routes/aiRoutes");
const chatSessionRoutes = require("./routes/chatSessionRoutes");
const ragRoutes = require("./routes/ragRoutes");
const evaluationRoutes = require("./routes/evaluationRoutes");
const examRoutes = require("./routes/examRoutes");
const questionBankRoutes = require("./routes/questionBankRoutes");
const teacherAnalyticsRoutes = require("./routes/teacherAnalyticsRoutes");

// Initialize Express
const app = express();

// ========================================
// SECURITY MIDDLEWARE
// ========================================

app.use(helmet());

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  }),
);

// ========================================
// REQUEST PARSER
// ========================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logger
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ========================================
// API ROUTES
// ========================================

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/lessons", lessonRoutes);
app.use("/api/learning", learningRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/ai/sessions", chatSessionRoutes);
app.use("/api/rag", ragRoutes);

// Evaluation Dashboard
app.use("/api/evaluations", evaluationRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/question-bank", questionBankRoutes);
app.use("/api/teacher-analytics", teacherAnalyticsRoutes);

// ========================================
// HEALTH CHECK
// ========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "EduMind AI Backend is running!",
    timestamp: new Date().toISOString(),
  });
});

// ========================================
// DATABASE HEALTH CHECK
// ========================================

app.get("/api/health/db", async (req, res) => {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: "Database connected successfully!",
    });
  } catch (error) {
    console.error("Database connection error:", error);

    res.status(500).json({
      success: false,
      message: "Database connection failed!",
    });
  }
});

// ========================================
// ROOT ENDPOINT
// ========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to EduMind AI API",
    version: "1.0.0",
  });
});

// ========================================
// 404 HANDLER
// ========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Internal server error",
  });
});

// ========================================
// START SERVER
// ========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`EduMind AI API running on http://localhost:${PORT}`);
});
