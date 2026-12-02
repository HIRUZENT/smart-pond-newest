# SMART-POND — Implementasi perubahan 1 Desember 2026

## Ringkasan perubahan

1. Tombol Masuk menampilkan spinner dan status `Memproses...` selama autentikasi.
2. Persediaan tidak mengubah saldo stok melalui formulir katalog. Tombol **Catat Perubahan Stok** mengarahkan pengguna ke FR-3 Pencatatan Aktivitas. Detail barang menyediakan aksi barang masuk dan barang keluar.
3. FR-7 detail kolam memiliki field **Deskripsi Kolam** yang disimpan melalui `PATCH /api/ponds/:id`.
4. Firmware mengirim heartbeat setiap 60 detik. Backend memberi toleransi 10 detik (`IOT_HEARTBEAT_TIMEOUT_MS=70000`). Watchdog memeriksa setiap 10 detik dan mengirim Web Push ketika perangkat yang sebelumnya online melewati batas timeout.
5. Tombol **Hapus Perangkat** mengarsipkan perangkat: perangkat dikeluarkan dari daftar aktif, token API dicabut, status dibuat offline, tetapi relasi kolam dan histori telemetry tetap disimpan. Ini mencegah foreign-key/history hilang dan mempertahankan histori FR-1 di RTDB.
6. IF-3 tetap menggunakan indikator dinamis:
   - pH, Suhu, dan TDS tersedia jika ada SENSOR yang secara administratif aktif dan ditautkan ke kolam yang dipilih; status online ditampilkan terpisah dan tidak menyembunyikan indikator.
   - Sisa pakan feeder tersedia per FEEDER aktif pada kolam yang dipilih; firmware harus mengirim `HOPPER_REMAINING_KG` dalam `kg`.
   - Waktu adalah satu-satunya indikator virtual dan selalu tersedia. Indikator Hari tidak ditawarkan pada form baru.
   - Operator dan input mengikuti tipe indikator: Waktu hanya menggunakan `=`, sedangkan pH/Suhu/TDS/Feeder menggunakan operator numerik. Input sensor/feeder menampilkan satuan pH, °C, mg/L, atau kg.
   - Logika AND/OR dalam grup dan antarkelompok tetap didukung.
7. FR-1 Monitoring membaca pembacaan terbaru dan histori dari Firebase Realtime Database (`devices/{deviceCode}/telemetry/events`). Identitas kolam/perangkat dan konfigurasi ambang batas tetap berasal dari MySQL. MySQL tetap menyimpan pembacaan untuk evaluator FR-2 dan kebutuhan relasional; halaman monitoring tidak lagi membaca nilai sensor dari tabel SQL. Browser meminta data melalui API server yang membaca RTDB dan melakukan refresh berkala setiap 10 detik; Firebase Admin credential tetap berada di server.

## Kebijakan heartbeat dan watchdog

| Parameter | Nilai |
|---|---:|
| Heartbeat firmware | 60 detik |
| Timeout offline | 70 detik |
| Interval watchdog | 10 detik |

Firmware harus mengirim:

```http
POST /api/iot/devices/status
Authorization: Bearer <DEVICE_TOKEN>
Content-Type: application/json
```

```json
{
  "deviceCode": "SENSOR-KOLAM-001",
  "status": true
}
```

Perangkat tetap boleh mengirim telemetry melalui `POST /api/iot/telemetry`; telemetry yang diterima juga memperbarui presence. Namun firmware tetap wajib mengirim heartbeat terjadwal setiap 60 detik, termasuk saat belum ada pembacaan sensor baru.

### Notifikasi perangkat terputus

- Penerima: semua akun `PENGELOLA` yang aktif.
- Kanal: Web Push/browser notification melalui modul notifikasi SMART-POND.
- Pengelola perlu mengaktifkan notifikasi browser dan memiliki subscription aktif.
- Saat ini schema belum memiliki relasi pemilik/pengelola khusus per kolam. Karena itu, notifikasi dikirim ke semua akun PENGELOLA aktif, bukan hanya satu akun kolam.

### Menjalankan watchdog

Untuk server Node.js persisten, tambahkan ke `.env`:

```env
IOT_HEARTBEAT_INTERVAL_MS="60000"
IOT_HEARTBEAT_TIMEOUT_MS="70000"
IOT_WATCHDOG_INTERVAL_MS="10000"
ENABLE_IOT_WATCHDOG="true"
```

`instrumentation.ts` menjalankan watchdog dalam proses server ketika `ENABLE_IOT_WATCHDOG=true`.

Untuk deployment serverless, jangan mengandalkan `setInterval` dalam proses aplikasi. Panggil endpoint berikut dari scheduler eksternal setiap 10 detik:

```http
GET /api/cron/iot-device-watchdog
Authorization: Bearer <CRON_SECRET>
```

## Firebase Realtime Database

Backend Admin SDK membaca dan menulis RTDB. Browser dan firmware tidak boleh menggunakan service-account private key.

Struktur pembacaan sensor:

```text
devices/{deviceCode}/
  presence/
    status
    lastSeenAt
    receivedAt
    source
  assignment/
    pondId
    updatedAt
  telemetry/
    latest/
      readings/{PH|TEMPERATURE|TDS}
      readingTimes/{parameter}
      units/{parameter}
      measuredAt
      receivedAt
    events/{sha256-event-key}/
      eventKey
      readings/
      readingTimes/
      units/
      measuredAt
      receivedAt
```

File `database.rules.json` menonaktifkan akses langsung client dan menambahkan indeks `measuredAt` untuk query histori telemetry. Terapkan rules tersebut pada Firebase Realtime Database Rules.

## Deploy dan pengujian

Tidak ada perubahan schema Prisma pada paket ini. Setelah menyalin isi ZIP ke folder project:

```bash
npm install
npx prisma generate
npm run lint
npm run build
npm run dev
```

Sebelum menimpa project, buat backup dan pertahankan `.env` lokal. Jangan mengganti file `.env` dengan `.env.example`.

### Checklist

- [ ] Login menampilkan spinner saat request berlangsung.
- [ ] Tombol Catat Perubahan Stok membuka FR-3.
- [ ] Form detail kolam dapat menyimpan deskripsi.
- [ ] API registrasi/rotate-token mengembalikan heartbeat 60 detik dan timeout 70 detik.
- [ ] Perangkat online yang berhenti heartbeat ditandai offline setelah timeout.
- [ ] Pengelola menerima Web Push ketika perangkat terputus.
- [ ] Perangkat yang dihapus hilang dari daftar aktif dan token lamanya ditolak.
- [ ] Histori perangkat yang diarsipkan tetap dapat dibaca pada histori kolam.
- [ ] IF-3 menawarkan indikator sensor/feeder yang aktif dan terhubung ke kolam; status online hanya informasi konektivitas.
- [ ] Waktu = 07:00 memakai operator = dan memicu aturan pada pukul 07.00 WIB.
- [ ] Nilai terbaru, grafik, dan tabel FR-1 berasal dari Firebase RTDB, bukan `water_quality_readings` MySQL.
