-- Optimize latest feeder metric lookups by device and metric key.
CREATE INDEX `device_metric_readings_deviceId_metricKey_measuredAt_idx`
ON `device_metric_readings` (`deviceId`, `metricKey`, `measuredAt`);
