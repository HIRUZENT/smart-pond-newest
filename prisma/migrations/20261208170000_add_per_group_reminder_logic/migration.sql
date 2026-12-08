-- Add an independent AND/OR connector between each pair of reminder groups.
-- NULL preserves the previous rule-level logicBetweenGroups behavior for existing rules.
ALTER TABLE `reminder_condition_groups`
  ADD COLUMN `logicToNext` ENUM('AND', 'OR') NULL;
