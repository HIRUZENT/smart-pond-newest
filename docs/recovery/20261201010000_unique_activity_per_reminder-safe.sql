-- Use this ONLY if the existing migration is still marked FAILED and has not
-- partially succeeded. Back up the database and check duplicate values first.
-- Add the replacement index before dropping the old index so the FK always
-- has a supporting index.

CREATE UNIQUE INDEX `operational_activities_reminderEventId_key`
  ON `operational_activities` (`reminderEventId`);

DROP INDEX `operational_activities_reminderEventId_idx`
  ON `operational_activities`;
