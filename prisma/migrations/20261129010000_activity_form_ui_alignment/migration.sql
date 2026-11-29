-- Add a device/tool reference to operational activities and bind evidence
-- attachments directly to inventory ledger movements.
ALTER TABLE `operational_activities`
  ADD COLUMN `responsibleDeviceId` VARCHAR(30) NULL,
  ADD INDEX `operational_activities_responsibleDeviceId_idx` (`responsibleDeviceId`),
  ADD CONSTRAINT `operational_activities_responsibleDeviceId_fkey`
    FOREIGN KEY (`responsibleDeviceId`) REFERENCES `devices`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `activity_attachments`
  ADD COLUMN `inventoryMovementId` VARCHAR(30) NULL,
  ADD INDEX `activity_attachments_inventoryMovementId_idx` (`inventoryMovementId`),
  ADD CONSTRAINT `activity_attachments_inventoryMovementId_fkey`
    FOREIGN KEY (`inventoryMovementId`) REFERENCES `inventory_movements`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
