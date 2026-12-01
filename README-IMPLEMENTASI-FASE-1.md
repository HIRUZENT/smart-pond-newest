# SMART-POND — Implementasi Integrasi Aplikasi (Fase 1)

Paket ini adalah source project lengkap berdasarkan `progress project saat ini(1).zip` yang telah diperbarui untuk menyelaraskan integrasi bisnis aplikasi dengan catatan alur SMART-POND.

## Cakupan yang diimplementasikan

### Role dan keamanan aplikasi
- Hanya ada dua role: `ADMIN` dan `PENGELOLA`.
- Admin memiliki seluruh akses.
- Pengelola memiliki seluruh akses operasional termasuk FR-7 (kolam dan perangkat), kecuali manajemen akun.
- Pembatasan diterapkan pada navigasi, halaman server, dan API.
- API operasional menolak request dari akun yang masih wajib mengganti password.

### FR-1 dan FR-2 — Monitoring dan pengingat
- IF-3 hanya menawarkan indikator sensor `PH`, `TEMPERATURE`, dan `TDS`.
- Form kondisi kualitas air menggunakan satu konfigurasi ambang batas aktif yang sama dengan tampilan monitoring IF-2.
- Nilai awal yang dimuat pada form mengikuti catatan kebutuhan: pH 6,5–8,5; suhu 6,5–7,5; TDS 6,5–8,3. Pengelola dapat mengubahnya.
- Jadwal pemeliharaan mendukung pilihan beberapa hari dan beberapa jam. Setiap kombinasi hari/jam disimpan sebagai aturan mingguan tersendiri.
- Jadwal manual dapat ditugaskan kepada Admin atau Pengelola aktif.
- Jadwal Auto-Feeder memilih perangkat FEEDER, item pakan, dan jumlah lemparan. Tidak ada indikator feeder pada bagian indikator sensor.
- Pengingat kondisi kualitas air dibuat satu kali per episode abnormal; sistem melakukan re-arm setelah kondisi kembali normal.
- Klik notifikasi membuka `/activities/new?reminderEventId=...`.
- Halaman detail monitoring melakukan refresh setiap 10 detik.
- API monitoring membatasi rentang tampilan maksimal tujuh hari terakhir.

### FR-3, FR-4, dan FR-6 — Aktivitas, operasional, persediaan
- Form IF-6 memiliki status `TODO`, `IN_PROGRESS`, dan `COMPLETED`.
- Konteks pengingat mengisi kolam, judul/tindakan, instruksi, alasan, penanggung jawab, dan template mutasi barang bila ada.
- Aktivitas dari satu ReminderEvent dibatasi menjadi satu catatan untuk mencegah duplikasi klik notifikasi.
- Form aktivitas menyediakan pencatatan pengeluaran uang terpisah dari mutasi barang.
- Mutasi stok tetap hanya dilakukan melalui aktivitas operasional.
- Tombol Catat Barang Masuk dari detail persediaan membuka IF-6 dengan barang terpilih dan arah mutasi `IN`.
- Saat stok melintasi batas minimum, sistem membuat satu event dan mengirim notifikasi kepada semua akun Pengelola aktif. Notifikasi berulang ditahan selama stok tetap berada di bawah/tepat pada batas minimum; alert baru dibuat setelah stok pulih lalu turun lagi.
- IF-7 memiliki filter periode, kolam, status, jenis aktivitas, pencarian, tombol Buat Operasional Baru, dan Lihat Detail. Lihat Detail membuka formulir aktivitas yang sama dalam mode edit.

### FR-7 — Hak akses kolam/perangkat
- Pengelola sekarang dapat membuka halaman kolam dan endpoint pengelolaan kolam/perangkat, sesuai keputusan role final.

## Batas implementasi yang belum termasuk

Fase ini belum mengimplementasikan komunikasi perangkat fisik dan Firebase Realtime Database. Bagian berikut masih harus dikerjakan pada fase IoT:
- Registrasi perangkat otomatis melalui endpoint.
- Penyimpanan status/perintah/telemetri pada Firebase Realtime Database.
- Autentikasi per perangkat.
- Heartbeat 10 detik dan status online/offline.
- Transport perintah Auto-Feeder ke perangkat.
- Callback hasil eksekusi feeder.
- Pembuatan aktivitas otomatis `COMPLETED` dan pengurangan stok berdasarkan lemparan yang dikonfirmasi.

Karena transport feeder belum tersedia, cron sengaja melewati jadwal Auto-Feeder. Jadwalnya tersimpan sebagai konfigurasi, tetapi belum dianggap dieksekusi, belum mengirim perintah fisik, dan belum membuat aktivitas palsu.

## Cara menerapkan

1. Backup database MySQL dan folder proyek.
2. Ekstrak ZIP ke root proyek, lalu izinkan file yang sama ditimpa.
3. Buat `.env` dari `.env.example`, lalu isi kredensial database, secret, dan VAPID milik deployment sendiri.
4. Jalankan `npm install` agar dependency `prisma` (CLI) yang ditambahkan tersinkron dengan lockfile.
5. Jalankan `npx prisma generate`.
6. Periksa duplikasi `reminderEventId` sebelum migration:

   ```sql
   SELECT `reminderEventId`, COUNT(*) AS `total`
   FROM `operational_activities`
   WHERE `reminderEventId` IS NOT NULL
   GROUP BY `reminderEventId`
   HAVING COUNT(*) > 1;
   ```

   Jika query menghasilkan baris, rekonsiliasi duplikasi tersebut sebelum migration unique index dijalankan. Jangan menghapus data aktivitas tanpa memeriksa relasi mutasi dan lampirannya.

7. Jalankan migration:

   ```bash
   npx prisma migrate deploy
   ```

8. Jalankan build:

   ```bash
   npm run build
   ```

9. Untuk Vercel, `vercel.json` menjadwalkan `/api/cron/reminders` setiap menit. Set `CRON_SECRET` yang sama di environment Vercel. Untuk hosting selain Vercel, atur scheduler eksternal yang memanggil endpoint dengan header `Authorization: Bearer <CRON_SECRET>`.
10. Jadwal Auto-Feeder akan tetap dilewati cron sampai fase Firebase, autentikasi perangkat, pengiriman perintah, dan callback hasil feeder diimplementasikan.

## Migration baru

- `20261201010000_unique_activity_per_reminder`: menambahkan unique index pada `operational_activities.reminderEventId`, sehingga satu event pengingat tidak dapat membuat aktivitas manual ganda.

## Verifikasi yang dilakukan pada paket

- Seluruh 123 file TypeScript/TSX berhasil diparse tanpa syntax error.
- Build production, typecheck penuh, migration database, dan pengujian runtime belum dapat dijalankan dalam lingkungan penyusunan paket karena dependency `node_modules`, file `.env`, dan koneksi MySQL tidak tersedia. Jalankan langkah penerapan di atas pada lingkungan proyek sebelum dipakai.
