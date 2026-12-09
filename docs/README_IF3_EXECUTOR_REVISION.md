# SMART-POND IF-3 — Revisi Pelaksana

## Perubahan
- Opsi "Pelaksana Tugas / Dikerjakan Oleh" hanya:
  - Pengelola Tambak (`MANUAL`)
  - Auto-Feeder (Otomatis) (`AUTOMATIC`)
- Opsi gabungan "Pengelola Tambak + Auto-Feeder" dihapus dari seluruh formulir aktif.
- Field "Pengelola Penanggung Jawab" / "Petugas Penanggung Jawab" dihapus dari form buat, edit, dan modal pengingat.
- Sistem tidak lagi mewajibkan atau menyimpan `assignedToId` ketika membuat/mengubah pengingat. Nilainya disimpan `null`.
- Filter petugas dan label petugas pada daftar/detail pengingat dihapus.
- Mode `BOTH` tetap dikenali oleh beberapa bagian API sebagai kompatibilitas data lama, tetapi tidak dapat dipilih dari antarmuka. Ketika aturan lama dibuka pada form baru, mode dinormalisasi menjadi Pengelola Tambak.

## File yang diubah
- `src/components/modules/reminder-form-client.tsx`
- `src/components/modules/reminders-client.tsx`
- `src/components/modules/legacy-reminder-edit-client.tsx`
- `src/app/api/reminders/route.ts`
- `src/app/api/reminders/[id]/route.ts`

## Pemasangan
1. Backup folder project.
2. Ekstrak patch ke root project `smart-pond-newest`, lalu pilih Merge/Replace.
3. Tidak ada perubahan schema database dan tidak diperlukan migrasi baru.
4. Jalankan `npm run dev`.

## Pemeriksaan
Kelima file TypeScript/TSX berhasil diparse menggunakan TypeScript transpile diagnostics. Pemeriksaan ini bukan pengganti `npm run build`; jalankan build di lingkungan project lokal untuk validasi penuh.
