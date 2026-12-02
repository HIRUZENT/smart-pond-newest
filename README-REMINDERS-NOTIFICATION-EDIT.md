# SMART-POND — Perbaikan Notifikasi Pengingat dan Form Edit

Paket ini memperbaiki dua alur pada FR-2:

1. Evaluasi kondisi sensor saat telemetry masuk, pembuatan `ReminderEvent`, dan pembuatan inbox `ReminderRecipient` untuk pengguna yang ditugaskan.
2. Tombol ikon mata pada daftar `/reminders` membuka halaman edit dengan form IF-3 yang sama seperti `/reminders/new`, sudah terisi berdasarkan aturan yang dipilih.

## Perubahan kode

- `src/lib/reminder-condition-evaluator.ts`
  - Kondisi yang cocok dengan telemetry baru dievaluasi menggunakan payload telemetry yang baru diterima, bukan membaca ulang nilai yang sama dari database.
  - Pembacaan historis tidak lagi ditolak hanya karena mirror status perangkat sedang offline. Perangkat tetap harus aktif dan pembacaan harus berasal dari kolam yang sesuai.
- `src/app/api/iot/telemetry/route.ts`
  - Mirror status perangkat diperbarui menjadi online sebelum evaluator dipanggil.
- `src/app/api/reminders/route.ts`
  - Ketersediaan indikator pH/suhu/TDS dan feeder kondisi mengikuti perangkat yang aktif. Status online tetap ditampilkan terpisah pada form.
- `src/app/api/reminders/[id]/route.ts`
  - Menambahkan `PUT` untuk memperbarui seluruh konfigurasi pengingat, termasuk grup kondisi, operator, nilai ambang batas, pelaksana, mode tindakan, dan template mutasi barang.
- `src/app/(dashboard)/reminders/[id]/edit/page.tsx`
  - Halaman edit server-side yang mengambil data aturan dan mengisi ulang form.
- `src/components/modules/reminder-form-client.tsx`
  - Form yang sama digunakan untuk tambah dan edit. Saat edit, penyimpanan memakai `PUT /api/reminders/{id}`.
- `src/components/modules/reminders-client.tsx`
  - Ikon mata menuju `/reminders/{id}/edit`.
- `src/components/modules/notifications-client.tsx`
  - Inbox notifikasi diperbarui otomatis setiap 5 detik.

## Cara menerapkan

1. Cadangkan folder project saat ini.
2. Ekstrak isi ZIP ini ke folder project `smart-pond-newest`, timpa file yang sama, dan pastikan folder `src` hasil ekstraksi berada di root project.
3. Jalankan:

   ```bash
   npm install
   npx prisma generate
   npm run dev
   ```

4. Tidak ada migrasi database baru pada patch ini.

## Cara menguji notifikasi pH

1. Pastikan aturan aktif pada `/reminders`, indikator `pH Air`, operator `>`, nilai `10`, mode `MANUAL`, dan pelaksana `Fadil Bismillah`.
2. Pastikan perangkat sensor masih aktif dan terhubung ke kolam yang dipilih.
3. Setelah patch dipasang, jika pembacaan abnormal sudah tersimpan sebelum patch, buka ikon mata pada aturan tersebut lalu klik **Simpan Perubahan** satu kali. Endpoint edit akan mengevaluasi pembacaan SQL terbaru agar kondisi yang sedang abnormal dapat dibuatkan event.
4. Pastikan firmware mengirim setiap pembacaan ke endpoint aplikasi `POST /api/iot/telemetry` dengan autentikasi Bearer token perangkat. Jangan hanya menulis data langsung ke Firebase RTDB jika ingin menjalankan evaluator pengingat Next.js.
5. Kirim pembacaan baru, misalnya:

   ```json
   {
     "deviceCode": "SENSOR-KOLAM-1",
     "readings": [
       {
         "parameter": "PH",
         "value": 18.2,
         "unit": "pH",
         "measuredAt": "2026-12-01T12:30:00.000Z",
         "externalEventId": "ph-test-20261201-123000"
       }
     ]
   }
   ```

   Gunakan `externalEventId` unik untuk setiap pembacaan baru. `measuredAt` di atas hanya contoh; gunakan waktu aktual perangkat.

6. Buka `/notifications` menggunakan akun Fadil Bismillah. Inbox melakukan refresh otomatis setiap 5 detik.
7. Untuk memastikan backend berhasil, periksa response `POST /api/iot/telemetry`:
   - `notifications.jobs` menunjukkan jumlah pekerjaan notifikasi yang dibuat untuk penerima.
   - `notifications.sent` menunjukkan Web Push yang berhasil dikirim.
   - `notifications.failed` menunjukkan Web Push yang gagal dikirim.

**Catatan penting:** inbox aplikasi (`ReminderRecipient`) dan Web Push browser adalah dua hal berbeda. Izin notifikasi browser memengaruhi pop-up browser, tetapi tidak seharusnya menghalangi notifikasi tersimpan tampil di halaman `/notifications`.

Jika firmware menulis telemetry langsung ke Firebase RTDB dan melewati `POST /api/iot/telemetry`, evaluator pengingat di Next.js tidak akan dijalankan. Untuk pola tersebut dibutuhkan Firebase Cloud Function/trigger terpisah.
