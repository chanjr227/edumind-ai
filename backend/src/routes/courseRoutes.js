const express = require("express");
const router = express.Router();

const {
  createCourse,
  getAllCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
  publishCourse,
  archiveCourse,
  restoreCourse,
  getPublishedCourses,
  getPublishedCourseById,
  getCourseCurriculum,
} = require("../controllers/courseController");

const { protect, authorizeRoles } = require("../middlewares/authMiddleware");

// ========================================
// EXPLORE COURSES
// Harus diletakkan sebelum route /:id
// ========================================

router.get(
  "/explore",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT"),
  getPublishedCourses,
);

router.get(
  "/explore/:id",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT"),
  getPublishedCourseById,
);

// ========================================
// COURSE CURRICULUM
// ========================================

router.get(
  "/:id/curriculum",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER", "STUDENT"),
  getCourseCurriculum,
);

// ========================================
// COURSE MANAGEMENT
// ========================================

router.get(
  "/",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  getAllCourses,
);

router.get(
  "/:id",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  getCourseById,
);

router.post(
  "/",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  createCourse,
);

router.put(
  "/:id",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  updateCourse,
);

router.delete(
  "/:id",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  deleteCourse,
);

router.patch(
  "/:id/publish",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  publishCourse,
);

router.patch(
  "/:id/archive",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  archiveCourse,
);

router.patch(
  "/:id/restore",
  protect,
  authorizeRoles("SUPER_ADMIN", "ADMIN", "TEACHER"),
  restoreCourse,
);

module.exports = router;
