ALTER TABLE `ponds`
  ADD COLUMN `deletedAt` DATETIME(3) NULL,
  ADD INDEX `ponds_deletedAt_isActive_name_idx` (`deletedAt`, `isActive`, `name`);
