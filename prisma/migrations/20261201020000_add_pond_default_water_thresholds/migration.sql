-- FR-7: initialize default water-quality thresholds for every pond.
-- MySQL applies NOT NULL DEFAULT values to existing rows as well as future inserts.
ALTER TABLE `ponds`
  ADD COLUMN `phMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 6.50,
  ADD COLUMN `phMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 8.50,
  ADD COLUMN `temperatureMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 28.00,
  ADD COLUMN `temperatureMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 31.00,
  ADD COLUMN `tdsMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 6.00,
  ADD COLUMN `tdsMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 8.00;

-- Explicit backfill: all ponds that existed before this migration use the agreed defaults.
UPDATE `ponds`
SET
  `phMinimum` = 6.50,
  `phMaximum` = 8.50,
  `temperatureMinimum` = 28.00,
  `temperatureMaximum` = 31.00,
  `tdsMinimum` = 6.00,
  `tdsMaximum` = 8.00;
