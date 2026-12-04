const express = require("express");
const router = express.Router();

const {
  analyzeTeacherPerformance,
  chatWithAI,
} = require("../controllers/aiController");
const {
  authorizeRoles,
  protect,
} = require("../middlewares/authMiddleware");

// AI Chat - authenticated users only
router.post("/chat", protect, chatWithAI);
router.post(
  "/teacher-analysis",
  protect,
  authorizeRoles("TEACHER", "ADMIN", "SUPER_ADMIN"),
  analyzeTeacherPerformance,
);

module.exports = router;
