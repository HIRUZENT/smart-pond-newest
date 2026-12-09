# SMART-POND – Revisi IoT, Monitoring, Kolam, dan Persediaan (9 Desember 2026)

## Ringkasan perubahan

1. **Notifikasi in-app terpusat**
   - `src/lib/app-toast.ts` menyediakan API `notifyApp()`.
   - `src/components/ui/app-toast-host.tsx` menampilkan popup success, error, warning, dan info dengan gaya seragam.
   - Host dipasang di `DashboardShell`.
   - Notifikasi digunakan pada CRUD kolam/perangkat, pengingat, aktivitas operasional, persediaan, dan akun pengguna.

2. **Soft delete kolam**
   - Menambahkan `Pond.deletedAt` dan indeks terkait.
   - `DELETE /api/ponds/[id]` mengisi `deletedAt` dan menonaktifkan kolam, tanpa menghapus baris kolam, perangkat, telemetry, aktivitas, pengingat, atau histori.
   - Daftar kolam, monitoring, dan halaman detail menyaring `deletedAt: null`.
   - Halaman detail kolam meminta konfirmasi sebelum soft delete.

3. **Refresh telemetry 5 detik**
   - Halaman ringkasan monitoring, detail monitoring, daftar kolam, dan detail perangkat melakukan refresh setiap 5 detik.
   - Polling ini hanya memperbarui tampilan; interval pengiriman data aktual tetap ditentukan firmware.

4. **Sisa pakan AutoFeeder**
   - `src/lib/iot/feeder-metrics.ts` membaca nilai terbaru `HOPPER_REMAINING_PERCENT` dari Firebase RTDB dan histori dari node telemetry events.
   - API monitoring mengembalikan nilai terbaru, waktu sampling, dan status hopper.
   - Kartu kolam menampilkan persentase sisa pakan.
   - Detail monitoring memiliki tab `AutoFeeder`, grafik tren, dan tabel histori.
   - Detail konfigurasi kolam juga menampilkan nilai feeder pada kartu perangkat.

5. **Status hopper**
   - `0%`: Kosong.
   - `>0% dan <100%`: Terisi.
   - `100%`: Penuh.
   - Pembacaan lebih lama dari 15 detik: Data tidak diperbarui.
   - Belum ada pembacaan: Belum ada data.

6. **Persediaan dan aktivitas**
   - API pembuatan/pembaruan aktivitas menolak mutasi stok sebelum status `COMPLETED`.
   - UI aktivitas sudah menonaktifkan bagian mutasi barang sebelum status Selesai.
   - Mutasi manual baru diproses pada status Selesai. Eksekusi AutoFeeder tetap mengurangi stok hanya dari jumlah lemparan berhasil yang dikonfirmasi callback perangkat, dan aktivitas otomatis ditandai Selesai oleh proses eksekusi.

## Migrasi database

Folder migrasi baru:

`prisma/migrations/20261209100000_add_pond_soft_delete/migration.sql`

Setelah patch dipasang, jalankan:

```powershell
npm run db:generate
npm run db:deploy
```

Tidak perlu `migrate reset`.

## Interval firmware ESP32

Repository ini berisi source website dan dokumentasi integrasi, bukan source firmware lengkap. Karena itu, interval website sudah diubah menjadi 5 detik, endpoint sudah menerima telemetry hopper, dan contoh integrasi tersedia pada:

`docs/ESP32_HOPPER_TELEMETRY_5S_EXAMPLE.ino`

Firmware aktual harus mengirim:

- Kualitas air ke `POST /api/iot/telemetry` setiap 5 detik.
- `HOPPER_REMAINING_PERCENT` ke `POST /api/iot/device-metrics` setiap 5 detik.

Fungsi kalibrasi HC-SR04 harus disesuaikan dengan dimensi hopper fisik. Jangan mengirim 0% saat pembacaan sensor gagal.

## Pemeriksaan

- 147 file TypeScript/TSX berhasil diparse tanpa kesalahan sintaks.
- Type-check dan build Next.js penuh belum dapat dijalankan di lingkungan penyusunan patch karena `node_modules` tidak tersedia. Jalankan pemeriksaan setelah `npm ci` dan `npm run db:generate` di komputer pengembang.
- Pengiriman firmware, Firebase RTDB, kalibrasi HC-SR04, dan hardware belum diuji pada perangkat fisik.
