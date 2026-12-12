# Kontrak Integrasi IoT SMART-POND

Dokumen ini menyelaraskan endpoint website dengan dokumentasi firmware Smart Fish Feeder + Water Quality Monitoring v2.3.0. Seluruh endpoint perangkat menggunakan `Authorization: Bearer <deviceToken>`, kecuali registrasi yang memakai registration secret.

## 1. Registrasi perangkat

`POST /api/iot/devices/register`

Header: `Authorization: Bearer <IOT_REGISTRATION_SECRET>`

Contoh body:

```json
{
  "deviceCode": "SENSOR-KOLAM-01",
  "name": "Sensor Kolam 1",
  "type": "SENSOR"
}
```

Untuk feeder gunakan `type: "FEEDER"`. Tidak ada konfigurasi jenis pakan atau takaran gram per lemparan pada registrasi perangkat. Token perangkat hanya dikembalikan satu kali; firmware menyimpannya di NVS. Setelah registrasi, ADMIN menghubungkan perangkat ke kolam melalui menu Kolam & Perangkat.

## 2. Telemetry kualitas air

`POST /api/iot/telemetry`

Dipakai oleh `SENSOR-KOLAM-01`. Endpoint menerima 1–20 pembacaan dan menyimpan histori di MySQL serta mirror live/history di Firebase RTDB. Setiap parameter dapat memiliki `measuredAt` sendiri.

```json
{
  "deviceCode": "SENSOR-KOLAM-01",
  "readings": [
    { "parameter": "PH", "value": 7.2, "unit": "pH", "measuredAt": "2026-12-08T03:00:00.000Z", "externalEventId": "sensor-001-ph" },
    { "parameter": "TEMPERATURE", "value": 28.4, "unit": "°C", "measuredAt": "2026-12-08T03:00:00.000Z", "externalEventId": "sensor-001-temp" },
    { "parameter": "TDS", "value": 420, "unit": "mg/L", "measuredAt": "2026-12-08T03:00:00.000Z", "externalEventId": "sensor-001-tds" }
  ]
}
```

Kirim data sesuai pembacaan aktual; jangan mengirim `0` untuk sensor yang belum tersedia atau gagal membaca. `externalEventId` sebaiknya stabil saat retry agar tidak membuat histori ganda. Kebutuhan integrasi SMART-POND terbaru: perangkat mengirim telemetry kualitas air setiap 5 detik. Firmware perlu menerapkan interval ini agar pembaruan monitoring dan evaluasi kondisi berjalan sesuai kebutuhan sistem.

## 3. Heartbeat perangkat

`POST /api/iot/devices/status`

```json
{ "deviceCode": "FEEDER-KOLAM-01", "status": true }
```

Heartbeat dapat tetap dikirim sekitar setiap 60 detik. Konfigurasi default website memakai timeout 120 detik dan pemeriksaan watchdog setiap 30 detik (dapat diubah melalui environment variable). Status administratif `isActive` di MySQL berbeda dari status koneksi `isOnline` yang berasal dari presence Firebase. Watchdog website menandai perangkat offline jika heartbeat melewati timeout.

## 4. Telemetry sisa pakan hopper (wajib untuk Auto-Feeder)

Dokumentasi perangkat menyebut HC-SR04 menghasilkan persentase stok pakan. Agar skenario flowchart “pakan perlu diisi ulang” dapat dipicu dari sensor hopper, firmware perlu mengirim data tambahan ke:

