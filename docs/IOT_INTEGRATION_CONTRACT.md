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

Untuk feeder gunakan `type: "FEEDER"` dan sertakan `feederDoseGramsPerThrow` dalam gram jika takaran statis sudah dikalibrasi. Token perangkat hanya dikembalikan satu kali; firmware menyimpannya di NVS. Setelah registrasi, ADMIN menghubungkan perangkat ke kolam melalui menu Kolam & Perangkat.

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

Kirim data sesuai pembacaan aktual; jangan mengirim `0` untuk sensor yang belum tersedia atau gagal membaca. `externalEventId` sebaiknya stabil saat retry agar tidak membuat histori ganda. Interval pada firmware v2.3.0 adalah 60 detik.

## 3. Heartbeat perangkat

`POST /api/iot/devices/status`

```json
{ "deviceCode": "FEEDER-KOLAM-01", "status": true }
```

Heartbeat dikirim sekitar setiap 60 detik. Konfigurasi default website memakai timeout 70 detik dan pemeriksaan watchdog setiap 10 detik (dapat diubah melalui environment variable). Status administratif `isActive` di MySQL berbeda dari status koneksi `isOnline` yang berasal dari presence Firebase. Watchdog website menandai perangkat offline jika heartbeat melewati timeout.

## 4. Telemetry sisa pakan hopper (opsional, diperlukan untuk trigger hopper kosong)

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

Nilai harus berada pada rentang 0–100. Gunakan kondisi pengingat seperti `HOPPER_REMAINING_PERCENT <= 15` sesuai hasil kalibrasi fisik hopper. Ambang 15% di sini hanya contoh payload, bukan nilai default aplikasi. Endpoint masih menerima `HOPPER_REMAINING_KG` dengan satuan `kg` untuk kompatibilitas aturan lama; metric baru yang disarankan adalah persentase karena itulah keluaran yang dijelaskan dokumentasi HC-SR04.

**Catatan penting:** dokumentasi firmware v2.3.0 yang diserahkan belum menyatakan bahwa request `/api/iot/device-metrics` sudah dikirim oleh firmware. Endpoint website telah disiapkan, tetapi fungsi trigger hopper tidak akan berjalan otomatis sampai firmware menambahkan pengiriman metric tersebut.

## 5. Polling perintah feeder

`GET /api/iot/feeder/commands?deviceCode=FEEDER-KOLAM-01`

Polling dilakukan setiap 5 detik oleh feeder. Response berisi `executionId`, `idempotencyKey`, `command: "FEED"`, `throwCount`, `feedItemId`, dan `doseGramsPerThrow`. Firmware wajib menyimpan/menangani `executionId` secara idempotent sebelum mengaktifkan motor agar retry/reboot tidak menjalankan perintah yang sama dua kali.

## 6. Callback hasil eksekusi feeder

`POST /api/iot/feeder/executions/result`

```json
{
  "deviceCode": "FEEDER-KOLAM-01",
  "executionId": "ID_DARI_PERINTAH",
  "status": "SUCCEEDED",
  "confirmedSuccessfulThrows": 4,
  "externalExecutionId": "device-exec-0001"
}
```

Status yang diterima: `SUCCEEDED`, `PARTIAL`, `FAILED`, atau `UNKNOWN`. `confirmedSuccessfulThrows` harus berupa jumlah lemparan yang benar-benar terkonfirmasi berhasil dan tidak boleh melebihi jumlah yang diminta. Jika perangkat tidak dapat memastikan jumlah yang berhasil, kirim `status: "UNKNOWN"` dan `confirmedSuccessfulThrows: null`; website tidak akan menebak pemakaian stok.

Stok pakan hanya dikurangi sebesar:

`jumlah lemparan berhasil terkonfirmasi × takaran gram statis per lemparan`

Identitas eksekusi mencegah callback yang sama mengurangi stok dua kali. Eksekusi gagal/sebagian/tidak diketahui tetap tercatat sebagai aktivitas yang perlu ditinjau.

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
       └─ MySQL: inventory_movements + inventory_items (hasil terkonfirmasi)
```

## 8. Pemeriksaan sebelum pemasangan

1. Pastikan semua kode perangkat terdaftar dan tokennya tersimpan di NVS.
2. Pastikan ADMIN sudah menghubungkan sensor dan feeder ke kolam yang benar.
3. Uji telemetry sensor dan periksa nilai serta waktu pembaruan pada halaman monitoring.
4. Uji heartbeat feeder dan pastikan label online/offline berubah sesuai presence.
5. Uji satu perintah feeder tanpa pakan, lalu uji jumlah lemparan dengan menimbang hasil aktual.
6. Uji callback `SUCCEEDED`, `PARTIAL`, `FAILED`, dan `UNKNOWN` serta pastikan ledger stok tidak berkurang ganda.
7. Jika menggunakan trigger hopper kosong, tambahkan dan uji pengiriman `HOPPER_REMAINING_PERCENT` dari firmware.
8. Uji koneksi terputus, retry, reboot, dan idempotensi sebelum alat dipasang di kolam.

Build firmware yang berhasil belum membuktikan sistem fisik aman atau akurat. Relay, catu daya, proteksi 220V, kalibrasi sensor, dan mekanik feeder tetap harus diuji sesuai panduan hardware.
