const prisma = require("../config/prisma");
const { generateAIResponse } = require("../services/aiService");

// ========================================
// CHAT WITH AI
// ========================================

const chatWithAI = async (req, res) => {
  let savedUserMessage = null;

  try {
    const userId = Number(req.user.id);
    const { message, sessionId } = req.body;

    // Validate message
    if (typeof message !== "string" || !message.trim()) {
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

    // Validate session ID
    const parsedSessionId = Number(sessionId);

    if (!Number.isSafeInteger(parsedSessionId) || parsedSessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid sessionId is required.",
      });
    }

    // Find session belonging to the logged-in user
    const session = await prisma.chatSession.findFirst({
      where: {
        id: parsedSessionId,
        userId,
      },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Chat session not found.",
      });
    }

    // Retrieve previous conversation messages
    const previousMessages = await prisma.chatMessage.findMany({
      where: {
        sessionId: parsedSessionId,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 12,
      select: {
        role: true,
        content: true,
      },
    });

    const history = previousMessages.reverse();

    // Save user's message
    savedUserMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "USER",
        content: message.trim(),
      },
    });

    // Generate response using Gemini
    const answer = await generateAIResponse({
      message,
      history,
    });

    // Save AI response
    const assistantMessage = await prisma.chatMessage.create({
      data: {
        sessionId: parsedSessionId,
        role: "ASSISTANT",
        content: answer,
      },
    });

    // Automatically generate title from the first message
    const generatedTitle =
      message.trim().length > 60
        ? `${message.trim().substring(0, 57)}...`
        : message.trim();

    await prisma.chatSession.update({
      where: {
        id: parsedSessionId,
      },
      data: {
        updatedAt: new Date(),
        ...(session.title === "New Chat" ? { title: generatedTitle } : {}),
      },
    });

    return res.status(200).json({
      success: true,
      message: "AI response generated successfully.",
      data: {
        sessionId: parsedSessionId,
        answer,
        userMessage: savedUserMessage,
        assistantMessage,
      },
    });
  } catch (error) {
    console.error("AI Controller Error:", error.message);

    // Remove the unanswered user message if AI generation fails
    if (savedUserMessage) {
      try {
        await prisma.chatMessage.delete({
          where: {
            id: savedUserMessage.id,
          },
        });
      } catch (deleteError) {
        console.error(
          "Failed to clean up unanswered message:",
          deleteError.message,
        );
      }
    }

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
