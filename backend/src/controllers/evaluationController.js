const fs = require("fs/promises");
const path = require("path");

// ========================================
// CONFIGURATION
// ========================================

const REPORTS_DIR = path.resolve(__dirname, "../../evaluation-reports");

const REPORT_PREFIX = "unified-rag-evaluation-";

const REPORT_PATTERN = /^unified-rag-evaluation-[\w.-]+\.json$/;

// ========================================
// HELPER FUNCTIONS
// ========================================

const readReportFile = async (filename) => {
  const filePath = path.join(REPORTS_DIR, filename);

  const content = await fs.readFile(filePath, "utf-8");

  return JSON.parse(content);
};

const getReportFiles = async () => {
  try {
    const files = await fs.readdir(REPORTS_DIR, {
      withFileTypes: true,
    });

    const reportFiles = await Promise.all(
      files
        .filter(
          (file) =>
            file.isFile() &&
            file.name.startsWith(REPORT_PREFIX) &&
            REPORT_PATTERN.test(file.name),
        )
        .map(async (file) => {
          const filePath = path.join(REPORTS_DIR, file.name);
          const stats = await fs.stat(filePath);

          return {
            filename: file.name,
            lastModified: stats.mtime.toISOString(),
            size: stats.size,
          };
        }),
    );

    return reportFiles.sort(
      (a, b) =>
        new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime(),
    );
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }

    throw error;
  }
};

const getReportMetadata = (report, file) => {
  const summary = report.summary || {};
  const retrieval = summary.retrieval || {};
  const answer = summary.answer || {};

  return {
    filename: file.filename,
    generatedAt:
      report.generatedAt || report.metadata?.generatedAt || file.lastModified,

    userId: report.userId ?? report.metadata?.userId ?? null,

    totalQuestions:
      report.totalQuestions ??
      report.metadata?.totalQuestions ??
      report.questions?.length ??
      0,

    matchedQuestions:
      report.matchedQuestions ?? report.metadata?.matchedQuestions ?? 0,

    completed: summary.completed ?? report.completed ?? null,

    failed: summary.failed ?? report.failed ?? null,

    bestMethod: summary.bestMethod ?? retrieval.bestMethod ?? null,

    selectionMetric:
      summary.selectionMetric ?? retrieval.selectionMetric ?? null,

    retrieval,
    answer,

    lastModified: file.lastModified,
    size: file.size,
  };
};

// ========================================
// GET /api/evaluations
// GET REPORT HISTORY
// ========================================

const getEvaluationReports = async (req, res) => {
  try {
    const files = await getReportFiles();

    const reports = [];

    for (const file of files) {
      try {
        const report = await readReportFile(file.filename);

        reports.push(getReportMetadata(report, file));
      } catch (error) {
        console.error(
          `Failed to read evaluation report ${file.filename}:`,
          error.message,
        );

        // Skip malformed report files.
      }
    }

    return res.status(200).json({
      success: true,
      message: "Evaluation report history retrieved successfully.",
      data: {
        totalReports: reports.length,
        reports,
      },
    });
  } catch (error) {
    console.error("Get evaluation reports error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve evaluation report history.",
    });
  }
};

// ========================================
// GET /api/evaluations/latest
// GET LATEST REPORT
// ========================================

const getLatestEvaluationReport = async (req, res) => {
  try {
    const files = await getReportFiles();

    if (files.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No unified evaluation report found.",
      });
    }

    const latestFile = files[0];

    const report = await readReportFile(latestFile.filename);

    return res.status(200).json({
      success: true,
      message: "Latest evaluation report retrieved successfully.",
      data: {
        filename: latestFile.filename,
        lastModified: latestFile.lastModified,
        report,
      },
    });
  } catch (error) {
    console.error("Get latest evaluation report error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve the latest evaluation report.",
    });
  }
};

// ========================================
// GET /api/evaluations/:filename
// GET REPORT DETAIL
// ========================================

const getEvaluationReportByFilename = async (req, res) => {
  try {
    const { filename } = req.params;

    // Prevent path traversal and arbitrary file access.
    if (
      !REPORT_PATTERN.test(filename) ||
      path.basename(filename) !== filename
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid evaluation report filename.",
      });
    }

    const filePath = path.join(REPORTS_DIR, filename);

    let stats;

    try {
      stats = await fs.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        return res.status(404).json({
          success: false,
          message: "Evaluation report not found.",
        });
      }

      throw error;
    }

    if (!stats.isFile()) {
      return res.status(404).json({
        success: false,
        message: "Evaluation report not found.",
      });
    }

    const report = await readReportFile(filename);

    return res.status(200).json({
      success: true,
      message: "Evaluation report retrieved successfully.",
      data: {
        filename,
        lastModified: stats.mtime.toISOString(),
        report,
      },
    });
  } catch (error) {
    console.error("Get evaluation report detail error:", error);

    if (error instanceof SyntaxError) {
      return res.status(500).json({
        success: false,
        message: "Evaluation report contains invalid JSON.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve evaluation report.",
    });
  }
};

// ========================================
// EXPORTS
// ========================================

module.exports = {
  getEvaluationReports,
  getLatestEvaluationReport,
  getEvaluationReportByFilename,
};
