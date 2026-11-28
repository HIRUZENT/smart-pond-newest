# SMART-POND hotfix untuk error TypeScript, Next.js, dan Prisma

## A. Terapkan file kode

Salin file di dalam folder patch ke root project dengan struktur folder yang sama,
lalu izinkan file lama diganti:

- `src/app/api/auth/regist/route.ts`
- `src/app/api/iot/water-quality/route.ts`
- `src/app/(auth)/login/page.tsx`
- `src/app/(dashboard)/layout.tsx`
- `next.config.ts`

File `regist` sengaja menolak pendaftaran publik. Pembuatan akun tetap dilakukan
oleh ADMIN melalui Manajemen Pengguna.

## B. Perbaiki migration dengan aman

Migration pertama sudah membuat foreign key `feeder_executions_pondId_fkey`.
Migration ketiga yang lama mencoba membuat foreign key itu lagi dan juga menghapus
foreign key `user_sessions_userId_fkey` tanpa membuatnya kembali.

**Jangan langsung menjalankan `migrate resolve --applied`.** MySQL dapat sudah
menjalankan sebagian statement migration sebelum statement terakhir gagal.

### 1. Backup dan periksa error asli

Backup database terlebih dahulu, kemudian jalankan di MySQL:

```sql
SELECT
  migration_name,
  started_at,
  finished_at,
  rolled_back_at,
  logs
FROM `_prisma_migrations`
WHERE migration_name = '20261127060450_add_user_sessions';

SHOW CREATE TABLE `user_sessions`;
SHOW INDEX FROM `user_sessions`;
SHOW CREATE TABLE `feeder_executions`;
```

Jika log menyebut duplicate constraint `feeder_executions_pondId_fkey`,
maka kemungkinan statement pertama sampai keempat di migration ketiga sudah
berhasil dan statement terakhir gagal.

### 2. Pulihkan schema ke kondisi sebelum migration ketiga

Lakukan langkah ini **hanya jika** hasil pemeriksaan menunjukkan:
- index `user_sessions_userId_revokedAt_idx` sudah ada;
- index `user_sessions_userId_expiresAt_idx` sudah tidak ada;
- `tokenHash` sudah `VARCHAR(64)`;
- foreign key `user_sessions_userId_fkey` sudah tidak ada;
- foreign key `feeder_executions_pondId_fkey` masih ada.

Jalankan SQL berikut untuk membatalkan perubahan parsial migration ketiga:

```sql
ALTER TABLE `user_sessions`
DROP INDEX `user_sessions_userId_revokedAt_idx`;

CREATE INDEX `user_sessions_userId_expiresAt_idx`
ON `user_sessions`(`userId`, `expiresAt`);

ALTER TABLE `user_sessions`
MODIFY `tokenHash` VARCHAR(191) NOT NULL;

ALTER TABLE `user_sessions`
ADD CONSTRAINT `user_sessions_userId_fkey`
FOREIGN KEY (`userId`) REFERENCES `users`(`id`)
ON DELETE CASCADE ON UPDATE CASCADE;
```

Jangan drop atau membuat ulang foreign key `feeder_executions_pondId_fkey`.
Foreign key tersebut sudah benar dari migration awal.

### 3. Tandai migration gagal sebagai rolled back

Setelah kondisi tabel kembali seperti sebelum migration ketiga, ganti file:

`prisma/migrations/20261127060450_add_user_sessions/migration.sql`

dengan file `migration.sql` yang ada di patch ini.

Kemudian jalankan:

```powershell
npx prisma migrate resolve --rolled-back "20261127060450_add_user_sessions"
npx prisma migrate dev
npx prisma migrate status
```

Migration yang sudah diperbaiki akan:
- mengubah `tokenHash` menjadi `VARCHAR(64)`;
- mengganti index `userId + expiresAt` menjadi `userId + revokedAt`;
- mempertahankan foreign key `user_sessions_userId_fkey`;
- tidak membuat ulang foreign key feeder yang sudah ada.

### 4. Jika kondisi database tidak sama

Jika log menyebut error selain duplicate constraint, atau kondisi tabel tidak sama
dengan daftar pada langkah 2, **berhenti dan jangan jalankan SQL rollback di atas**.
Kirimkan nilai `logs` serta hasil `SHOW CREATE TABLE` agar langkah pemulihan
disesuaikan dengan keadaan database aktual.

## C. Bersihkan cache Next.js dan cek ulang

Hentikan server dengan Ctrl+C. Dari root project:

```powershell
Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
npx prisma generate
npx prisma migrate status
npx tsc --noEmit
npm run dev
```

Jangan menghapus `package-lock.json` milik folder induk secara membabi buta.
Konfigurasi `turbopack.root: process.cwd()` di patch ini menetapkan root project
saat `npm run dev` dijalankan dari folder project.

## D. Jangan reset database

Jangan menjalankan:

```powershell
npx prisma migrate reset
```

Perintah tersebut dapat menghapus data pada database development.
