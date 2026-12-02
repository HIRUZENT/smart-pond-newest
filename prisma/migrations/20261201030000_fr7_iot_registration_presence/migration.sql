-- FR-7: devices may register before being assigned to a pond.
-- MySQL keeps the existing device records and changes the pond relation to optional.
ALTER TABLE `devices`
  DROP FOREIGN KEY `devices_pondId_fkey`;

ALTER TABLE `devices`
  MODIFY COLUMN `pondId` VARCHAR(30) NULL,
  ADD COLUMN `isOnline` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `apiTokenHash` VARCHAR(80) NULL;

CREATE UNIQUE INDEX `devices_apiTokenHash_key`
  ON `devices` (`apiTokenHash`);

CREATE INDEX `devices_isOnline_lastSeenAt_idx`
  ON `devices` (`isOnline`, `lastSeenAt`);

ALTER TABLE `devices`
  ADD CONSTRAINT `devices_pondId_fkey`
  FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
