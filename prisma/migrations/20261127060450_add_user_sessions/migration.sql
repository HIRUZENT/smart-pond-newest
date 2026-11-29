
/*
  Warnings:

  - Alter column tokenHash from VarChar(191) to VarChar(64).
*/

-- DropForeignKey
ALTER TABLE `user_sessions`
DROP FOREIGN KEY `user_sessions_userId_fkey`;

-- DropIndex
DROP INDEX `user_sessions_userId_expiresAt_idx`
ON `user_sessions`;

-- AlterTable
ALTER TABLE `user_sessions`
MODIFY `tokenHash` VARCHAR(64) NOT NULL;

-- CreateIndex
CREATE INDEX `user_sessions_userId_revokedAt_idx`
ON `user_sessions`(`userId`, `revokedAt`);

-- AddForeignKey
ALTER TABLE `user_sessions`
ADD CONSTRAINT `user_sessions_userId_fkey`
FOREIGN KEY (`userId`)
REFERENCES `users`(`id`)
ON DELETE CASCADE
ON UPDATE CASCADE;
