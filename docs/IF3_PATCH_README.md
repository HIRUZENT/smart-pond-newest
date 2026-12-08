# Patch IF-3 Pengaturan Jadwal & Pengingat

Patch ini memperbarui builder `/reminders/new`, edit pengingat, API create/update, evaluasi kondisi, dan ringkasan pada daftar pengingat.

## Pemasangan

1. Buat backup folder project dan database terlebih dahulu.
2. Ekstrak patch ZIP ke folder utama `smart-pond-newest`, lalu gabungkan folder `src`, `prisma`, dan `docs`.
3. Pastikan `.env` lokal tidak tertimpa.
4. Jalankan:

```powershell
npm run db:generate
npm run db:deploy
npm run dev
```

Tidak perlu `migrate reset`. Migrasi baru hanya menambahkan kolom nullable `logicToNext` ke tabel `reminder_condition_groups`.

## File yang berubah

- `src/components/modules/reminder-form-client.tsx`
- `src/app/api/reminders/route.ts`
- `src/app/api/reminders/[id]/route.ts`
- `src/app/(dashboard)/reminders/[id]/edit/page.tsx`
- `src/lib/reminder-condition-evaluator.ts`
- `src/components/modules/reminders-client.tsx`
- `prisma/schema.prisma`
- `prisma/migrations/20261208170000_add_per_group_reminder_logic/migration.sql`

## Pemeriksaan

Parser/transpiler TypeScript berhasil memproses semua file TypeScript/TSX yang diubah. Build Next.js penuh belum diverifikasi karena dependency registry tidak tersedia pada lingkungan penyusunan patch. Setelah pemasangan, jalankan `npm run build` di komputer lokal untuk pemeriksaan final.
