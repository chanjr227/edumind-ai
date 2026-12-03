CREATE TABLE `exams` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `courseId` INTEGER NOT NULL,
  `createdById` INTEGER NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT NULL,
  `status` ENUM('DRAFT', 'PUBLISHED', 'CLOSED') NOT NULL DEFAULT 'DRAFT',
  `durationMinutes` INTEGER NOT NULL,
  `passingScore` INTEGER NOT NULL DEFAULT 70,
  `startAt` DATETIME(3) NULL,
  `endAt` DATETIME(3) NULL,
  `shuffleQuestions` BOOLEAN NOT NULL DEFAULT false,
  `shuffleOptions` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `exams_courseId_idx`(`courseId`),
  INDEX `exams_createdById_idx`(`createdById`),
  INDEX `exams_status_idx`(`status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `exam_questions` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `examId` INTEGER NOT NULL,
  `type` ENUM('MULTIPLE_CHOICE', 'TRUE_FALSE') NOT NULL DEFAULT 'MULTIPLE_CHOICE',
  `prompt` TEXT NOT NULL,
  `options` JSON NULL,
  `correctAnswer` VARCHAR(500) NOT NULL,
  `points` INTEGER NOT NULL DEFAULT 1,
  `order` INTEGER NOT NULL DEFAULT 0,
  INDEX `exam_questions_examId_idx`(`examId`),
  UNIQUE INDEX `exam_questions_examId_order_key`(`examId`, `order`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `exam_attempts` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `examId` INTEGER NOT NULL,
  `studentId` INTEGER NOT NULL,
  `status` ENUM('IN_PROGRESS', 'SUBMITTED') NOT NULL DEFAULT 'IN_PROGRESS',
  `score` DOUBLE NULL,
  `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `submittedAt` DATETIME(3) NULL,
  INDEX `exam_attempts_examId_idx`(`examId`),
  INDEX `exam_attempts_studentId_idx`(`studentId`),
  INDEX `exam_attempts_status_idx`(`status`),
  UNIQUE INDEX `exam_attempts_examId_studentId_key`(`examId`, `studentId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `exam_answers` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `attemptId` INTEGER NOT NULL,
  `questionId` INTEGER NOT NULL,
  `answer` VARCHAR(500) NOT NULL,
  `isCorrect` BOOLEAN NOT NULL DEFAULT false,
  `pointsAwarded` DOUBLE NOT NULL DEFAULT 0,
  INDEX `exam_answers_attemptId_idx`(`attemptId`),
  INDEX `exam_answers_questionId_idx`(`questionId`),
  UNIQUE INDEX `exam_answers_attemptId_questionId_key`(`attemptId`, `questionId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `exams` ADD CONSTRAINT `exams_courseId_fkey`
  FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `exams` ADD CONSTRAINT `exams_createdById_fkey`
  FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `exam_questions` ADD CONSTRAINT `exam_questions_examId_fkey`
  FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_examId_fkey`
  FOREIGN KEY (`examId`) REFERENCES `exams`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `exam_attempts` ADD CONSTRAINT `exam_attempts_studentId_fkey`
  FOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `exam_answers` ADD CONSTRAINT `exam_answers_attemptId_fkey`
  FOREIGN KEY (`attemptId`) REFERENCES `exam_attempts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `exam_answers` ADD CONSTRAINT `exam_answers_questionId_fkey`
  FOREIGN KEY (`questionId`) REFERENCES `exam_questions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
