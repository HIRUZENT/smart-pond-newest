-- Add the operational field-staff role required by FR-5.
ALTER TABLE `users`
  MODIFY `role` ENUM('ADMIN', 'PENGELOLA', 'PETUGAS') NOT NULL DEFAULT 'PENGELOLA';
