const prisma = require("../config/prisma");

// ========================================
// GET ALL CHAT SESSIONS
// ========================================

const getChatSessions = async (req, res) => {
  try {
    const userId = Number(req.user.id);

    const sessions = await prisma.chatSession.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { messages: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: sessions,
    });
  } catch (error) {
    console.error("Get chat sessions error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve chat sessions.",
    });
  }
};

// ========================================
// CREATE CHAT SESSION
// ========================================

const createChatSession = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const { title } = req.body;

    if (
      title !== undefined &&
      (typeof title !== "string" || title.trim().length > 200)
    ) {
      return res.status(400).json({
        success: false,
        message: "Title must be a string with a maximum of 200 characters.",
      });
    }

    const session = await prisma.chatSession.create({
      data: {
        userId,
        title: title?.trim() || "New Chat",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Chat session created successfully.",
      data: {
        session,
      },
    });
  } catch (error) {
    console.error("Create chat session error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create chat session.",
    });
  }
};

// ========================================
// GET CHAT SESSION DETAIL
// ========================================

const getChatSessionById = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const sessionId = Number(req.params.id);

    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat session ID.",
      });
    }

    const session = await prisma.chatSession.findFirst({
      where: {
        id: sessionId,
        userId,
      },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Chat session not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Chat session retrieved successfully.",
      data: {
        session,
      },
    });
  } catch (error) {
    console.error("Get chat session detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve chat session.",
    });
  }
};

// ========================================
// UPDATE CHAT SESSION TITLE
// ========================================

const updateChatSession = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const sessionId = Number(req.params.id);
    const { title } = req.body;

    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat session ID.",
      });
    }

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Title is required and must not exceed 200 characters.",
      });
    }

    const result = await prisma.chatSession.updateMany({
      where: {
        id: sessionId,
        userId,
      },
      data: {
        title: title.trim(),
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Chat session not found.",
      });
    }

    const updatedSession = await prisma.chatSession.findUnique({
      where: { id: sessionId },
    });

    return res.status(200).json({
      success: true,
      message: "Chat session updated successfully.",
      data: {
        session: updatedSession,
      },
    });
  } catch (error) {
    console.error("Update chat session error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update chat session.",
    });
  }
};

// ========================================
// DELETE CHAT SESSION
// ========================================

const deleteChatSession = async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const sessionId = Number(req.params.id);

    if (!Number.isSafeInteger(sessionId) || sessionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat session ID.",
      });
    }

    const result = await prisma.chatSession.deleteMany({
      where: {
        id: sessionId,
        userId,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Chat session not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Chat session deleted successfully.",
    });
  } catch (error) {
    console.error("Delete chat session error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete chat session.",
    });
  }
};

module.exports = {
  getChatSessions,
  createChatSession,
  getChatSessionById,
  updateChatSession,
  deleteChatSession,
};