`POST /api/iot/device-metrics`

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "readings": [
    {
      "metricKey": "HOPPER_REMAINING_PERCENT",
      "value": 12.5,
      "unit": "%",
      "measuredAt": "2026-12-08T03:00:00.000Z",
      "externalEventId": "feeder-001-hopper-0001"
    }
  ]
}
```

Nilai harus berada pada rentang 0–100 dan dikirim setiap 30 detik. Website menggunakan batas minimum tetap 10%: nilai di atas 10% mengizinkan perintah throw, sedangkan nilai 10% atau kurang menolak eksekusi. Data juga harus berumur maksimal 60 detik saat validasi. Metric yang didukung hanya `HOPPER_REMAINING_PERCENT` dengan satuan `%`.

**Catatan penting:** dokumentasi firmware v2.3.0 yang diserahkan belum menyatakan bahwa request `/api/iot/device-metrics` sudah dikirim oleh firmware. Endpoint website telah disiapkan, tetapi fungsi trigger hopper tidak akan berjalan otomatis sampai firmware menambahkan pengiriman metric tersebut.

## 5. Polling perintah feeder

`GET /api/iot/feeder/commands?deviceCode=FEEDER-KOLAM-01`

Polling dilakukan setiap 10 detik oleh feeder. Response berisi `executionId`, `idempotencyKey`, `command: "THROW"`. Setiap event pengingat hanya meminta satu siklus throw motor. Website tidak mengirim `feedItemId`, `doseGramsPerThrow`, atau jumlah lemparan dan tidak menghitung konsumsi persediaan. Firmware wajib menangani `executionId` secara idempotent sebelum mengaktifkan motor agar retry/reboot tidak menjalankan perintah yang sama dua kali.

Sebelum perintah dikirim, website memeriksa `HOPPER_REMAINING_PERCENT` terbaru dari perangkat. Perintah hanya dikirim jika persentase lebih dari 10% dan data telemetry berumur maksimal 60 detik. Jika persentase 10% atau kurang, data tidak tersedia, atau data kedaluwarsa, perintah tidak dikirim dan alasan kegagalan dicatat pada aktivitas operasional.

## 6. Callback hasil eksekusi feeder

`POST /api/iot/feeder/executions/result`

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "executionId": "ID_DARI_PERINTAH",
  "status": "SUCCEEDED",
  "externalExecutionId": "device-exec-0001"
}
```

Status yang diterima: `SUCCEEDED`, `PARTIAL`, `FAILED`, atau `UNKNOWN`. Callback hanya memperbarui status eksekusi dan aktivitas operasional. Tidak ada pengurangan stok, `InventoryMovement`, atau perhitungan gram dari hasil feeder.

## 7. Alur data

```text
SENSOR-KOLAM-01
  └─ POST /api/iot/telemetry
       ├─ MySQL: water_quality_readings (histori)
       ├─ Firebase RTDB: telemetry/latest dan telemetry/events
       └─ Evaluator FR-2: kondisi pH, suhu, TDS

FEEDER-KOLAM-01
  ├─ POST /api/iot/devices/status (heartbeat)
  ├─ POST /api/iot/device-metrics (hopper percent, jika diaktifkan)
  ├─ GET /api/iot/feeder/commands (polling 5 detik)
  └─ POST /api/iot/feeder/executions/result (callback)
       ├─ MySQL: feeder_executions dan operational_activities
       └─ Tidak ada mutasi stok otomatis
```

## 8. Pemeriksaan sebelum pemasangan

1. Pastikan semua kode perangkat terdaftar dan tokennya tersimpan di NVS.
2. Pastikan ADMIN sudah menghubungkan sensor dan feeder ke kolam yang benar.
3. Uji telemetry sensor dan periksa nilai serta waktu pembaruan pada halaman monitoring.
4. Uji heartbeat feeder dan pastikan label online/offline berubah sesuai presence.
5. Uji perintah `THROW` dan pastikan motor hanya menjalankan satu siklus sesuai konfigurasi lokal perangkat.
6. Uji callback `SUCCEEDED`, `PARTIAL`, `FAILED`, dan `UNKNOWN`; pastikan callback hanya memperbarui status eksekusi dan tidak mengubah stok.
7. Jika menggunakan trigger hopper kosong, tambahkan dan uji pengiriman `HOPPER_REMAINING_PERCENT` dari firmware.
8. Uji koneksi terputus, retry, reboot, dan idempotensi sebelum alat dipasang di kolam.

Build firmware yang berhasil belum membuktikan sistem fisik aman atau akurat. Relay, catu daya, proteksi 220V, kalibrasi sensor, dan mekanik feeder tetap harus diuji sesuai panduan hardware.
