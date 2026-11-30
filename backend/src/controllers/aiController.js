const { generateAIResponse } = require("../services/aiService");

const chatWithAI = async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message is required.",
      });
    }

    if (message.length > 10000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long. Maximum 10000 characters.",
      });
    }

    if (!Array.isArray(history)) {
      return res.status(400).json({
        success: false,
        message: "History must be an array.",
      });
    }

    if (history.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Conversation history is too long.",
      });
    }

    const answer = await generateAIResponse({
      message,
      history,
    });

    return res.status(200).json({
      success: true,
      message: "AI response generated successfully.",
      data: {
        answer,
      },
    });
  } catch (error) {
    console.error("AI Controller Error:", error.message);

    const status = error.status || error.statusCode;

    if (status === 429) {
      return res.status(429).json({
        success: false,
        message: "Gemini API quota exceeded. Please try again later.",
      });
    }

    if (status === 503) {
      return res.status(503).json({
        success: false,
        message: "AI service is temporarily unavailable. Please try again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to generate AI response.",
    });
  }
};

module.exports = {
  chatWithAI,
};
