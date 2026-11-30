# SMART-POND — Patch Kebijakan Role Final

## Kebijakan role

SMART-POND hanya memiliki dua role:
- `ADMIN`: seluruh fitur, termasuk Manajemen Akun.
- `PENGELOLA`: seluruh fitur operasional, termasuk Manajemen Kolam dan Perangkat, kecuali Manajemen Akun.

## Perubahan yang termasuk dalam patch

1. Sidebar dan dashboard menampilkan Manajemen Kolam & Perangkat untuk kedua role.
2. Halaman daftar/detail kolam tidak lagi membatasi akses hanya untuk ADMIN.
3. API kolam dan perangkat menerima ADMIN maupun PENGELOLA.
4. API dan halaman Manajemen Akun tetap khusus ADMIN.
5. Migration baru mengubah akun legacy `PETUGAS` menjadi `PENGELOLA`, lalu memastikan enum MySQL hanya berisi `ADMIN` dan `PENGELOLA`.

## Cara menerapkan

1. Backup database terlebih dahulu.
2. Ekstrak isi ZIP ini ke root proyek SMART-POND dan izinkan file yang sama ditimpa.
3. Pastikan Prisma CLI tersedia. Pada source project yang diaudit, dependency `prisma` belum tercantum di `package.json` dan `package-lock.json`, meskipun script database menggunakannya. Tambahkan dependency Prisma CLI versi yang sesuai dengan `@prisma/client` sebelum menjalankan migration.
4. Jalankan `npx prisma migrate deploy` pada environment yang terhubung ke database target.
5. Regenerate Prisma Client sesuai konfigurasi proyek.
6. Uji login dengan akun ADMIN dan PENGELOLA.

## Pengujian yang dilakukan pada patch

Pemeriksaan statis memastikan:
- enum Prisma berisi hanya `ADMIN` dan `PENGELOLA`;
- modul Kelola Kolam & Perangkat tampil untuk kedua role;
- keenam endpoint FR-7 menerima kedua role;
- pembatasan ADMIN tetap hanya pada Manajemen Akun;
- migration memetakan `PETUGAS` menjadi `PENGELOLA` sebelum menghapus nilai enum lama.

Build dan integration test belum dapat dijalankan di lingkungan audit karena `node_modules` dan konfigurasi environment/database tidak disertakan.
