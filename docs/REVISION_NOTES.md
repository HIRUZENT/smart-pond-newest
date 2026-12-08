# Catatan Revisi SMART-POND

## Kebijakan role

Sistem tetap menggunakan dua role:

- `ADMIN`: mengelola akun pengguna, kolam, dan perangkat; dapat mengakses seluruh fitur operasional.
- `PENGELOLA`: satu role gabungan untuk pekerjaan Pengelola Tambak dan Petugas Operasional.

Pemisahan U-1 dan U-2 pada dokumen requirements tetap digunakan sebagai pembagian tugas lapangan dan pencatatan penanggung jawab, bukan sebagai role login tambahan.

## Perubahan kode pada paket ini

1. Menu dan halaman Kolam & Perangkat dibatasi untuk `ADMIN`.
2. Endpoint pengelolaan kolam dan perangkat dibatasi untuk `ADMIN`.
3. Endpoint penghapusan permanen kolam dihilangkan. Kolam hanya dapat dinonaktifkan/diaktifkan agar histori tetap tersimpan.
4. Tombol hapus permanen kolam dihilangkan dari daftar kolam.
5. Tombol hapus perangkat diganti menjadi kontrol aktif/nonaktif. Pelepasan perangkat dari kolam tetap tersedia dan tidak menghapus histori.
6. Permintaan daftar persediaan dari formulir aktivitas diperbaiki agar memakai filter status yang didukung API.
7. Pengingat kondisi kualitas air menyimpan nama aturan sebagai snapshot tindakan. Form aktivitas dari pengingat dapat menggunakan nama tindakan yang sama, misalnya `Ganti air`.
8. Petugas pelaksana otomatis terisi ke pengguna yang sedang login apabila pengingat tidak menetapkan petugas tertentu.
9. Label pemicu pada catatan aktivitas membedakan pengingat kualitas air dari telemetri feeder.
10. Metric stok hopper diselaraskan dengan keluaran HC-SR04 yang didokumentasikan sebagai persentase (`HOPPER_REMAINING_PERCENT`, `%`). Metric lama `HOPPER_REMAINING_KG` tetap diterima untuk kompatibilitas.
11. Validasi metric hopper membatasi persentase pada 0–100 dan memeriksa satuan.
12. Indikator `Hari` yang berdiri sendiri tidak ditampilkan untuk aturan baru. Pengulangan mingguan tetap tersedia melalui pengaturan jadwal pada indikator `Waktu`; indikator hari lama hanya ditampilkan ketika mengedit aturan legacy.
13. `.env` tidak disertakan dalam paket. `.env.example`, `.gitignore`, README, kebijakan role, dan kontrak integrasi IoT ditambahkan.

## Alur yang dipertahankan

- Sensor mengirim pH, suhu, dan TDS ke `/api/iot/telemetry`.
- Website menyimpan histori pembacaan di MySQL dan nilai live/history di Firebase RTDB.
- Pengingat membuka konteks pencatatan aktivitas; membuka atau membaca notifikasi tidak mengubah status aktivitas menjadi selesai.
- Mutasi persediaan manual dicatat melalui aktivitas operasional.
- Auto-feeder mengambil perintah dari `/api/iot/feeder/commands` dan mengirim callback ke `/api/iot/feeder/executions/result`.
- Stok pakan otomatis hanya berkurang berdasarkan jumlah lemparan yang dikonfirmasi berhasil dikalikan takaran gram statis per lemparan. Callback duplikat tidak boleh mengurangi stok dua kali.

## Integrasi firmware yang masih perlu dikerjakan

Dokumentasi firmware v2.3.0 menjelaskan sensor HC-SR04 menghasilkan persentase stok hopper, tetapi daftar endpoint firmware yang diserahkan belum menyebut pengiriman metric hopper ke website. Endpoint website sudah menerima `HOPPER_REMAINING_PERCENT`, tetapi firmware perlu menambahkan POST ke `/api/iot/device-metrics` jika pengingat “hopper kosong/perlu diisi ulang” ingin dipicu otomatis dari HC-SR04.

## Pemeriksaan

- Pemeriksaan sintaks TypeScript/TSX pada 145 file sumber: tidak ditemukan syntax error.
- Build Next.js, ESLint, dan Prisma generate belum dapat dijalankan di lingkungan penyusunan paket karena dependency npm tidak berhasil diunduh dari registry. Jalankan `npm ci`, `npm run db:generate`, lalu `npm run build` di lingkungan project sebelum deployment.
- Prisma Client yang ada di arsip sumber sebelumnya tampak belum sepenuhnya sinkron dengan `prisma/schema.prisma` pada nilai default ambang kualitas air. Karena itu, regenerasi Prisma Client wajib dilakukan sebelum pengujian database.
- Ambang default suhu dan TDS pada schema saat ini adalah 6,5–7,5 dan 6,5–8,3, sedangkan mockup FR-1 menampilkan suhu sekitar 29–30,5 °C dan TDS sekitar 3,8–5,6 mg/L dengan status normal. Requirements tidak menetapkan angka ambang tersebut secara eksplisit. Nilai ini sengaja tidak saya ubah; mohon konfirmasi ambang suhu/TDS yang benar sebelum deployment agar status monitoring tidak salah.
- Paket ini belum membuktikan integrasi perangkat fisik. Lakukan pengujian end-to-end sensor, relay, motor, callback feeder, dan mutasi stok sebelum dipasang di kolam.

## Update 8 Desember 2026 — Ambang batas kualitas air per kolam

- Mengubah panel `Ambang Batas Kualitas Air Default` di halaman detail kolam dari tampilan baca-saja menjadi formulir input minimum/maksimum pH, suhu, dan TDS.
- Menambahkan penyimpanan melalui `PATCH /api/ponds/[id]` beserta validasi rentang dan audit log.
- Menjadikan enam kolom ambang batas pada model `Pond` sebagai sumber nilai FR-1. Kedua endpoint monitoring memakai helper yang sama, sehingga daftar monitoring dan detail monitoring membaca nilai tersimpan yang sama.
- Mempertahankan integrasi FR-2: pembuatan/pembaruan aturan kualitas air tetap memperbarui nilai ambang pada record kolam.
- Tidak ada migrasi baru untuk fitur ini karena enam kolom ambang sudah ada pada schema dan migrasi sebelumnya.
- Menambahkan kembali file migrasi clock recurrence yang sebelumnya hilang agar paket lengkap dapat menjalankan `prisma migrate deploy`.
