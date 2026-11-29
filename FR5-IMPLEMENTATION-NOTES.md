# FR-5 — Kelola Pengguna

Implementasi ini menyelaraskan halaman daftar akun dan formulir pengelolaan akun dengan desain IF-10 dan IF-11.

## Halaman

- `/users`: daftar akun, pencarian, filter role, jumlah akun per role, status akun, dan pagination 6 akun per halaman.
- `/users/new`: formulir pendaftaran akun Pengelola Tambak atau Petugas Operasional Lapangan.
- `/users/[id]`: detail dan pembaruan identitas, role, status, serta reset kata sandi.

## Role dan akses

Database sekarang mengenal tiga role:

- `ADMIN`: administrasi pengguna, kolam, perangkat, dan seluruh modul.
- `PENGELOLA`: monitoring kualitas air, pengaturan pengingat, pencatatan aktivitas, aktivitas & biaya, serta persediaan.
- `PETUGAS`: pencatatan aktivitas lapangan, aktivitas & biaya, dan notifikasi. Petugas tidak diberi akses ke pengaturan pengingat, monitoring, master persediaan, akun pengguna, atau pengelolaan kolam.

Akun ADMIN awal tetap dibuat melalui seed. Form pendaftaran hanya menawarkan dua role operasional sesuai IF-11.

## Kebijakan akun

- Email harus unik dan disimpan dalam huruf kecil.
- Nomor WhatsApp/telepon wajib diisi (8–30 karakter).
- Kata sandi minimal 12 karakter dan harus memuat huruf kecil, huruf kapital, angka, serta simbol.
- Kata sandi disimpan menggunakan bcrypt; tidak pernah dikembalikan oleh API daftar/detail.
- Akun baru dan akun yang password-nya di-reset wajib mengganti password pada login pertama/berikutnya.
- Perubahan role, status, atau password mencabut sesi aktif pengguna tersebut.
- Admin tidak dapat menonaktifkan atau menurunkan role akun sendiri. Admin aktif terakhir tidak dapat dinonaktifkan atau diturunkan role-nya.

## Database migration

Migration baru:

`prisma/migrations/20261129020000_add_petugas_role/migration.sql`

Migration menambahkan nilai `PETUGAS` ke enum MySQL `users.role`. Data lama dengan role `ADMIN` dan `PENGELOLA` tetap dipertahankan.

Setelah menyalin patch ke root project, jalankan:

```bash
npx prisma migrate deploy
npx prisma generate
npx tsc --noEmit
npm run lint
npm run build
```

Jalankan `npx prisma generate` setelah migration agar client Prisma di `src/generated/prisma` sesuai dengan enum baru.
