# SMART-POND — Patch optimasi request dan monitoring

Patch ini berisi hanya file yang perlu ditambahkan atau diganti. Struktur folder
mengikuti root project `smart-pond-newest`.

## Isi perubahan

- Pembacaan histori Firebase dibatasi menurut rentang waktu dan tidak lagi
  fallback membaca seluruh node `telemetry/events`.
- Ringkasan dashboard mengambil node `telemetry/latest`, bukan histori tujuh hari.
- Query feeder dashboard mengambil satu metric terbaru per perangkat.
- Histori detail kolam hanya meminta rentang tanggal terpilih dengan margin kecil.
- SSE menggunakan route `/streams` yang memang tersedia dan kini mengirim event
  `feeder` selain `telemetry`.
- Polling frontend diperlambat dan dihentikan saat tab tidak terlihat; request
  yang masih berjalan tidak ditumpuk.
- Antrean Firebase hanya mengambil command berstatus `PENDING` dan memakai index
  `status`. Command lama berstatus `ACKNOWLEDGED` tanpa `result` tidak lagi masuk
  query ini; periksa dan selesaikan command legacy seperti itu sebelum deploy.
- Dispatcher feeder dan watchdog diberi pengaman agar tidak tumpang tindih di
  proses Node.js yang sama.
- Interval heartbeat, watchdog, dan polling command memiliki nilai default
  heartbeat 60 detik, timeout 120 detik, watchdog 30 detik, dan polling 10 detik.
- Ditambahkan indeks MySQL untuk pencarian metric feeder terbaru.
- Ditambahkan `.gitignore` agar file environment tidak ikut commit.

## Cara menerapkan

1. Backup project dan database terlebih dahulu.
2. Ekstrak ZIP patch ke root project `smart-pond-newest`, lalu izinkan file
   dengan path yang sama untuk ditimpa.
3. Periksa `HOSTINGER_ENV_UPDATE.txt`; jangan menyalin secret ke file ini.
4. Jalankan di komputer lokal:

   ```powershell
   npm run db:generate
   npm run db:migrate
   npm run build
   ```

   Migration `20261211130000_add_device_metric_latest_index` sudah disertakan.
   Perintah `db:migrate` menerapkan migration tersebut pada database lokal; jangan
   membuat migration duplikat dengan nama lain.
5. Uji di lokal. Setelah siap deploy, commit/simpan migration, lalu di lingkungan
   produksi jalankan `npm run db:deploy` satu kali.
6. Terapkan `database.rules.json` ke Firebase Realtime Database. Rules ini
   mempertahankan `.read=false` dan `.write=false`, serta menambah index
   `commands.status`.
7. Ubah environment variables di Hostinger sesuai panduan. Restart aplikasi
   setelah perubahan environment.
8. Sesuaikan firmware ESP32: polling command menjadi 10 detik jika interval ini
   diterima. API tidak dapat mengubah delay yang di-hardcode pada firmware.
9. Hapus `public/smart_pond_newest.sql` dari project dan hosting. File tersebut
   tidak disertakan dalam patch.

## Catatan penting

- `.env` sengaja tidak disertakan dalam ZIP.
- Tidak ada kredensial, token, database dump, `node_modules`, atau file build
  yang disertakan.
- Pengaman dispatcher/watchdog menggunakan lock in-memory. Ini mencegah overlap
  dalam satu proses Node.js, bukan distributed lock untuk beberapa instance.
- Jika Cron Job Hostinger digunakan untuk reminder/watchdog, nonaktifkan loop
  internal yang bersangkutan. Jangan menonaktifkannya sebelum Cron Job teruji.
- Jalankan build dan uji alur sensor, pengingat, Auto-Feeder, serta notifikasi
  sebelum menerapkan ke website produksi.
