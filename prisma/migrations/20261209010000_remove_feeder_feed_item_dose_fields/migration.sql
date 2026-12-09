-- Auto-Feeder now only receives a motor-throw instruction.
-- Preserve execution/status history; remove only feed-item and dose metadata.

ALTER TABLE `reminder_rules`
  DROP FOREIGN KEY `reminder_rules_feedItemId_fkey`,
  DROP COLUMN `feedItemId`,
  DROP COLUMN `throwCount`;

ALTER TABLE `feeder_executions`
  DROP FOREIGN KEY `feeder_executions_feedItemId_fkey`,
  DROP COLUMN `feedItemId`,
  DROP COLUMN `feedItemNameSnapshot`,
  DROP COLUMN `feedItemUnitSnapshot`,
  DROP COLUMN `doseGramsPerThrow`,
  DROP COLUMN `targetThrowCount`,
  DROP COLUMN `confirmedSuccessfulThrows`;

ALTER TABLE `devices`
  DROP COLUMN `feederDoseGramsPerThrow`;

ALTER TABLE `reminder_events`
  DROP COLUMN `feedItemIdSnapshot`,
  DROP COLUMN `feedItemNameSnapshot`,
  DROP COLUMN `feedItemUnitSnapshot`,
  DROP COLUMN `throwCountSnapshot`,
  DROP COLUMN `doseGramsSnapshot`;
