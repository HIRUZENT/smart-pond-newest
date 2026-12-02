# SMART-POND — FR-2 Dynamic Rule Builder

Update ini menyelaraskan form IF-3 Pengaturan Pengingat Pemeliharaan dengan notes desain terbaru. Implementasi memakai struktur API, evaluator, scheduler, Prisma model, dan integrasi FR-7/FR-6 yang sudah ada pada project.

## File utama yang disesuaikan

- `src/components/modules/reminder-form-client.tsx` — slicing form, daftar indikator dinamis, operator dan input nilai dinamis, pilihan pelaksana, serta alokasi barang.
- `src/app/(dashboard)/reminders/new/page.tsx` — sumber data kolam aktif, user aktif, perangkat aktif yang ditautkan ke kolam, dan master barang aktif. File ini sudah memuat query yang dibutuhkan oleh form.
- `src/app/api/reminders/route.ts` — validasi server-side kondisi, penyimpanan grup AND/OR, dan sinkronisasi ambang batas air FR-7. Endpoint ini dipertahankan karena sudah menerima operator dinamis dan `OUTSIDE_RANGE`.
- `src/lib/reminder-condition-evaluator.ts` — evaluasi pembacaan air, telemetry feeder, serta virtual Waktu (dukungan Hari dipertahankan hanya untuk aturan lama).
- `src/app/api/cron/reminders/route.ts` — scheduler Jam/Hari. Endpoint ini harus dipanggil setiap menit.

## Aturan daftar indikator

Form hanya menerima kolam aktif. Setelah kolam dipilih, pilihan indikator disusun dari perangkat pada kolam tersebut:

- pH Air, Suhu Air, dan TDS muncul jika terdapat sensor yang aktif dan ditautkan ke kolam terpilih; status online tidak menyembunyikan indikator.
- Waktu selalu tersedia karena merupakan indikator virtual yang dihitung server. Hari tidak ditawarkan pada form pembuatan aturan baru.
- Jumlah Sisa Pakan Feeder muncul per Auto-Feeder yang aktif dan ditautkan ke kolam terpilih. Perangkat harus mengirim `HOPPER_REMAINING_KG` dalam satuan `kg`.
- Saat kolam diganti, kondisi sebelumnya direset agar device ID dari kolam lama tidak terbawa.
- Indikator yang sama tidak dapat dipilih dua kali pada satu rule.

Query halaman create membatasi perangkat dengan `isActive: true` dan `pondId` terisi. Status `isOnline` dibaca terpisah dari Firebase untuk informasi konektivitas, bukan sebagai syarat menampilkan indikator.

## Operator dan input dinamis

| Jenis indikator | Input nilai | Operator yang tersedia |
|---|---|---|
| pH, Suhu, TDS | Angka + satuan | `<`, `<=`, `>`, `>=`, `=`, `!=`, Di antara, Di luar rentang |
| Waktu | Input waktu `HH:mm` WIB | Hanya operator `=` agar scheduler memicu pada menit yang ditentukan |
| Sisa pakan feeder | Angka + `kg` | Semua operator di atas |

Ketika pH/Suhu/TDS dipilih, form otomatis menggunakan operator `Di luar rentang` dan mengisi batas minimum serta maksimum dari konfigurasi FR-7 kolam. Jika operator diganti menjadi `>`/`>=`, nilai awal mengambil batas maksimum FR-7. Jika diganti menjadi `<`/`<=`, nilai awal mengambil batas minimum FR-7. Pengguna tetap dapat mengubah nilainya.

Untuk indikator numerik `BETWEEN` dan `OUTSIDE_RANGE`, form menampilkan nilai batas kedua. Nilai awal harus lebih kecil daripada batas kedua. Waktu tidak menyediakan operator rentang.

Saat rule kualitas air disimpan, API yang sudah ada menyelaraskan nilai `OUTSIDE_RANGE` atau pembanding satu batas yang didukung ke kolom ambang batas FR-7. `EQ`, `NEQ`, dan `BETWEEN` tetap menjadi kondisi rule, tetapi tidak mengubah rentang aman FR-7 karena tidak dapat direpresentasikan sebagai satu rentang aman sederhana.

