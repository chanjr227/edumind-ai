const fs = require("fs/promises");
const path = require("path");
const prisma = require("../config/prisma");
const {
  ASSET_URL_PREFIX,
  LESSON_ASSET_DIR,
  getLessonAssetFilename,
  getLessonAssetUrl,
  removeLessonAsset,
} = require("../config/multerLessonAssets");

const normalizeLessonBody = (req) => {
  const body = { ...req.body };

  if (!req.is("multipart/form-data")) {
    return body;
  }

  for (const field of ["durationMinutes", "order"]) {
    if (typeof body[field] === "string") {
      body[field] = body[field].trim() ? Number(body[field]) : null;
    }
  }

  if (body.content === "") body.content = null;
  if (body.isPreview === "true") body.isPreview = true;
  if (body.isPreview === "false") body.isPreview = false;

  return body;
};

const removeUploadedFiles = async (req) => {
  const files = Object.values(req.files || {}).flat();

  for (const file of files) {
    try {
      await fs.unlink(file.path);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Failed to clean up uploaded lesson asset:", error);
      }
    }
  }
};

const hasValidAssetSignature = async (file) => {
  const handle = await fs.open(file.path, "r");
  const header = Buffer.alloc(12);

  try {
    const { bytesRead } = await handle.read(header, 0, header.length, 0);

    if (file.fieldname === "pdf") {
      return bytesRead >= 5 && header.toString("ascii", 0, 5) === "%PDF-";
    }

    if (path.extname(file.originalname).toLowerCase() === ".webm") {
      return (
        bytesRead >= 4 &&
        header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
      );
    }

    return bytesRead >= 8 && header.toString("ascii", 4, 8) === "ftyp";
  } finally {
    await handle.close();
  }
};

const hasValidUploadedAssets = async (pdfFile, videoFile) => {
  if (pdfFile && !(await hasValidAssetSignature(pdfFile))) return false;
  if (videoFile && !(await hasValidAssetSignature(videoFile))) return false;
  return true;
};

const canAccessLessonAsset = async (user, lesson) => {
  if (canManageCourse(user, lesson.section.course)) {
    return true;
  }

  const course = lesson.section.course;

  if (user.role !== "STUDENT" || course.status !== "PUBLISHED") {
    return false;
  }

  const enrollment = await prisma.courseEnrollment.findUnique({
    where: {
      studentId_courseId: {
        studentId: Number(user.id),
        courseId: course.id,
      },
    },
    select: { id: true },
  });

  return Boolean(enrollment || lesson.isPreview);
};

// Check course management permission
const canManageCourse = (user, course) => {
  if (["SUPER_ADMIN", "ADMIN"].includes(user.role)) {
    return true;
  }

  return user.role === "TEACHER" && Number(user.id) === course.createdById;
};

// CREATE LESSON
const createLesson = async (req, res) => {
  let persistedUploads = false;

  try {
    const sectionId = Number(req.params.sectionId);

    const {
      title,
      content,
      pdfUrl,
      videoUrl,
      durationMinutes,
      order,
      isPreview,
    } = normalizeLessonBody(req);
    const pdfFile = req.files?.pdf?.[0];
    const videoFile = req.files?.video?.[0];

    if (!(await hasValidUploadedAssets(pdfFile, videoFile))) {
      return res.status(400).json({
        success: false,
        message: "Uploaded PDF or video content is invalid.",
      });
    }

    if (pdfFile && pdfFile.size > 25 * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        message: "PDF files must be 25 MB or smaller.",
      });
    }

    if (!Number.isInteger(sectionId) || sectionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid section ID",
      });
    }

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid lesson title is required",
      });
    }

    if (
      content !== undefined &&
      content !== null &&
      typeof content !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson content",
      });
    }

    if (
      pdfUrl !== undefined &&
      pdfUrl !== null &&
      (typeof pdfUrl !== "string" || pdfUrl.length > 500)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid PDF URL",
      });
    }

    if (
      videoUrl !== undefined &&
      videoUrl !== null &&
      (typeof videoUrl !== "string" || videoUrl.length > 500)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid video URL",
      });
    }

    if (
      durationMinutes !== undefined &&
      durationMinutes !== null &&
      (!Number.isInteger(durationMinutes) || durationMinutes < 1)
    ) {
      return res.status(400).json({
        success: false,
        message: "Duration must be a positive integer",
      });
    }

    if (order !== undefined && (!Number.isInteger(order) || order < 0)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson order",
      });
    }

    if (isPreview !== undefined && typeof isPreview !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isPreview must be a boolean",
      });
    }

    const section = await prisma.courseSection.findUnique({
      where: { id: sectionId },
      include: { course: true },
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        message: "Course section not found",
      });
    }

    if (!canManageCourse(req.user, section.course)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to manage this course",
      });
    }

    let lessonOrder = order;

    if (lessonOrder === undefined) {
      const lastLesson = await prisma.courseLesson.findFirst({
        where: { sectionId },
        orderBy: { order: "desc" },
        select: { order: true },
      });

      lessonOrder = lastLesson ? lastLesson.order + 1 : 0;
    }

    const lesson = await prisma.courseLesson.create({
      data: {
        sectionId,
        title: title.trim(),
        content: content ?? null,
        pdfUrl: pdfFile
          ? getLessonAssetUrl(pdfFile.filename)
          : pdfUrl?.trim() || null,
        videoUrl: videoFile
          ? getLessonAssetUrl(videoFile.filename)
          : videoUrl?.trim() || null,
        durationMinutes: durationMinutes ?? null,
        order: lessonOrder,
        isPreview: isPreview ?? false,
      },
    });
    persistedUploads = true;

    return res.status(201).json({
      success: true,
      message: "Course lesson created successfully",
      data: { lesson },
    });
  } catch (error) {
    console.error("Create lesson error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Lesson order already exists in this section",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create course lesson",
    });
  } finally {
    if (!persistedUploads) {
      await removeUploadedFiles(req);
    }
  }
};

