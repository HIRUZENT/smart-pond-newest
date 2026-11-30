-- SMART-POND final role policy: only ADMIN and PENGELOLA exist.
-- Preserve legacy field-staff accounts by converting them to PENGELOLA
-- before removing PETUGAS from the MySQL ENUM.
UPDATE `users`
SET `role` = 'PENGELOLA'
WHERE CAST(`role` AS CHAR) = 'PETUGAS';

ALTER TABLE `users`
  MODIFY `role` ENUM('ADMIN', 'PENGELOLA') NOT NULL DEFAULT 'PENGELOLA';
