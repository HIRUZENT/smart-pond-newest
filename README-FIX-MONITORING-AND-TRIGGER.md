# SMART-POND — Perbaikan Monitoring FR-1 dan Dynamic Trigger FR-2

## A. Kolam tidak muncul pada Monitoring

Penyebab log `Index not defined` adalah Firebase Realtime Database belum memakai indeks `measuredAt` pada:

`/devices/{deviceCode}/telemetry/events`

Source code sekarang:
- Tetap memakai query RTDB terindeks sebagai jalur utama.
- Memakai fallback baca/filter di server jika indeks belum diterapkan, sehingga satu kegagalan indeks tidak langsung membuat `/api/monitoring` menjadi 503.
- Tidak menampilkan pesan `Belum ada kolam aktif` ketika request monitoring gagal. Pesan kosong hanya ditampilkan setelah API berhasil mengembalikan daftar kolam kosong.

Fallback membaca seluruh node event dan hanya untuk transisi/development. Deploy indeks Firebase sebelum data telemetry menjadi besar.

### Deploy Firebase Rules

Dari folder root `smartpond_work`, jalankan:

```bash
firebase login
firebase use <FIREBASE_PROJECT_ID>
firebase deploy --only database
```

`firebase.json` menunjuk ke `database.rules.json`, yang berisi indeks:

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "devices": {
      "$deviceCode": {
        "telemetry": {
          "events": {
            ".indexOn": ["measuredAt"]
          }
        }
      }
    }
  }
}
```

Jika tidak memakai Firebase CLI, buka Firebase Console → Realtime Database → Rules, lalu pastikan indeks `measuredAt` berada tepat pada `devices/$deviceCode/telemetry/events`. Jangan menghapus aturan akses lain yang memang digunakan project.

## B. Indikator FR-2

Daftar indikator pada form pengingat sekarang hanya:
- pH Air — satuan pH.
- Suhu Air — satuan °C.
- TDS — satuan mg/L.
- Sisa Pakan Feeder — satuan kg, per perangkat feeder aktif.
- Waktu — input jam HH:mm dengan zona Asia/Jakarta.

Indikator sensor dan feeder muncul berdasarkan perangkat `isActive=true` yang sudah ditautkan ke kolam terpilih. `isOnline` adalah status konektivitas dan hanya ditampilkan sebagai informasi; status offline tidak menghapus indikator aktif dari pilihan. Saat offline, aplikasi memberi peringatan agar perangkat mengirim heartbeat/telemetry kembali.

Operator:
- Waktu: hanya `=`, dievaluasi scheduler setiap menit.
- pH, Suhu, TDS, dan Sisa Pakan Feeder: operator numerik `<`, `≤`, `>`, `≥`, `=`, `≠`, `Di antara`, dan `Di luar rentang`.
- Saat indikator diganti, operator, nilai awal, input, label, dan satuan ikut di-reset sesuai indikator baru.

Indikator Hari tidak ditampilkan pada form pembuatan aturan baru. Dukungan backend terhadap aturan lama yang telah tersimpan tidak dihapus.

## C. Catatan environment

`next.config.ts` menetapkan `turbopack.root` ke direktori project agar Next.js tidak mengambil `package-lock.json` dari folder induk `Downloads`.

## D. Verifikasi setelah pemasangan

1. Jalankan `npm install`, `npx prisma generate`, `npm run lint`, dan `npm run build`.
2. Deploy Firebase Rules.
3. Buka `/monitoring`: daftar kolam aktif harus tetap tampil meskipun belum ada telemetry; nilai sensor akan tampil setelah event RTDB tersedia.
4. Buka `/reminders/new`, pilih kolam, lalu pastikan indikator mengikuti perangkat aktif yang ditautkan ke kolam.
5. Pilih Suhu: operator numerik tampil dan input menunjukkan `°C`.
6. Pilih TDS: input menunjukkan `mg/L`; pilih pH: input menunjukkan `pH`.
7. Pilih feeder: input menunjukkan `kg`.
8. Pilih Waktu: input jam `HH:mm`, operator `=`, zona `WIB`.
9. Pastikan status offline hanya memunculkan peringatan, bukan menyembunyikan indikator perangkat aktif.
