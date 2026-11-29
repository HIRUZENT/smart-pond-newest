# SMART-POND — Patch perbaikan ESLint

Patch ini ditujukan untuk 4 error `react-hooks/set-state-in-effect` dan 2 warning `@typescript-eslint/no-unused-vars` pada output lint yang dikirim.

## File yang diganti

- `src/components/modules/activities-workspace.tsx`
- `src/components/modules/inventory/inventory-client.tsx`
- `src/components/modules/inventory/inventory-detail-client.tsx`
- `src/components/modules/inventory/inventory-form-modal.tsx`

## Perubahan

- Fetch awal di tiga komponen dijadwalkan ke microtask (`Promise.resolve().then(...)`) dan tetap dibatalkan dengan `AbortController`. Fungsi loader tetap mengelola loading/error/data.
- `inventory-form-modal.tsx` menginisialisasi state dari `item` saat mount; parent memberi `key` berdasarkan ID barang agar form di-remount saat item berubah. Tidak ada lagi reset state sinkron di `useEffect`.
- Menghapus `newExpense`, state `expenses`, dan setter/hydration form yang tidak dipakai. Data `activity.expenses` yang sudah tersimpan tetap dipertahankan dan tetap ditampilkan pada detail aktivitas; hanya state form yang memang tidak digunakan yang dibersihkan.

## Cara memasang (PowerShell)

1. Backup folder proyek.
2. Extract ZIP ini ke root `smart-pond-newest` dan pilih **Replace/Overwrite** untuk file yang sama.
3. Jalankan:

```powershell
npx tsc --noEmit
npm run lint
```

Patch ini hanya mengganti empat file di atas. Verifikasi akhir tetap perlu dijalankan pada project lokal karena versi dependency dan file lokal dapat berbeda.
