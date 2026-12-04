const express = require("express");
const router = express.Router();

const {
  createLesson,
  getSectionLessons,
  updateLesson,
  deleteLesson,
  reorderLessons,
  getLessonAsset,
} = require("../controllers/lessonController");

const { protect, authorizeRoles } = require("../middlewares/authMiddleware");
const { uploadLessonAssets } = require("../config/multerLessonAssets");

const courseManagers = ["SUPER_ADMIN", "ADMIN", "TEACHER"];

const parseLessonAssetUpload = (req, res, next) => {
  uploadLessonAssets.fields([
    { name: "pdf", maxCount: 1 },
    { name: "video", maxCount: 1 },
  ])(req, res, (error) => {
    if (!error) return next();

    const status =
      ["LIMIT_FILE_SIZE", "LIMIT_FIELD_VALUE"].includes(error.code)
        ? 413
        : error.status || 400;
    const message =
      error.code === "LIMIT_FIELD_VALUE"
        ? "Lesson article content must be 10 MB or smaller."
        : error.code === "LIMIT_FILE_SIZE" && error.field === "pdf"
          ? "PDF files must be 25 MB or smaller."
          : error.code === "LIMIT_FILE_SIZE"
            ? "Video files must be 200 MB or smaller."
            : error.message || "Invalid lesson asset upload.";

    return res.status(status).json({
      success: false,
      message,
    });
  });
};

router.get("/assets/:filename", protect, getLessonAsset);

// CREATE LESSON
router.post(
  "/section/:sectionId",
  protect,
  authorizeRoles(...courseManagers),
  parseLessonAssetUpload,
  createLesson,
);

// GET LESSONS BY SECTION
router.get(
  "/section/:sectionId",
  protect,
  authorizeRoles(...courseManagers),
  getSectionLessons,
);

// REORDER LESSONS
router.patch(
  "/section/:sectionId/reorder",
  protect,
  authorizeRoles(...courseManagers),
  reorderLessons,
);

// UPDATE LESSON
router.put(
  "/:id",
  protect,
  authorizeRoles(...courseManagers),
  parseLessonAssetUpload,
  updateLesson,
);

// DELETE LESSON
router.delete("/:id", protect, authorizeRoles(...courseManagers), deleteLesson);

module.exports = router;
