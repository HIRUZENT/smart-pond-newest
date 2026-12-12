# SMART-POND — IoT, Scheduler, Feeder, and Notification Setup

Dokumen ini menjelaskan kontrak API yang dipakai source code Next.js. Perangkat harus menggunakan HTTPS dan menyimpan `deviceToken` secara aman.

## 1. Environment variables

Salin `.env.example` menjadi `.env` dan isi semua nilai rahasia. Jangan commit `.env` ke Git.

- `DATABASE_URL`: koneksi MySQL.
- `FIREBASE_DATABASE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: Firebase Admin SDK untuk Realtime Database.
- `IOT_REGISTRATION_SECRET`: token untuk registrasi awal perangkat.
- `CRON_SECRET`: token untuk endpoint scheduler.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`: Web Push.

## 2. Registrasi perangkat

`POST /api/iot/devices/register`

Header:

```http
Authorization: Bearer <IOT_REGISTRATION_SECRET>
Content-Type: application/json
```

Payload sensor:

```json
{
  "deviceCode": "SENSOR-KOLAM-01",
  "name": "Sensor Kolam 01",
  "type": "SENSOR"
}
```

Payload feeder:

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "name": "Auto Feeder Kolam 01",
  "type": "FEEDER",
  "feederDoseGramsPerThrow": 25
}
```

Simpan `credentials.deviceToken` dari response. Token hanya diberikan sekali. Setelah registrasi, Admin harus menghubungkan perangkat ke kolam melalui IF-15/IF-17.

## 3. Heartbeat perangkat

Perangkat mengirim heartbeat setiap 60 detik:

`POST /api/iot/devices/status`

```json
{
  "deviceCode": "SENSOR-KOLAM-01",
  "status": true
}
```

Header `Authorization: Bearer <deviceToken>`. Saat perangkat dimatikan secara normal, kirim `status: false`. Jika perangkat mati mendadak, watchdog menandai offline setelah 120 detik tanpa heartbeat. Pada server Node.js persisten, watchdog memeriksa setiap 30 detik.

## 4. Telemetry sensor kualitas air

`POST /api/iot/telemetry`

```json
{
  "deviceCode": "SENSOR-KOLAM-01",
  "readings": [
    { "parameter": "PH", "value": 7.2, "unit": "pH", "measuredAt": "2026-12-02T07:00:00+07:00", "externalEventId": "sensor01-20261202-0700" },
    { "parameter": "TEMPERATURE", "value": 7.0, "unit": "°C", "measuredAt": "2026-12-02T07:00:00+07:00", "externalEventId": "sensor01-20261202-0700" },
    { "parameter": "TDS", "value": 7.5, "unit": "mg/L", "measuredAt": "2026-12-02T07:00:00+07:00", "externalEventId": "sensor01-20261202-0700" }
  ]
}
```

Kirim data kira-kira setiap 60 detik. `externalEventId` dianjurkan; server juga membuat ID deterministik jika tidak dikirim. Pengiriman ulang ID yang sama tidak menggandakan histori MySQL/Firebase.

## 5. Telemetry feeder (opsional)

Untuk indikator sisa pakan hopper:

`POST /api/iot/device-metrics`

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "readings": [
    { "metricKey": "HOPPER_REMAINING_KG", "value": 2.5, "unit": "kg", "measuredAt": "2026-12-02T07:00:00+07:00", "externalEventId": "feeder01-20261202-0700" }
  ]
}
```

## 6. Protokol perintah Auto-Feeder

Backend membuat antrean perintah di Firebase RTDB pada:

`devices/{deviceCode}/commands/{executionId}`

Karena aturan Firebase menutup akses langsung client, firmware mengambil perintah melalui API berikut:

`GET /api/iot/feeder/commands?deviceCode=FEEDER-KOLAM-01`

Header `Authorization: Bearer <deviceToken>`.

Contoh command yang dikembalikan:

```json
{
  "executionId": "cl...",
  "idempotencyKey": "FEEDER:cl...",
  "command": "FEED",
  "throwCount": 2,
  "feedItemId": "cl...",
  "feedItemName": "Pelet",
  "doseGramsPerThrow": 25,
  "issuedAt": 1796169600000,
  "status": "PENDING",
  "polledAt": 1796169600000,
  "leaseUntil": 1796169660000
}
```

Status command tetap `PENDING` saat dibagikan dan sedang dijalankan. Setelah
feeder mengirim callback hasil sukses penuh, status di Firebase berubah menjadi
`ACKNOWLEDGED`. Hasil selain sukses penuh disimpan sebagai `PARTIAL`, `FAILED`,
atau `UNKNOWN`; status tersebut tidak menandakan aktivitas selesai.

Firmware wajib:

