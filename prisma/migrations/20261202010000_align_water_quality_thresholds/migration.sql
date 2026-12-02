-- Align pond defaults with the latest SMART-POND operational agreement.
-- pH: 6.5-8.5; temperature: 6.5-7.5; TDS: 6.5-8.3.
ALTER TABLE `ponds`
  MODIFY COLUMN `phMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 6.50,
  MODIFY COLUMN `phMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 8.50,
  MODIFY COLUMN `temperatureMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 6.50,
  MODIFY COLUMN `temperatureMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 7.50,
  MODIFY COLUMN `tdsMinimum` DECIMAL(5, 2) NOT NULL DEFAULT 6.50,
  MODIFY COLUMN `tdsMaximum` DECIMAL(5, 2) NOT NULL DEFAULT 8.30;