// GET LESSONS BY SECTION
const getSectionLessons = async (req, res) => {
  try {
    const sectionId = Number(req.params.sectionId);

    if (!Number.isInteger(sectionId) || sectionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid section ID",
      });
    }

    const section = await prisma.courseSection.findUnique({
      where: { id: sectionId },
      include: { course: true },
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        message: "Course section not found",
      });
    }

    if (!canManageCourse(req.user, section.course)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view these lessons",
      });
    }

    const lessons = await prisma.courseLesson.findMany({
      where: { sectionId },
      orderBy: { order: "asc" },
    });

    return res.status(200).json({
      success: true,
      message: "Course lessons retrieved successfully",
      data: {
        total: lessons.length,
        lessons,
      },
    });
  } catch (error) {
    console.error("Get section lessons error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve course lessons",
    });
  }
};

// UPDATE LESSON
const updateLesson = async (req, res) => {
  let persistedUploads = false;

  try {
    const lessonId = Number(req.params.id);

    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID",
      });
    }

    const lesson = await prisma.courseLesson.findUnique({
      where: { id: lessonId },
      include: {
        section: {
          include: { course: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Course lesson not found",
      });
    }

    if (!canManageCourse(req.user, lesson.section.course)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this lesson",
      });
    }

    const {
      title,
      content,
      pdfUrl,
      videoUrl,
      durationMinutes,
      order,
      isPreview,
    } = normalizeLessonBody(req);
    const pdfFile = req.files?.pdf?.[0];
    const videoFile = req.files?.video?.[0];

    if (!(await hasValidUploadedAssets(pdfFile, videoFile))) {
      return res.status(400).json({
        success: false,
        message: "Uploaded PDF or video content is invalid.",
      });
    }

    if (pdfFile && pdfFile.size > 25 * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        message: "PDF files must be 25 MB or smaller.",
      });
    }

    const data = {};

    if (title !== undefined) {
      if (
        typeof title !== "string" ||
        !title.trim() ||
        title.trim().length > 200
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson title",
        });
      }

      data.title = title.trim();
    }

    if (content !== undefined) {
      if (content !== null && typeof content !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson content",
        });
      }

      data.content = content;
    }

    if (pdfFile) {
      data.pdfUrl = getLessonAssetUrl(pdfFile.filename);
    } else if (pdfUrl !== undefined) {
      if (
        pdfUrl !== null &&
        (typeof pdfUrl !== "string" || pdfUrl.length > 500)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid PDF URL",
        });
      }

      data.pdfUrl = pdfUrl?.trim() || null;
    }

    if (videoFile) {
      data.videoUrl = getLessonAssetUrl(videoFile.filename);
    } else if (videoUrl !== undefined) {
      if (
        videoUrl !== null &&
        (typeof videoUrl !== "string" || videoUrl.length > 500)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid video URL",
        });
      }

      data.videoUrl = videoUrl?.trim() || null;
    }

    if (durationMinutes !== undefined) {
      if (
        durationMinutes !== null &&
        (!Number.isInteger(durationMinutes) || durationMinutes < 1)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson duration",
        });
      }

      data.durationMinutes = durationMinutes;
    }

    if (order !== undefined) {
      if (!Number.isInteger(order) || order < 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid lesson order",
        });
      }

      data.order = order;
    }

    if (isPreview !== undefined) {
      if (typeof isPreview !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isPreview must be a boolean",
        });
      }

      data.isPreview = isPreview;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
    }

    const updatedLesson = await prisma.courseLesson.update({
      where: { id: lessonId },
      data,
    });
    persistedUploads = true;

    const replacedAssets = [
      lesson.pdfUrl !== updatedLesson.pdfUrl ? lesson.pdfUrl : null,
      lesson.videoUrl !== updatedLesson.videoUrl ? lesson.videoUrl : null,
    ];

    for (const assetUrl of replacedAssets) {
      if (assetUrl) {
        await removeLessonAsset(assetUrl);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Course lesson updated successfully",
      data: { lesson: updatedLesson },
    });
  } catch (error) {
    console.error("Update lesson error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Lesson order already exists in this section",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update course lesson",
    });
  } finally {
    if (!persistedUploads) {
      await removeUploadedFiles(req);
    }
  }
};

