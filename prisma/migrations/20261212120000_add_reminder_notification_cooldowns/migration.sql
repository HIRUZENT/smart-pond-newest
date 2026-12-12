CREATE TABLE `reminder_notification_cooldowns` (
    `ruleId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `lastNotifiedAt` DATETIME(3) NOT NULL,

    INDEX `reminder_notification_cooldowns_userId_idx` (`userId`),
    PRIMARY KEY (`ruleId`, `userId`),
    CONSTRAINT `reminder_notification_cooldowns_ruleId_fkey`
        FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `reminder_notification_cooldowns_userId_fkey`
        FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
