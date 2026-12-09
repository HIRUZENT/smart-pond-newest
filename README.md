# SMART-POND

SMART-POND adalah aplikasi web untuk pengelolaan tambak Pokdakan Pondok Lestari. Aplikasi menggabungkan monitoring kualitas air, pengingat pemeliharaan, pencatatan aktivitas, monitoring operasional, persediaan, akun pengguna, serta pengelolaan kolam dan perangkat IoT.

## Teknologi

- Next.js 16 dan React 19
- Prisma 7 dengan MySQL/MariaDB
- Firebase Realtime Database untuk presence, telemetry live, dan antrean perintah feeder
- Web Push untuk notifikasi browser

## Role pengguna

SMART-POND hanya menggunakan dua role:

- **ADMIN**: mengelola akun pengguna, data kolam, dan perangkat. ADMIN juga dapat mengakses seluruh fitur operasional.
- **PENGELOLA**: menggabungkan tugas Pengelola Tambak dan Petugas Operasional. Role ini mengakses monitoring, pengingat, pencatatan aktivitas, monitoring operasional, dan persediaan.

Pemisahan U-1 dan U-2 pada dokumen kebutuhan diterapkan sebagai pembagian tugas operasional, bukan sebagai role akun yang berbeda.

## Menjalankan project

1. Install Node.js LTS dan MySQL/MariaDB.
2. Salin `.env.example` menjadi `.env`, lalu isi konfigurasi lokal.
3. Install dependency: `npm ci`.
4. Generate Prisma Client: `npm run db:generate`.
5. Terapkan migrasi: `npm run db:deploy`.
6. Buat akun admin awal: `npm run db:seed`.
7. Jalankan development server: `npm run dev`.
8. Periksa build produksi: `npm run build`.

## Integrasi IoT

Baca `docs/IOT_INTEGRATION_CONTRACT.md` sebelum menghubungkan ESP32. Firmware v2.3.0 mengirim telemetry pH/suhu/TDS, heartbeat, polling feeder, dan callback hasil eksekusi. Telemetry persentase hopper melalui HC-SR04 dijelaskan sebagai endpoint tambahan yang perlu diaktifkan pada firmware bila skenario pengingat hopper kosong digunakan.

## Keamanan

- Jangan commit atau membagikan `.env`.
- Rotasi database password, Firebase service-account key, registration secret, dan device token jika pernah ikut terunggah ke arsip yang dibagikan.
- Jalankan website melalui HTTPS ketika perangkat IoT digunakan di luar jaringan pengembangan.
- Jangan mengaktifkan kredensial contoh pada deployment.

## Batasan pengujian

Kode ini perlu diuji di lingkungan MySQL/Firebase milik pengguna dan diuji end-to-end dengan ESP32 serta motor feeder sebenarnya. Build yang berhasil tidak membuktikan wiring, kalibrasi sensor, relay, atau mekanik feeder sudah aman.

## Auto-Feeder THROW-only integration

Lihat `PATCH-INSTRUCTIONS-AUTOFEEDER.md` untuk perubahan alur feeder terbaru, migrasi database, batas minimum hopper 10%, format telemetry 5 detik, kontrak command `THROW`, dan callback firmware.
