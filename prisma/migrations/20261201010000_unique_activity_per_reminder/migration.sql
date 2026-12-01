
-- Ensure one operational activity per reminder event.
-- Temporarily drop the FK so its supporting index can be replaced.

ALTER TABLE `operational_activities`
DROP FOREIGN KEY `operational_activities_reminderEventId_fkey`;

DROP INDEX `operational_activities_reminderEventId_idx`
ON `operational_activities`;

ALTER TABLE `operational_activities`
ADD UNIQUE INDEX `operational_activities_reminderEventId_key`
(`reminderEventId`);

-- Restore the original foreign key.
ALTER TABLE `operational_activities`
ADD CONSTRAINT `operational_activities_reminderEventId_fkey`
FOREIGN KEY (`reminderEventId`)
REFERENCES `reminder_events`(`id`)
ON DELETE SET NULL
ON UPDATE CASCADE;