// DELETE LESSON
const deleteLesson = async (req, res) => {
  try {
    const lessonId = Number(req.params.id);

    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID",
      });
    }

    const lesson = await prisma.courseLesson.findUnique({
      where: { id: lessonId },
      include: {
        section: {
          include: { course: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Course lesson not found",
      });
    }

    if (!canManageCourse(req.user, lesson.section.course)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this lesson",
      });
    }

    await prisma.courseLesson.delete({
      where: { id: lessonId },
    });

    await Promise.all([
      removeLessonAsset(lesson.pdfUrl),
      removeLessonAsset(lesson.videoUrl),
    ]);

    return res.status(200).json({
      success: true,
      message: "Course lesson deleted successfully",
    });
  } catch (error) {
    console.error("Delete lesson error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete course lesson",
    });
  }
};

// GET PROTECTED PDF/VIDEO ASSET
const getLessonAsset = async (req, res) => {
  try {
    const filename = getLessonAssetFilename(
      `${ASSET_URL_PREFIX}${req.params.filename}`,
    );

    if (!filename) {
      return res.status(404).json({
        success: false,
        message: "Lesson asset not found.",
      });
    }

    const assetUrl = `${ASSET_URL_PREFIX}${filename}`;
    const lesson = await prisma.courseLesson.findFirst({
      where: {
        OR: [{ pdfUrl: assetUrl }, { videoUrl: assetUrl }],
      },
      include: {
        section: {
          include: {
            course: {
              select: {
                id: true,
                createdById: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson asset not found.",
      });
    }

    if (!(await canAccessLessonAsset(req.user, lesson))) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this lesson asset.",
      });
    }

    res.set("Cache-Control", "private, no-store");
    return res.sendFile(
      path.join(LESSON_ASSET_DIR, filename),
      (error) => {
        if (!error) return;

        if (!res.headersSent && error.code === "ENOENT") {
          return res.status(404).json({
            success: false,
            message: "Lesson asset not found.",
          });
        }

        if (!res.headersSent) {
          console.error("Serve lesson asset error:", error);
          return res.status(500).json({
            success: false,
            message: "Failed to retrieve lesson asset.",
          });
        }
      },
    );
  } catch (error) {
    console.error("Get lesson asset error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve lesson asset.",
    });
  }
};

// REORDER LESSONS
const reorderLessons = async (req, res) => {
  try {
    const sectionId = Number(req.params.sectionId);
    const { lessonIds } = req.body;

    if (!Number.isInteger(sectionId) || sectionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid section ID",
      });
    }

    if (
      !Array.isArray(lessonIds) ||
      lessonIds.some((id) => !Number.isInteger(id) || id <= 0) ||
      new Set(lessonIds).size !== lessonIds.length
    ) {
      return res.status(400).json({
        success: false,
        message: "lessonIds must be an array of unique lesson IDs",
      });
    }

    const section = await prisma.courseSection.findUnique({
      where: { id: sectionId },
      include: { course: true },
    });

    if (!section) {
      return res.status(404).json({
        success: false,
        message: "Course section not found",
      });
    }

    if (!canManageCourse(req.user, section.course)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to manage this course",
      });
    }

    const lessons = await prisma.courseLesson.findMany({
      where: { sectionId },
      select: { id: true },
    });

    const existingIds = new Set(lessons.map((lesson) => lesson.id));

    if (
      lessonIds.length !== lessons.length ||
      lessonIds.some((id) => !existingIds.has(id))
    ) {
      return res.status(400).json({
        success: false,
        message: "lessonIds must include every lesson in this section exactly once",
      });
    }

    await prisma.$transaction(async (transaction) => {
      for (let index = 0; index < lessonIds.length; index += 1) {
        await transaction.courseLesson.update({
          where: { id: lessonIds[index] },
          data: { order: -(index + 1) },
        });
      }

      for (let index = 0; index < lessonIds.length; index += 1) {
        await transaction.courseLesson.update({
          where: { id: lessonIds[index] },
          data: { order: index },
        });
      }
    });

    const reorderedLessons = await prisma.courseLesson.findMany({
      where: { sectionId },
      orderBy: { order: "asc" },
    });

    return res.status(200).json({
      success: true,
      message: "Course lessons reordered successfully",
      data: { lessons: reorderedLessons },
    });
  } catch (error) {
    console.error("Reorder lessons error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reorder course lessons",
    });
  }
};

module.exports = {
  createLesson,
  getSectionLessons,
  updateLesson,
  deleteLesson,
  reorderLessons,
  getLessonAsset,
};
