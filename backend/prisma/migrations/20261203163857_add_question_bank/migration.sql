CREATE TABLE `question_bank_items` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `courseId` INTEGER NOT NULL,
  `createdById` INTEGER NOT NULL,
  `type` ENUM('MULTIPLE_CHOICE', 'TRUE_FALSE') NOT NULL DEFAULT 'MULTIPLE_CHOICE',
  `prompt` TEXT NOT NULL,
  `options` JSON NULL,
  `correctAnswer` VARCHAR(500) NOT NULL,
  `points` INTEGER NOT NULL DEFAULT 1,
  `difficulty` VARCHAR(20) NOT NULL DEFAULT 'sedang',
  `source` VARCHAR(20) NOT NULL DEFAULT 'EXCEL',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `question_bank_items_courseId_idx`(`courseId`),
  INDEX `question_bank_items_createdById_idx`(`createdById`),
  INDEX `question_bank_items_type_idx`(`type`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `question_bank_items`
  ADD CONSTRAINT `question_bank_items_courseId_fkey`
  FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `question_bank_items`
  ADD CONSTRAINT `question_bank_items_createdById_fkey`
  FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