## Logika grup dan jadwal

- Kondisi dalam satu grup mendukung DAN/ATAU.
- Antarkelompok mendukung DAN/ATAU.
- Contoh: `Waktu = 07:00` menghasilkan pemicu pada pukul 07.00 WIB.
- Aturan lama yang menggunakan Hari tetap didukung evaluator backend, tetapi tidak ditawarkan pada form pembuatan aturan baru.
- Jam disimpan sebagai menit sejak tengah malam: 00:00 = 0 sampai 23:59 = 1439.
- Scheduler `/api/cron/reminders` wajib berjalan setiap menit dengan `Authorization: Bearer <CRON_SECRET>`.

## Pelaksana

- Pengguna aktif Admin/Pengelola tersedia sebagai pelaksana manual.
- Auto-Feeder aktif dan online pada kolam terpilih tersedia sebagai pelaksana otomatis.
- Sensor ditampilkan sebagai perangkat monitoring saja dan tidak dapat dipilih sebagai pelaksana tindakan.
- Eksekusi fisik feeder tetap memerlukan kontrak perintah/acknowledgement firmware. Rule yang tersimpan tidak boleh dianggap sebagai bukti motor feeder telah berjalan.

## Pengeluaran dan pemasukan barang

- Nama barang berasal dari master barang FR-6 yang aktif.
- Satuan mengikuti barang yang dipilih dan bersifat read-only.
- Jenis alokasi: Pengeluaran (Pemakaian) atau Pemasukan.
- Jumlah diisi pengguna.
- Menyimpan rule tidak mengubah stok. Mutasi dicatat saat aktivitas benar-benar dilakukan.
- Untuk pelaksana Auto-Feeder, template mutasi manual dinonaktifkan. Stok feeder hanya boleh diperbarui berdasarkan jumlah pakan yang benar-benar dikeluarkan dan dikonfirmasi perangkat.

## Cara menerapkan

1. Backup project lokal.
2. Ekstrak ZIP update ini.
3. Salin folder `smartpond_work` ke lokasi project, lalu sesuaikan/overwrite file project dengan isi folder tersebut.
4. Pastikan `.env` lokal tetap milikmu dan tidak diganti oleh ZIP.
5. Jalankan:

```bash
npx prisma generate
npm run dev
```

Tidak ada perubahan schema Prisma atau migration baru pada penyesuaian form ini.

## Pengujian minimum

1. Pilih kolam tanpa sensor aktif: pH/Suhu/TDS tidak muncul, Waktu tetap muncul.
2. Pilih kolam dengan sensor aktif: pH/Suhu/TDS muncul dan nilai default mengambil batas FR-7, meskipun koneksi sedang offline.
3. Ganti operator pH/TDS ke `>`: nilai awal mengambil batas maksimum; ganti ke `<`: nilai awal mengambil batas minimum.
4. Pilih feeder aktif: indikator sisa pakan per feeder muncul dengan satuan kg.
5. Pilih Waktu `= 07:00`; pastikan scheduler dipanggil setiap menit pada zona Asia/Jakarta.
6. Pilih barang FR-6: satuan otomatis berubah sesuai master barang dan tidak dapat diedit.
7. Coba pilih sensor sebagai pelaksana: opsi sensor harus nonaktif; Auto-Feeder dapat dipilih untuk tindakan otomatis.

## Batas verifikasi

File TSX yang diubah lolos pemeriksaan transpile/sintaks TypeScript. `npm ci` offline tidak dapat diselesaikan karena satu paket belum tersedia di cache npm, sehingga `next build` penuh belum dapat diverifikasi di lingkungan pembuatan ZIP. Jalankan `npm install`/`npm ci` pada komputer project sebelum `npm run build`.


## Sumber status perangkat

Daftar indikator IF-3 menggunakan status administratif `isActive` dan penautan kolam dari MySQL. Presence Firebase ditampilkan terpisah sebagai status konektivitas dan tidak menyembunyikan indikator perangkat aktif. Status SQL tetap diperbarui watchdog sebagai mirror untuk validasi server-side FR-2.

