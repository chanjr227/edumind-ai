const express = require("express");
const router = express.Router();

const { getStudentPerformance } = require("../controllers/teacherAnalyticsController");
const {
  authorizeRoles,
  protect,
} = require("../middlewares/authMiddleware");

router.get(
  "/",
  protect,
  authorizeRoles("TEACHER", "ADMIN", "SUPER_ADMIN"),
  getStudentPerformance,
);

module.exports = router;
