# SMART-POND — Perbaikan Telemetry, Scheduler, dan Notifikasi

## Ringkasan perubahan

### 1. Telemetry dan monitoring
- Firebase RTDB ditulis sebelum MySQL agar data live tidak hilang ketika transaksi MySQL gagal.
- ID telemetry dibuat deterministik sehingga retry perangkat tidak menggandakan histori.
- Pembacaan terbaru per parameter bersifat monotonic; paket lama tidak menimpa pembacaan baru.
- Pembacaan histori difilter berdasarkan waktu masing-masing parameter, bukan hanya timestamp batch.
- Batas histori tetap maksimal 7 hari sesuai kebutuhan.
- Nilai default pond baru diselaraskan: pH 6.5–8.5, suhu 6.5–7.5, TDS 6.5–8.3. Nilai pond yang sudah disetel sebelumnya tidak ditimpa.

### 2. Pengingat dan penjadwalan
- API mendukung `MANUAL`, `AUTOMATIC`, dan `BOTH`.
- API pengingat mendukung `DEVICE_METRIC`, `MAINTENANCE_SCHEDULE`, `WATER_QUALITY`, dan `INVENTORY_LOW`.
- Jadwal interval, jadwal mingguan, indikator Hari, dan indikator Waktu didukung.
- Scheduler menggunakan klaim atomik dan event key unik untuk mencegah trigger ganda.
- Scheduler bisa dijalankan dari cron endpoint atau loop proses Node.js persisten.

### 3. Auto-Feeder
- Setiap trigger otomatis membuat aktivitas operasional dan record `FeederExecution`.
- Perintah dikirim ke Firebase RTDB secara idempotent.
- Perangkat mengambil command melalui endpoint polling yang membutuhkan device token.
- Callback hasil eksekusi memperbarui status, error, aktivitas, dan persediaan.
- Stok hanya berkurang berdasarkan jumlah lemparan yang berhasil dikonfirmasi.
- Perintah tidak dikirim jika kolam/perangkat tidak aktif, feeder offline, takaran tidak tersedia, satuan pakan bukan gram, atau stok tidak mencukupi.
- Stok pakan yang sedang dipesan oleh eksekusi `PENDING`/`SENT` ikut diperhitungkan saat membuat perintah berikutnya.

### 4. Notifikasi
- Inbox menyimpan notifikasi terlepas dari keberhasilan browser push.
- Badge jumlah notifikasi belum dibaca diperbarui berkala.
- Notifikasi manual membuka IF-6 dengan konteks pengingat.
- Notifikasi Auto-Feeder membuka aktivitas otomatis yang sudah dibuat.
- Notifikasi stok minimum tetap dikirim kepada semua user dengan role `PENGELOLA`.
- Web Push memerlukan VAPID dan persetujuan browser.

### 5. File tambahan
- `.env.example`: daftar environment variable.
- `vercel.json`: cron pengingat dan watchdog setiap menit.
- `docs/SMARTPOND-IOT-NOTIFICATION-SETUP.md`: kontrak API perangkat dan panduan deployment.

## Validasi yang berhasil dilakukan
- Seluruh 141 file TypeScript/TSX berhasil diparse tanpa syntax diagnostic.
- File JSON utama (`package.json`, `package-lock.json`, `vercel.json`, `firebase.json`, `database.rules.json`) valid.

## Validasi yang belum dapat dilakukan di lingkungan ini
- `npm ci`, `next build`, dan `prisma validate` belum berhasil dijalankan karena proses instalasi dependency tidak selesai di lingkungan eksekusi ini. Jalankan di komputer/deployment project setelah dependency dapat diunduh.
- Source ZIP yang diaudit tidak menyertakan firmware ESP32. Backend command queue dan callback sudah disiapkan, tetapi firmware feeder harus menerapkan polling command dan callback agar motor fisik benar-benar berjalan.

## Langkah setelah ekstrak

```bash
npm ci
cp .env.example .env
# Isi DATABASE_URL, Firebase Admin, CRON_SECRET, dan VAPID
npx prisma migrate deploy
npx prisma generate
npm run build
```

Untuk VPS/Docker Node.js persisten, aktifkan `ENABLE_REMINDER_SCHEDULER=true` dan `ENABLE_IOT_WATCHDOG=true`. Untuk Vercel, gunakan cron di `vercel.json`; watchdog 10 detik memerlukan worker persisten atau external scheduler karena Vercel Cron berjalan per menit.


## Follow-up fix: device-offline notification inbox (2 Dec 2026)

- Device watchdog now persists each online-to-offline transition as a `ReminderEvent` with `triggerConditionSnapshot.kind = DEVICE_OFFLINE`.
- The event creates `ReminderRecipient` rows for every active `PENGELOLA` account, using the existing notification inbox and unread counter.
- Browser Web Push is sent only after the event and recipients have committed, preventing a push-only alert with no corresponding inbox record.
- The internal system category rule is inactive and excluded from the user-facing reminder-rule list.
- Notification click marks the item as read and navigates to the related pond page rather than opening the operational activity form.
- Event key uses the device ID and last heartbeat timestamp to make a single offline transition idempotent.

No schema migration is required; the implementation reuses the existing `ReminderRule`, `ReminderEvent`, and `ReminderRecipient` models.
