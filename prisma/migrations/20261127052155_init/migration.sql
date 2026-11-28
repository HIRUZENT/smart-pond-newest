-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `role` ENUM('ADMIN', 'PENGELOLA') NOT NULL DEFAULT 'PENGELOLA',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_role_isActive_idx`(`role`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ponds` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ponds_name_key`(`name`),
    INDEX `ponds_isActive_name_idx`(`isActive`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `devices` (
    `id` VARCHAR(30) NOT NULL,
    `pondId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `deviceCode` VARCHAR(100) NOT NULL,
    `type` ENUM('SENSOR', 'FEEDER') NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastSeenAt` DATETIME(3) NULL,
    `feederDoseGramsPerThrow` DECIMAL(12, 3) NULL,
    `metadata` JSON NULL,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `devices_deviceCode_key`(`deviceCode`),
    INDEX `devices_pondId_isActive_idx`(`pondId`, `isActive`),
    INDEX `devices_type_isActive_idx`(`type`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `water_quality_readings` (
    `id` VARCHAR(30) NOT NULL,
    `pondId` VARCHAR(30) NOT NULL,
    `deviceId` VARCHAR(30) NULL,
    `parameter` ENUM('PH', 'TEMPERATURE', 'TDS') NOT NULL,
    `value` DECIMAL(12, 4) NOT NULL,
    `unit` VARCHAR(20) NOT NULL,
    `measuredAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `externalEventId` VARCHAR(191) NULL,
    `rawPayload` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `water_quality_readings_externalEventId_key`(`externalEventId`),
    INDEX `water_quality_readings_pondId_parameter_measuredAt_idx`(`pondId`, `parameter`, `measuredAt`),
    INDEX `water_quality_readings_deviceId_measuredAt_idx`(`deviceId`, `measuredAt`),
    INDEX `water_quality_readings_receivedAt_idx`(`receivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_items` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `unit` VARCHAR(30) NOT NULL,
    `currentStock` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `minimumStock` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `inventory_items_name_key`(`name`),
    INDEX `inventory_items_isActive_name_idx`(`isActive`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_rules` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `triggerType` ENUM('WATER_QUALITY', 'MAINTENANCE_SCHEDULE', 'INVENTORY_LOW') NOT NULL,
    `pondId` VARCHAR(30) NULL,
    `parameter` ENUM('PH', 'TEMPERATURE', 'TDS') NULL,
    `minimumValue` DECIMAL(12, 4) NULL,
    `maximumValue` DECIMAL(12, 4) NULL,
    `triggerItemId` VARCHAR(30) NULL,
    `maintenanceTask` VARCHAR(191) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `repeatIntervalMinutes` INTEGER NULL,
    `nextRunAt` DATETIME(3) NULL,
    `lastTriggeredAt` DATETIME(3) NULL,
    `actionMode` ENUM('MANUAL', 'AUTOMATIC', 'BOTH') NOT NULL DEFAULT 'MANUAL',
    `feederDeviceId` VARCHAR(30) NULL,
    `feedItemId` VARCHAR(30) NULL,
    `throwCount` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reminder_rules_triggerType_isActive_idx`(`triggerType`, `isActive`),
    INDEX `reminder_rules_pondId_isActive_idx`(`pondId`, `isActive`),
    INDEX `reminder_rules_triggerItemId_isActive_idx`(`triggerItemId`, `isActive`),
    INDEX `reminder_rules_nextRunAt_isActive_idx`(`nextRunAt`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_events` (
    `id` VARCHAR(30) NOT NULL,
    `eventKey` VARCHAR(191) NOT NULL,
    `ruleId` VARCHAR(30) NOT NULL,
    `triggerType` ENUM('WATER_QUALITY', 'MAINTENANCE_SCHEDULE', 'INVENTORY_LOW') NOT NULL,
    `pondId` VARCHAR(30) NULL,
    `triggerItemId` VARCHAR(30) NULL,
    `triggerItemNameSnapshot` VARCHAR(120) NULL,
    `parameter` ENUM('PH', 'TEMPERATURE', 'TDS') NULL,
    `observedValue` DECIMAL(12, 4) NULL,
    `minimumValueSnapshot` DECIMAL(12, 4) NULL,
    `maximumValueSnapshot` DECIMAL(12, 4) NULL,
    `inventoryStockSnapshot` DECIMAL(14, 3) NULL,
    `inventoryMinimumSnapshot` DECIMAL(14, 3) NULL,
    `inventoryUnitSnapshot` VARCHAR(30) NULL,
    `maintenanceTaskSnapshot` VARCHAR(191) NULL,
    `actionModeSnapshot` ENUM('MANUAL', 'AUTOMATIC', 'BOTH') NOT NULL DEFAULT 'MANUAL',
    `feederDeviceIdSnapshot` VARCHAR(30) NULL,
    `feederDeviceCodeSnapshot` VARCHAR(100) NULL,
    `feederDeviceNameSnapshot` VARCHAR(100) NULL,
    `feedItemIdSnapshot` VARCHAR(30) NULL,
    `feedItemNameSnapshot` VARCHAR(120) NULL,
    `feedItemUnitSnapshot` VARCHAR(30) NULL,
    `throwCountSnapshot` INTEGER NULL,
    `doseGramsSnapshot` DECIMAL(12, 3) NULL,
    `reason` TEXT NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `reminder_events_eventKey_key`(`eventKey`),
    INDEX `reminder_events_triggerType_occurredAt_idx`(`triggerType`, `occurredAt`),
    INDEX `reminder_events_pondId_occurredAt_idx`(`pondId`, `occurredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminder_recipients` (
    `id` VARCHAR(30) NOT NULL,
    `eventId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `reminder_recipients_userId_readAt_createdAt_idx`(`userId`, `readAt`, `createdAt`),
    UNIQUE INDEX `reminder_recipients_eventId_userId_key`(`eventId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `operational_activities` (
    `id` VARCHAR(30) NOT NULL,
    `pondId` VARCHAR(30) NOT NULL,
    `reminderEventId` VARCHAR(30) NULL,
    `title` VARCHAR(150) NOT NULL,
    `activityType` ENUM('FEEDING', 'WATER_CHANGE', 'WATER_ADDITION', 'AERATOR_USE', 'POND_CLEANING', 'FOLLOW_UP', 'INVENTORY_ADJUSTMENT', 'OTHER') NOT NULL,
    `source` ENUM('MANUAL', 'AUTOMATIC') NOT NULL DEFAULT 'MANUAL',
    `status` ENUM('TODO', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'COMPLETED',
    `activityAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `instruction` TEXT NULL,
    `description` TEXT NULL,
    `assignedToId` VARCHAR(30) NULL,
    `performedById` VARCHAR(30) NULL,
    `performedAt` DATETIME(3) NULL,
    `actionTaken` TEXT NULL,
    `result` TEXT NULL,
    `errorMessage` TEXT NULL,
    `createdById` VARCHAR(30) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `operational_activities_pondId_activityAt_idx`(`pondId`, `activityAt`),
    INDEX `operational_activities_status_activityAt_idx`(`status`, `activityAt`),
    INDEX `operational_activities_activityType_activityAt_idx`(`activityType`, `activityAt`),
    INDEX `operational_activities_reminderEventId_idx`(`reminderEventId`),
    INDEX `operational_activities_createdById_createdAt_idx`(`createdById`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_expenses` (
    `id` VARCHAR(30) NOT NULL,
    `activityId` VARCHAR(30) NOT NULL,
    `category` ENUM('FEED', 'MEDICINE', 'ELECTRICITY', 'MAINTENANCE', 'EQUIPMENT', 'OTHER') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `spentAt` DATETIME(3) NOT NULL,
    `description` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `activity_expenses_activityId_spentAt_idx`(`activityId`, `spentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_status_histories` (
    `id` VARCHAR(30) NOT NULL,
    `activityId` VARCHAR(30) NOT NULL,
    `fromStatus` ENUM('TODO', 'IN_PROGRESS', 'COMPLETED') NULL,
    `toStatus` ENUM('TODO', 'IN_PROGRESS', 'COMPLETED') NOT NULL,
    `note` TEXT NULL,
    `changedById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_status_histories_activityId_createdAt_idx`(`activityId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_movements` (
    `id` VARCHAR(30) NOT NULL,
    `itemId` VARCHAR(30) NOT NULL,
    `activityId` VARCHAR(30) NULL,
    `feederExecutionId` VARCHAR(30) NULL,
    `direction` ENUM('IN', 'OUT') NOT NULL,
    `source` ENUM('MANUAL', 'FEEDER') NOT NULL DEFAULT 'MANUAL',
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unitSnapshot` VARCHAR(30) NOT NULL,
    `balanceAfter` DECIMAL(14, 3) NULL,
    `note` TEXT NULL,
    `idempotencyKey` VARCHAR(191) NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `createdById` VARCHAR(30) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `inventory_movements_feederExecutionId_key`(`feederExecutionId`),
    UNIQUE INDEX `inventory_movements_idempotencyKey_key`(`idempotencyKey`),
    INDEX `inventory_movements_itemId_occurredAt_idx`(`itemId`, `occurredAt`),
    INDEX `inventory_movements_activityId_idx`(`activityId`),
    INDEX `inventory_movements_source_occurredAt_idx`(`source`, `occurredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `feeder_executions` (
    `id` VARCHAR(30) NOT NULL,
    `reminderEventId` VARCHAR(30) NULL,
    `activityId` VARCHAR(30) NULL,
    `pondId` VARCHAR(30) NOT NULL,
    `deviceId` VARCHAR(30) NOT NULL,
    `feedItemId` VARCHAR(30) NULL,
    `deviceCodeSnapshot` VARCHAR(100) NOT NULL,
    `deviceNameSnapshot` VARCHAR(100) NOT NULL,
    `feedItemNameSnapshot` VARCHAR(120) NULL,
    `feedItemUnitSnapshot` VARCHAR(30) NULL,
    `idempotencyKey` VARCHAR(191) NOT NULL,
    `externalExecutionId` VARCHAR(191) NULL,
    `targetThrowCount` INTEGER NOT NULL,
    `confirmedSuccessfulThrows` INTEGER NULL,
    `doseGramsPerThrow` DECIMAL(12, 3) NULL,
    `status` ENUM('PENDING', 'SENT', 'SUCCEEDED', 'PARTIAL', 'FAILED', 'UNKNOWN') NOT NULL DEFAULT 'PENDING',
    `errorCode` VARCHAR(100) NULL,
    `errorMessage` TEXT NULL,
    `requestPayload` JSON NULL,
    `responsePayload` JSON NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `commandSentAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `feeder_executions_reminderEventId_key`(`reminderEventId`),
    UNIQUE INDEX `feeder_executions_activityId_key`(`activityId`),
    UNIQUE INDEX `feeder_executions_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `feeder_executions_externalExecutionId_key`(`externalExecutionId`),
    INDEX `feeder_executions_pondId_requestedAt_idx`(`pondId`, `requestedAt`),
    INDEX `feeder_executions_deviceId_requestedAt_idx`(`deviceId`, `requestedAt`),
    INDEX `feeder_executions_status_requestedAt_idx`(`status`, `requestedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(30) NOT NULL,
    `actorId` VARCHAR(30) NULL,
    `action` VARCHAR(100) NOT NULL,
    `entityType` VARCHAR(100) NOT NULL,
    `entityId` VARCHAR(30) NULL,
    `beforeData` JSON NULL,
    `afterData` JSON NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `audit_logs_actorId_createdAt_idx`(`actorId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ponds` ADD CONSTRAINT `ponds_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `devices` ADD CONSTRAINT `devices_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `devices` ADD CONSTRAINT `devices_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `water_quality_readings` ADD CONSTRAINT `water_quality_readings_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `water_quality_readings` ADD CONSTRAINT `water_quality_readings_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_items` ADD CONSTRAINT `inventory_items_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_triggerItemId_fkey` FOREIGN KEY (`triggerItemId`) REFERENCES `inventory_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_feedItemId_fkey` FOREIGN KEY (`feedItemId`) REFERENCES `inventory_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_feederDeviceId_fkey` FOREIGN KEY (`feederDeviceId`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_rules` ADD CONSTRAINT `reminder_rules_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_events` ADD CONSTRAINT `reminder_events_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_events` ADD CONSTRAINT `reminder_events_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_events` ADD CONSTRAINT `reminder_events_triggerItemId_fkey` FOREIGN KEY (`triggerItemId`) REFERENCES `inventory_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_recipients` ADD CONSTRAINT `reminder_recipients_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `reminder_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminder_recipients` ADD CONSTRAINT `reminder_recipients_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_activities` ADD CONSTRAINT `operational_activities_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_activities` ADD CONSTRAINT `operational_activities_reminderEventId_fkey` FOREIGN KEY (`reminderEventId`) REFERENCES `reminder_events`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_activities` ADD CONSTRAINT `operational_activities_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_activities` ADD CONSTRAINT `operational_activities_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `operational_activities` ADD CONSTRAINT `operational_activities_performedById_fkey` FOREIGN KEY (`performedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_expenses` ADD CONSTRAINT `activity_expenses_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_status_histories` ADD CONSTRAINT `activity_status_histories_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_status_histories` ADD CONSTRAINT `activity_status_histories_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `inventory_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_feederExecutionId_fkey` FOREIGN KEY (`feederExecutionId`) REFERENCES `feeder_executions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeder_executions` ADD CONSTRAINT `feeder_executions_reminderEventId_fkey` FOREIGN KEY (`reminderEventId`) REFERENCES `reminder_events`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeder_executions` ADD CONSTRAINT `feeder_executions_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeder_executions` ADD CONSTRAINT `feeder_executions_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeder_executions` ADD CONSTRAINT `feeder_executions_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeder_executions` ADD CONSTRAINT `feeder_executions_feedItemId_fkey` FOREIGN KEY (`feedItemId`) REFERENCES `inventory_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
