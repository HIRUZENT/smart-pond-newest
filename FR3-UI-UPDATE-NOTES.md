# FR-3 form alignment update

This update aligns the manual activity form with the supplied UI reference.

## Form layout

1. **Data Utama Aktivitas Tambak**
   - Nama Tindakan
   - Pilih Kolam Sasaran
   - Tanggal Pelaksanaan
   - Waktu / Jam Mulai
   - Selesai Dilakukan Pada
   - Arahan Tindakan / Instruksi SOP
   - Petugas Pelaksana Lapangan / Alat
   - Status: Selesai / Untuk Dilakukan
2. **Pengeluaran & Pemasukan Barang Operasional**
   - Jenis Alokasi (OUT / IN)
   - Nama Barang
   - Satuan is read from the selected inventory item
   - Jumlah
   - Bukti / Lampiran (JPG, PNG, WEBP, PDF; maximum 5 MB)
   - Add and remove rows

The activity type is stored internally as `OTHER` for manual entries and `FOLLOW_UP` when launched from a reminder. This field is not shown because it is not present in the supplied design.

## Data model update

The form can select either a field user or a device. `OperationalActivity.responsibleDeviceId` stores the selected device. Inventory proof files are linked to their exact ledger row through `ActivityAttachment.inventoryMovementId`.

Apply the migration and regenerate Prisma Client:

```bash
npx prisma migrate deploy
npx prisma generate
```

For local development, the migration can also be applied with `npx prisma migrate dev`.

## Attachment storage

Files are stored locally under `storage/activity-attachments/<activityId>/` and metadata is stored in `activity_attachments`. The directory is git-ignored. The upload endpoint enforces a 5 MB limit and accepts JPG, PNG, WEBP, and PDF. The download endpoint requires an authenticated ADMIN or PENGELOLA session.

**Deployment note:** local disk is suitable for a single-machine/local deployment. For multi-instance or serverless hosting, replace the local filesystem adapter with shared object storage before production deployment.

## Inventory behavior

- The selected item's unit is displayed automatically; there is no unit conversion.
- `OUT` decrements current stock only when sufficient stock is available.
- `IN` increments current stock.
- Activity creation/update and stock ledger writes remain transactional.
- Existing inventory movements are immutable in the edit form. New rows append new ledger entries; existing movements are not deleted or rewritten.
- Inventory rows are disabled while status is **Untuk Dilakukan** so planned tasks do not change stock before completion.
