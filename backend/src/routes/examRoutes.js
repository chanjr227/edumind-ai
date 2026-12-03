const express = require("express");
const router = express.Router();

const {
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
} = require("../controllers/examController");
const { protect, authorizeRoles } = require("../middlewares/authMiddleware");

router.use(protect);

router.get(
  "/admin",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  getAdminExams,
);

router.post(
  "/",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  createExam,
);

router.post(
  "/generate-from-pdfs",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  generateExamQuestionsFromPdfs,
);

router.get(
  "/student",
  authorizeRoles("STUDENT"),
  getStudentExams,
);

router.get("/:id", getExamDetail);

router.patch(
  "/:id/publish",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  publishExam,
);

router.patch(
  "/:id/close",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  closeExam,
);

router.delete(
  "/:id",
  authorizeRoles("SUPER_ADMIN", "ADMIN"),
  deleteExam,
);

router.post(
  "/:id/start",
  authorizeRoles("STUDENT"),
  startExamAttempt,
);

router.post(
  "/:id/submit",
  authorizeRoles("STUDENT"),
  submitExamAttempt,
);

module.exports = router;
