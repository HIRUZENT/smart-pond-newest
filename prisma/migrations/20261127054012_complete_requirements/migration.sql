/*
  Warnings:

  - A unique constraint covering the columns `[tokenId]` on the table `devices` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[reversalOfId]` on the table `inventory_movements` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `activity_expenses` MODIFY `category` ENUM('FEED', 'MEDICINE', 'ELECTRICITY', 'MAINTENANCE', 'EQUIPMENT', 'TRANSPORT', 'OTHER') NOT NULL;

-- AlterTable
ALTER TABLE `devices` ADD COLUMN `endpoint` VARCHAR(500) NULL,
    ADD COLUMN `tokenId` VARCHAR(191) NULL,
    ADD COLUMN `topic` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `inventory_movements` ADD COLUMN `balanceBefore` DECIMAL(14, 3) NULL,
    ADD COLUMN `correctionReason` TEXT NULL,
    ADD COLUMN `reversalOfId` VARCHAR(30) NULL,
    MODIFY `source` ENUM('MANUAL', 'FEEDER', 'CORRECTION') NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE `operational_activities` ADD COLUMN `iterationNumber` INTEGER NULL,
    MODIFY `activityType` ENUM('FEEDING', 'WATER_CHANGE', 'WATER_ADDITION', 'AERATOR_USE', 'POND_CLEANING', 'WATER_QUALITY_CHECK', 'PROBIOTIC_TREATMENT', 'FOLLOW_UP', 'INVENTORY_ADJUSTMENT', 'OTHER') NOT NULL;

-- AlterTable
ALTER TABLE `reminder_events` ADD COLUMN `assignedToNameSnapshot` VARCHAR(120) NULL,
    ADD COLUMN `instructionSnapshot` TEXT NULL,
    ADD COLUMN `sourceDeviceMetricReadingId` VARCHAR(30) NULL,
    ADD COLUMN `sourceWaterReadingId` VARCHAR(30) NULL,
    ADD COLUMN `triggerConditionSnapshot` JSON NULL,
    MODIFY `triggerType` ENUM('WATER_QUALITY', 'DEVICE_METRIC', 'MAINTENANCE_SCHEDULE', 'INVENTORY_LOW') NOT NULL;

-- AlterTable
ALTER TABLE `reminder_rules` ADD COLUMN `assignedToId` VARCHAR(30) NULL,
    ADD COLUMN `instruction` TEXT NULL,
    ADD COLUMN `logicBetweenGroups` ENUM('AND', 'OR') NOT NULL DEFAULT 'AND',
    ADD COLUMN `plannedIterationCount` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `scheduleTimezone` VARCHAR(64) NULL,
    MODIFY `triggerType` ENUM('WATER_QUALITY', 'DEVICE_METRIC', 'MAINTENANCE_SCHEDULE', 'INVENTORY_LOW') NOT NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `user_sessions` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `user_sessions_tokenHash_key`(`tokenHash`),
    INDEX `user_sessions_userId_expiresAt_idx`(`userId`, `expiresAt`),
    INDEX `user_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_tokenHash_key`(`tokenHash`),
    INDEX `password_reset_tokens_userId_expiresAt_idx`(`userId`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_metric_readings` (
    `id` VARCHAR(30) NOT NULL,
    `pondId` VARCHAR(30) NOT NULL,
    `deviceId` VARCHAR(30) NOT NULL,
    `metricKey` VARCHAR(100) NOT NULL,
    `value` DECIMAL(14, 4) NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `measuredAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `externalEventId` VARCHAR(191) NULL,
    `rawPayload` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `device_metric_readings_externalEventId_key`(`externalEventId`),
    INDEX `device_metric_readings_pondId_metricKey_measuredAt_idx`(`pondId`, `metricKey`, `measuredAt`),
    INDEX `device_metric_readings_deviceId_measuredAt_idx`(`deviceId`, `measuredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_condition_groups` (
    `id` VARCHAR(30) NOT NULL,
    `ruleId` VARCHAR(30) NOT NULL,
    `label` VARCHAR(100) NULL,
    `groupOrder` INTEGER NOT NULL,
    `logicOperator` ENUM('AND', 'OR') NOT NULL DEFAULT 'AND',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reminder_condition_groups_ruleId_idx`(`ruleId`),
    UNIQUE INDEX `reminder_condition_groups_ruleId_groupOrder_key`(`ruleId`, `groupOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_conditions` (
    `id` VARCHAR(30) NOT NULL,
    `groupId` VARCHAR(30) NOT NULL,
    `source` ENUM('WATER_QUALITY', 'DEVICE_TELEMETRY') NOT NULL,
    `parameter` ENUM('PH', 'TEMPERATURE', 'TDS') NULL,
    `deviceId` VARCHAR(30) NULL,
    `metricKey` VARCHAR(100) NOT NULL,
    `operator` ENUM('LT', 'LTE', 'GT', 'GTE', 'EQ', 'NEQ', 'BETWEEN', 'OUTSIDE_RANGE') NOT NULL,
    `value` DECIMAL(14, 4) NOT NULL,
    `upperValue` DECIMAL(14, 4) NULL,
    `unit` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reminder_conditions_groupId_idx`(`groupId`),
    INDEX `reminder_conditions_deviceId_metricKey_idx`(`deviceId`, `metricKey`),
    INDEX `reminder_conditions_source_parameter_idx`(`source`, `parameter`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_rule_inventory_actions` (
    `id` VARCHAR(30) NOT NULL,
    `ruleId` VARCHAR(30) NOT NULL,
    `itemId` VARCHAR(30) NOT NULL,
    `direction` ENUM('IN', 'OUT') NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unitSnapshot` VARCHAR(30) NOT NULL,
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reminder_rule_inventory_actions_ruleId_idx`(`ruleId`),
    INDEX `reminder_rule_inventory_actions_itemId_idx`(`itemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_attachments` (
    `id` VARCHAR(30) NOT NULL,
    `activityId` VARCHAR(30) NOT NULL,
    `expenseId` VARCHAR(30) NULL,
    `originalFileName` VARCHAR(255) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `mimeType` VARCHAR(120) NOT NULL,
    `sizeBytes` BIGINT NOT NULL,
    `storageProvider` ENUM('LOCAL', 'OBJECT_STORAGE', 'FIREBASE_STORAGE') NOT NULL DEFAULT 'LOCAL',
    `uploadedById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_attachments_activityId_idx`(`activityId`),
    INDEX `activity_attachments_expenseId_idx`(`expenseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `activity_expenses_category_spentAt_idx` ON `activity_expenses`(`category`, `spentAt`);

-- CreateIndex
CREATE UNIQUE INDEX `devices_tokenId_key` ON `devices`(`tokenId`);

-- CreateIndex
CREATE UNIQUE INDEX `inventory_movements_reversalOfId_key` ON `inventory_movements`(`reversalOfId`);

-- CreateIndex
CREATE INDEX `inventory_movements_createdById_createdAt_idx` ON `inventory_movements`(`createdById`, `createdAt`);

-- CreateIndex
CREATE INDEX `operational_activities_assignedToId_status_idx` ON `operational_activities`(`assignedToId`, `status`);

-- CreateIndex
CREATE INDEX `operational_activities_performedById_performedAt_idx` ON `operational_activities`(`performedById`, `performedAt`);

-- CreateIndex
CREATE INDEX `reminder_events_ruleId_occurredAt_idx` ON `reminder_events`(`ruleId`, `occurredAt`);

-- CreateIndex
CREATE INDEX `reminder_events_triggerItemId_occurredAt_idx` ON `reminder_events`(`triggerItemId`, `occurredAt`);

-- CreateIndex
CREATE INDEX `reminder_rules_assignedToId_idx` ON `reminder_rules`(`assignedToId`);

-- AddForeignKey
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `device_metric_readings` ADD CONSTRAINT `device_metric_readings_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `device_metric_readings` ADD CONSTRAINT `device_metric_readings_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_condition_groups` ADD CONSTRAINT `reminder_condition_groups_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_conditions` ADD CONSTRAINT `reminder_conditions_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `reminder_condition_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_conditions` ADD CONSTRAINT `reminder_conditions_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rule_inventory_actions` ADD CONSTRAINT `reminder_rule_inventory_actions_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rule_inventory_actions` ADD CONSTRAINT `reminder_rule_inventory_actions_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `inventory_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_events` ADD CONSTRAINT `reminder_events_sourceWaterReadingId_fkey` FOREIGN KEY (`sourceWaterReadingId`) REFERENCES `water_quality_readings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_events` ADD CONSTRAINT `reminder_events_sourceDeviceMetricReadingId_fkey` FOREIGN KEY (`sourceDeviceMetricReadingId`) REFERENCES `device_metric_readings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_attachments` ADD CONSTRAINT `activity_attachments_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_attachments` ADD CONSTRAINT `activity_attachments_expenseId_fkey` FOREIGN KEY (`expenseId`) REFERENCES `activity_expenses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_attachments` ADD CONSTRAINT `activity_attachments_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_reversalOfId_fkey` FOREIGN KEY (`reversalOfId`) REFERENCES `inventory_movements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
