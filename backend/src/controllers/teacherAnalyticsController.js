const { getTeacherAnalytics } = require("../services/teacherAnalyticsService");

const getStudentPerformance = async (req, res) => {
  try {
    const analytics = await getTeacherAnalytics(req.user, req.query.courseId);

    if (analytics.error) {
      return res.status(analytics.error.status).json({
        success: false,
        message: analytics.error.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student performance retrieved successfully.",
      data: analytics,
    });
  } catch (error) {
    console.error("Get student performance error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve student performance.",
    });
  }
};

module.exports = {
  getStudentPerformance,
};
