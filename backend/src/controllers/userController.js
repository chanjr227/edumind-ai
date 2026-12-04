const prisma = require("../config/prisma");

// GET ALL USERS
const getAllUsers = async (req, res) => {
  try {
    const { search, role, isActive, page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(1, parseInt(page) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit) || 10));

    const where = {};

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
      ];
    }

    if (role) {
      where.role = role;
    }

    if (isActive !== undefined) {
      if (isActive === "true") where.isActive = true;
      if (isActive === "false") where.isActive = false;
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (currentPage - 1) * perPage,
        take: perPage,
      }),
      prisma.user.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: {
        users,
        pagination: {
          total,
          page: currentPage,
          limit: perPage,
          totalPages: Math.ceil(total / perPage),
        },
      },
    });
  } catch (error) {
    console.error("Get users error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve users",
    });
  }
};

// GET USER BY ID
const getUserById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User retrieved successfully",
      data: { user },
    });
  } catch (error) {
    console.error("Get user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve user",
    });
  }
};

const bcrypt = require("bcryptjs");

// CREATE USER
const createUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    // Validate required fields
    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password, and role are required",
      });
    }

    // Validate data types
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof role !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid input data types",
      });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    // Validate name
    if (normalizedName.length < 2 || normalizedName.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Name must contain 2-150 characters",
      });
    }

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (normalizedEmail.length > 191 || !emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Invalid email format",
      });
    }

    // Validate password
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    // Validate role
    const allowedRoles = ["ADMIN", "TEACHER", "STUDENT"];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Allowed roles: ADMIN, TEACHER, STUDENT",
      });
    }

    // Check existing email
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create user
    const user = await prisma.user.create({
      data: {
        name: normalizedName,
        email: normalizedEmail,
        password: hashedPassword,
        role,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      data: { user },
    });
  } catch (error) {
    console.error("Create user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create user",
    });
  }
};

// UPDATE USER
const updateUser = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, email, password } = req.body;

    // Validate user ID
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Check whether user exists
    const existingUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent editing SUPER_ADMIN account through this endpoint
    if (existingUser.role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "SUPER_ADMIN account cannot be updated through this endpoint",
      });
    }

    // Require at least one field
    if (name === undefined && email === undefined && password === undefined) {
      return res.status(400).json({
        success: false,
        message: "At least one field must be provided",
      });
    }

    const data = {};

    // Validate and update name
    if (name !== undefined) {
      if (typeof name !== "string") {
        return res.status(400).json({
          success: false,
          message: "Name must be a string",
        });
      }

      const normalizedName = name.trim();

      if (normalizedName.length < 2 || normalizedName.length > 150) {
        return res.status(400).json({
          success: false,
          message: "Name must contain 2-150 characters",
        });
      }

      data.name = normalizedName;
    }

    // Validate and update email
    if (email !== undefined) {
      if (typeof email !== "string") {
        return res.status(400).json({
          success: false,
          message: "Email must be a string",
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (normalizedEmail.length > 191 || !emailRegex.test(normalizedEmail)) {
        return res.status(400).json({
          success: false,
          message: "Invalid email format",
        });
      }

      const emailOwner = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (emailOwner && emailOwner.id !== id) {
        return res.status(409).json({
          success: false,
          message: "Email is already registered",
        });
      }

      data.email = normalizedEmail;
    }

    // Validate and update password
    if (password !== undefined) {
      if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({
          success: false,
          message: "Password must be at least 8 characters",
        });
      }

      data.password = await bcrypt.hash(password, 12);
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    console.error("Update user error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user",
    });
  }
};

// UPDATE USER ROLE
const updateUserRole = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { role } = req.body;

    // Validate user ID
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Validate role
    const allowedRoles = ["ADMIN", "TEACHER", "STUDENT"];

    if (!role || !allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Allowed roles: ADMIN, TEACHER, STUDENT",
      });
    }

    // Check whether user exists
    const existingUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent changing SUPER_ADMIN role
    if (existingUser.role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "SUPER_ADMIN role cannot be changed",
      });
    }

    // Update role
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "User role updated successfully",
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    console.error("Update user role error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user role",
    });
  }
};

// UPDATE USER ACCOUNT STATUS
const updateUserStatus = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { isActive } = req.body;

    // Validate user ID
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Validate status
    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean (true or false)",
      });
    }

    if (Number(req.user.id) === id && !isActive) {
      return res.status(403).json({
        success: false,
        message: "You cannot deactivate your own account",
      });
    }

    // Check whether user exists
    const existingUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent changing SUPER_ADMIN status
    if (existingUser.role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "SUPER_ADMIN account status cannot be changed",
      });
    }

    // Update account status
    const updatedUser = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: `User account ${isActive ? "activated" : "deactivated"} successfully`,
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    console.error("Update user status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update user status",
    });
  }
};

// DELETE USER
const deleteUser = async (req, res) => {
  try {
    const id = Number(req.params.id);

    // Validate user ID
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Prevent deleting own account
    if (Number(req.user.id) === id) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete your own account",
      });
    }

    // Check whether user exists
    const existingUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Prevent deleting SUPER_ADMIN
    if (existingUser.role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "SUPER_ADMIN account cannot be deleted",
      });
    }

    const deletion = await prisma.$transaction(
      async (transaction) => {
        const [
          courses,
          enrollments,
          lessonProgress,
          reviews,
          certificates,
          chatSessions,
          ragDocuments,
          exams,
          examAttempts,
          questionBankItems,
        ] = await Promise.all([
          transaction.course.count({ where: { createdById: id } }),
          transaction.courseEnrollment.count({ where: { studentId: id } }),
          transaction.lessonProgress.count({ where: { studentId: id } }),
          transaction.courseReview.count({ where: { studentId: id } }),
          transaction.courseCertificate.count({ where: { studentId: id } }),
          transaction.chatSession.count({ where: { userId: id } }),
          transaction.ragDocument.count({ where: { userId: id } }),
          transaction.exam.count({ where: { createdById: id } }),
          transaction.examAttempt.count({ where: { studentId: id } }),
          transaction.questionBankItem.count({ where: { createdById: id } }),
        ]);

        const linkedData = [
          courses && `${courses} course(s)`,
          enrollments && `${enrollments} enrollment(s)`,
          lessonProgress && `${lessonProgress} lesson progress record(s)`,
          reviews && `${reviews} review(s)`,
          certificates && `${certificates} certificate(s)`,
          chatSessions && `${chatSessions} chat session(s)`,
          ragDocuments && `${ragDocuments} document(s)`,
          exams && `${exams} exam(s)`,
          examAttempts && `${examAttempts} exam attempt(s)`,
          questionBankItems && `${questionBankItems} question bank item(s)`,
        ].filter(Boolean);

        if (linkedData.length > 0) {
          return { linkedData };
        }

        await transaction.user.delete({ where: { id } });
        return { linkedData: [] };
      },
      { isolationLevel: "Serializable" },
    );

    if (deletion.linkedData.length > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete account because related data still exists: ${deletion.linkedData.join(", ")}`,
      });
    }

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
      data: {
        deletedUser: {
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email,
          role: existingUser.role,
        },
      },
    });
  } catch (error) {
    console.error("Delete user error:", error);

    // Handle foreign key constraint
    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete user because related data still exists",
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        success: false,
        message: "Account data changed during deletion. Refresh the list and try again.",
      });
    }

    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "User no longer exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to delete user",
    });
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserRole,
  updateUserStatus,
  deleteUser,
};
