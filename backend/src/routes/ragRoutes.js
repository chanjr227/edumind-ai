const express = require("express");
const router = express.Router();

// ========================================
// MIDDLEWARE
// ========================================

const uploadPDF = require("../config/multer");

const { protect, authorizeRoles } = require("../middlewares/authMiddleware");

// ========================================
// CONTROLLERS
// ========================================

const {
  uploadDocument,
  getUserDocuments,
  getDocumentDetail,
  deleteUserDocument,
  searchDocuments,
} = require("../controllers/ragController");

// ========================================
// ROLE CONFIGURATION
// ========================================

const DOCUMENT_MANAGER_ROLES = ["SUPER_ADMIN", "ADMIN", "TEACHER"];

// ========================================
// RAG DOCUMENT ROUTES
// ========================================

// Get documents accessible to authenticated user
router.get("/documents", protect, getUserDocuments);

// Get document details and chunks
router.get("/documents/:id", protect, getDocumentDetail);

// Delete document (manager only)
router.delete(
  "/documents/:id",
  protect,
  authorizeRoles(...DOCUMENT_MANAGER_ROLES),
  deleteUserDocument,
);

// Upload PDF (manager only)
router.post(
  "/upload",
  protect,
  authorizeRoles(...DOCUMENT_MANAGER_ROLES),
  uploadPDF.single("document"),
  uploadDocument,
);

// ========================================
// SEMANTIC SEARCH
// ========================================

// All authenticated users can search
router.post("/search", protect, searchDocuments);

module.exports = router;
