const express = require("express");

const router = express.Router();

const {
  getEvaluationReports,
  getLatestEvaluationReport,
  getEvaluationReportByFilename,
} = require("../controllers/evaluationController");

const { protect, authorizeRoles } = require("../middlewares/authMiddleware");

// Only SUPER_ADMIN and ADMIN can access evaluation reports.
router.use(protect, authorizeRoles("SUPER_ADMIN", "ADMIN"));

// GET /api/evaluations
router.get("/", getEvaluationReports);

// GET /api/evaluations/latest
router.get("/latest", getLatestEvaluationReport);

// GET /api/evaluations/:filename
router.get("/:filename", getEvaluationReportByFilename);

module.exports = router;
