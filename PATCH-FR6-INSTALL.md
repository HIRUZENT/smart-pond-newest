# SMART-POND — FR-6 Manajemen Persediaan

Patch ini menambahkan UI dan API FR-6 pada struktur Next.js 16 / Prisma 7 yang digunakan oleh bundle SMART-POND sebelumnya.

## File yang ditambahkan

- `src/app/(dashboard)/inventory/[id]/page.tsx`
- `src/app/api/inventory/[id]/movements/export/route.ts`
- `src/components/modules/inventory/inventory-client.tsx`
- `src/components/modules/inventory/inventory-detail-client.tsx`
- `src/components/modules/inventory/inventory-form-modal.tsx`
- `src/components/modules/inventory/inventory-status-badge.tsx`
- `src/lib/inventory-movements.ts`
- `src/lib/inventory.ts`

## File yang diganti

- `src/app/(dashboard)/inventory/page.tsx`
- `src/app/api/inventory/route.ts`
- `src/app/api/inventory/[id]/route.ts`
- `src/app/api/inventory/[id]/movements/route.ts`
- `src/components/layout/dashboard-shell.tsx`

## Perilaku yang diimplementasikan

1. Daftar barang dengan pencarian, tab status Semua/Aman/Stok Rendah/Habis, pagination enam barang per halaman, dan empty state.
2. Modal tambah/edit barang mengikuti desain. Modal hanya mengelola nama, satuan, dan batas minimum; `currentStock` tidak dapat diubah dari form.
3. Status stok dihitung dengan aturan:
   - `HABIS` jika `currentStock <= 0`.
   - `STOK_RENDAH` jika `currentStock > 0 && currentStock <= minimumStock`.
   - `AMAN` jika `currentStock > minimumStock`.
4. Detail barang berisi ringkasan stok, riwayat mutasi, filter arah, filter periode, pencarian, pagination, dan ekspor CSV.
5. Perubahan stok tetap dilakukan melalui FR-3 (`/activities`). Endpoint mutasi pada FR-6 hanya menyediakan GET untuk riwayat; tidak ada POST langsung dari halaman persediaan.
6. `ADMIN` dan `PENGELOLA` dapat menambah/mengedit master barang. `PETUGAS` dapat melihat daftar/detail/riwayat, tetapi tidak dapat mengelola master barang.
7. Perubahan satuan pada barang yang sudah memiliki saldo atau riwayat memerlukan konfirmasi eksplisit. Histori lama tetap memakai `unitSnapshot`; tidak ada konversi otomatis.

## Persyaratan schema

Patch ini tidak mengubah `prisma/schema.prisma` dan tidak membutuhkan migrasi jika schema lokal sudah memiliki model/field berikut:

- `InventoryItem`: `id`, `name`, `unit`, `currentStock`, `minimumStock`, `isActive`, `createdById`, relasi `_count.movements`.
- `InventoryMovement`: `itemId`, `activityId`, `feederExecutionId`, `direction`, `source`, `quantity`, `unitSnapshot`, `note`, `occurredAt`, `createdById`, relasi `activity`, `createdBy`, `feederExecution`.
- `InventoryMovementSource`: `MANUAL` dan `FEEDER`.
- `FeederExecution`: `deviceNameSnapshot`, `deviceCodeSnapshot`, relasi `activity`.

Field-field tersebut sesuai dengan schema di bundle SMART-POND-FR5 yang menjadi basis patch.

## Cara memasang

1. Backup project lokal.
2. Extract ZIP patch ke root project sehingga folder `src/` tergabung dengan folder `src/` lokal. Izinkan file yang disebut pada bagian "File yang diganti" untuk ditimpa.
3. Jalankan:

```bash
npx prisma generate
npx tsc --noEmit
npm run lint
npm run dev
```

Tidak perlu menjalankan `prisma migrate reset`. Tidak ada perubahan schema pada patch ini.

## Catatan verifikasi

Semua file TypeScript/TSX dalam patch lolos pemeriksaan sintaks TypeScript. Pemeriksaan penuh `tsc` dan ESLint tidak dapat dijalankan di lingkungan pembuat patch karena dependensi `node_modules` tidak tersedia; jalankan perintah di atas di project lokal setelah memasang dependensi.
