const express = require("express");

const router = express.Router();

const uploadPDF = require("../config/multer");
const { protect } = require("../middlewares/authMiddleware");

const {
  uploadDocument,
  getUserDocuments,
  deleteUserDocument,
  searchDocuments,
} = require("../controllers/ragController");

// Document management
router.get("/documents", protect, getUserDocuments);
router.delete("/documents/:id", protect, deleteUserDocument);

// Upload PDF
router.post("/upload", protect, uploadPDF.single("document"), uploadDocument);

// Semantic search
router.post("/search", protect, searchDocuments);

module.exports = router;
