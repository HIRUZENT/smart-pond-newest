-- Stok minimum tidak lagi dibuat sebagai ReminderRule terpisah.
-- Riwayat ReminderEvent lama tetap dipertahankan, tetapi aturan otomatis
-- INVENTORY_LOW lama dinonaktifkan agar tidak terus diproses oleh scheduler.
UPDATE `reminder_rules`
SET `isActive` = 0,
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `triggerType` = 'INVENTORY_LOW'
  AND `isActive` = 1;
