const express = require("express");
const router = express.Router();

const uploadExcel = require("../config/multerExcel");
const { protect, authorizeRoles } = require("../middlewares/authMiddleware");
const {
  downloadTemplate,
  previewExcelImport,
  importQuestionBank,
  getQuestionBank,
} = require("../controllers/questionBankController");

router.use(protect, authorizeRoles("SUPER_ADMIN", "ADMIN"));

router.get("/template", downloadTemplate);
router.post("/preview", uploadExcel.single("file"), previewExcelImport);
router.post("/import", importQuestionBank);
router.get("/", getQuestionBank);

module.exports = router;