1. Memeriksa `executionId`/`idempotencyKey` agar satu perintah tidak menjalankan motor dua kali.
2. Menjalankan tepat `throwCount` lemparan, lalu menghentikan motor.
3. Mengirim hasil ke `POST /api/iot/feeder/executions/result`.
4. Menyimpan ID eksekusi yang sudah diproses di memori persisten perangkat (misalnya NVS) untuk menghadapi retry setelah koneksi terputus.

Callback sukses penuh:

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "executionId": "cl...",
  "externalExecutionId": "motor-run-0001",
  "status": "SUCCEEDED",
  "confirmedSuccessfulThrows": 2
}
```

Callback sebagian:

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "executionId": "cl...",
  "status": "PARTIAL",
  "confirmedSuccessfulThrows": 1,
  "errorCode": "MOTOR_JAM",
  "errorMessage": "Motor berhenti setelah satu lemparan."
}
```

Jika jumlah lemparan berhasil tidak dapat dikonfirmasi, kirim `status: "UNKNOWN"` dan jangan mengirim angka perkiraan. Sistem tidak akan mengurangi stok untuk hasil yang belum terkonfirmasi. Hasil sukses penuh membuat aktivitas otomatis menjadi Selesai; hasil gagal/sebagian/tidak diketahui tetap Untuk Dilakukan dan menyimpan error.

**Catatan integrasi:** source ZIP yang diaudit berisi aplikasi web Next.js, bukan firmware ESP32. Karena itu backend dan kontrak API sudah disiapkan, tetapi gerakan motor fisik baru berjalan setelah firmware feeder menerapkan polling command dan callback di atas.

## 7. Scheduler dan watchdog

### VPS / Docker / persistent Node.js

Isi environment:

```env
ENABLE_REMINDER_SCHEDULER=true
REMINDER_SCHEDULER_INTERVAL_MS=60000
ENABLE_IOT_WATCHDOG=true
IOT_WATCHDOG_INTERVAL_MS=10000
```

`instrumentation.ts` akan menjalankan scheduler pengingat setiap 60 detik dan watchdog setiap 10 detik.

### Vercel / serverless

`vercel.json` menjalankan `/api/cron/reminders` dan `/api/cron/iot-device-watchdog` setiap menit. Pastikan `CRON_SECRET` di environment Vercel terisi. Vercel Cron tidak menyediakan interval 10 detik; jika persyaratan watchdog 10 detik harus dipenuhi, gunakan worker Node.js persisten atau external scheduler yang memanggil endpoint watchdog setiap 10 detik.

Endpoint scheduler memerlukan:

```http
Authorization: Bearer <CRON_SECRET>
```

## 8. Web Push dan inbox

1. Generate pasangan VAPID public/private key.
2. Isi ketiga environment VAPID.
3. Login ke SMART-POND melalui browser yang mendukung Service Worker.
4. Buka menu profil dan aktifkan notifikasi browser.
5. Inbox in-app tetap menyimpan notifikasi meskipun browser push tidak diizinkan atau gagal dikirim.

Notifikasi manual membuka IF-6 dengan konteks pengingat. Notifikasi Auto-Feeder membuka aktivitas otomatis yang sudah dibuat, sehingga status eksekusi dan error dapat dilihat.

Notifikasi dari aturan pengingat yang sama dibatasi satu kali per pengguna setiap 30 menit. Event dan aktivitas tetap dicatat; hanya recipient inbox dan push yang berulang selama periode tersebut yang ditahan.

## 9. Migrasi database

Jalankan:

```bash
npx prisma migrate deploy
npx prisma generate
```

Migration baru mengubah nilai default ambang batas kolam menjadi:

- pH: 6.5–8.5
- Suhu: 6.5–7.5
- TDS: 6.5–8.3

Migration tidak menimpa nilai ambang batas kolam yang sudah disimpan pengguna.


## Device offline notification inbox

When the watchdog detects an online-to-offline transition, it now creates a system `ReminderEvent` and inbox recipient rows for all active Pengelola users, then sends Web Push to those same recipients. The event is shown in `/notifications` with the title **Perangkat IoT terputus**. Opening it marks it as read and navigates to the related pond page. The alert is emitted once per offline transition; a later heartbeat and subsequent disconnect can create a new alert.

The inbox event is committed before Web Push is sent. If the database transaction fails, the server logs `IOT_DEVICE_OFFLINE_INBOX_CREATE_ERROR` and does not send a push-only notification. Check the terminal for this marker if an offline push is not appearing in the inbox.


### Local development scheduler flags

For a local persistent `next dev` / `next start` Node.js process, set `ENABLE_REMINDER_SCHEDULER=true` and `ENABLE_IOT_WATCHDOG=true`. Restart the Next.js process after changing `.env`. These in-process intervals are not reliable on serverless hosting such as Vercel; there, leave the background-loop flags disabled and invoke the protected cron endpoints from the platform scheduler.
