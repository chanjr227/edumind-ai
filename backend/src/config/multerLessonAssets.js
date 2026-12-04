const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const LESSON_ASSET_DIR = path.join(__dirname, "../uploads/lesson-assets");
const ASSET_URL_PREFIX = "/lessons/assets/";

if (!fs.existsSync(LESSON_ASSET_DIR)) {
  fs.mkdirSync(LESSON_ASSET_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, LESSON_ASSET_DIR);
  },
  filename: (_req, file, callback) => {
    callback(
      null,
      `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`,
    );
  },
});

const fileFilter = (_req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const isPdf = extension === ".pdf" && file.mimetype === "application/pdf";
  const videoTypes = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
  };
  const isVideo = videoTypes[extension] === file.mimetype;

  if (
    (file.fieldname === "pdf" && isPdf) ||
    (file.fieldname === "video" && isVideo)
  ) {
    return callback(null, true);
  }

  const error = new Error(
    file.fieldname === "pdf"
      ? "PDF upload only accepts .pdf files."
      : "Video upload accepts MP4, MOV, or WebM files.",
  );
  error.status = 400;
  return callback(error);
};

const uploadLessonAssets = multer({
  storage,
  fileFilter,
  limits: {
    files: 2,
    fieldSize: 10 * 1024 * 1024,
    fileSize: 200 * 1024 * 1024,
  },
});

const getLessonAssetUrl = (filename) => `${ASSET_URL_PREFIX}${filename}`;

const getLessonAssetFilename = (assetUrl) => {
  if (
    typeof assetUrl !== "string" ||
    !assetUrl.startsWith(ASSET_URL_PREFIX)
  ) {
    return null;
  }

  const filename = assetUrl.slice(ASSET_URL_PREFIX.length);
  return /^[0-9a-f-]{36}\.(pdf|mp4|mov|webm)$/i.test(filename)
    ? filename
    : null;
};

const removeLessonAsset = async (assetUrl) => {
  const filename = getLessonAssetFilename(assetUrl);
  if (!filename) return;

  try {
    await fs.promises.unlink(path.join(LESSON_ASSET_DIR, filename));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
};

module.exports = {
  ASSET_URL_PREFIX,
  LESSON_ASSET_DIR,
  getLessonAssetFilename,
  getLessonAssetUrl,
  removeLessonAsset,
  uploadLessonAssets,
};
