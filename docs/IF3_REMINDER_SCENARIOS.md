# IF-3 — Pengaturan Jadwal & Pengingat

Dokumen ini menjelaskan implementasi builder pengingat berdasarkan skenario IF-3 yang diberikan.

## Indikator yang tersedia

| Indikator | Sumber | Bentuk nilai |
|---|---|---|
| pH Air | Sensor kualitas air | Ambang minimum/maksimum kolam |
| Suhu Air | Sensor kualitas air | Ambang minimum/maksimum kolam |
| TDS | Sensor kualitas air | Ambang minimum/maksimum kolam |
| Jam | Scheduler aplikasi | Jam `HH:mm` zona `Asia/Jakarta` |
| Hari | Scheduler aplikasi | Senin sampai Minggu |
| Sisa Pakan Feeder (%) | Telemetry feeder HC-SR04 | Persentase 0–100% |

Indikator pH, suhu, dan TDS hanya tersedia jika ada sensor aktif yang terhubung ke kolam terpilih. Indikator sisa pakan hanya tersedia jika ada feeder aktif pada kolam tersebut. Jam dan Hari tidak memerlukan perangkat.

## Operator

- Sensor air dan persentase sisa pakan: `<`, `≤`, `>`, `≥`, `=`, `≠`, `Di antara`, dan `Di luar rentang`.
- Jam: hanya `=` agar scheduler memicu pada menit yang dipilih.
- Hari: `=` atau `≠`.

Nilai pH, suhu, dan TDS ditawarkan dari batas kolam yang tersimpan. Menambahkan kondisi kedua untuk parameter yang sama secara otomatis memilih sisi batas yang berlawanan jika kondisi sebelumnya memakai operator `<`, `≤`, `>`, atau `≥`.

## Logika kondisi

- `logicOperator` menggabungkan beberapa indikator dalam satu grup.
- `logicToNext` menghubungkan satu grup dengan grup setelahnya. Setiap pemisah dapat diatur sendiri.
- Evaluasi antargrup menggunakan prioritas Boolean standar: `DAN` dievaluasi sebelum `ATAU`.
- `ReminderRule.logicBetweenGroups` tetap dipertahankan sebagai fallback untuk data lama yang belum memiliki `logicToNext`.

## Skenario yang dicakup

### 1. pH di luar rentang

- Grup 1: `pH < batas minimum` ATAU `pH > batas maksimum`.
- Operator dalam grup: `ATAU`.

### 2. Suhu atau TDS di luar rentang

- Buat kondisi rendah dan tinggi untuk parameter yang dipilih.
- Gunakan `ATAU` di dalam grup jika salah satu kondisi cukup untuk membuat pengingat.
- Tambahkan grup lain jika ingin menggabungkan parameter berbeda.

### 3. Kombinasi sensor dan feeder

- Grup 1: kondisi TDS, misalnya `TDS > 50`.
- Grup 2: persentase sisa pakan feeder, misalnya `≤ 15%` sebagai contoh ambang yang perlu dikalibrasi.
- Atur konektor antargrup menjadi `DAN` jika kedua kondisi harus terpenuhi.

### 4. Jadwal harian

- Grup 1: `Jam = 06:00` ATAU `Jam = 18:00`.
- Tidak perlu grup Hari; tanpa kondisi Hari, jam berlaku setiap hari.

### 5. Jadwal mingguan

- Grup 1: `Jam = 09:00` ATAU `Jam = 21:00`.
- Grup 2: `Hari = Sabtu` ATAU `Hari = Minggu`.
- Hubungkan Grup 1 dan Grup 2 dengan `DAN`.

### 6. Hopper kosong

Kontrak telemetry saat ini mengirim `HOPPER_REMAINING_PERCENT` dalam rentang 0–100%. Sistem belum menerima status teks `Kosong/Terisi` secara terpisah. Nilai `0%` dapat dipakai untuk kondisi kosong hanya jika firmware dan kalibrasi fisik memastikan bahwa hopper kosong dilaporkan sebagai 0%. Jika tidak, gunakan ambang persentase yang sudah dikalibrasi.

## Pelaksana dan persediaan

- `Pengelola Tambak` menggunakan mode `MANUAL` dan dapat memiliki template pemasukan/pengeluaran barang.
- `Auto-Feeder` menggunakan mode `AUTOMATIC`; pengguna harus memilih feeder aktif, jenis pakan dengan satuan gram, dan jumlah lemparan.
- `Pengelola Tambak + Auto-Feeder` tetap tersedia sesuai kebutuhan FR-2.
- `Jumlah Iterasi Pelaksanaan` berbeda dari `Jumlah Lemparan`. Iterasi adalah jumlah siklus tindak lanjut yang direncanakan; jumlah lemparan adalah parameter perintah perangkat.
- Penyimpanan aturan tidak langsung mengubah stok. Stok feeder hanya berkurang berdasarkan lemparan berhasil yang dikonfirmasi perangkat.

## Perubahan database

Migrasi `20261208170000_add_per_group_reminder_logic` menambahkan kolom nullable `logicToNext` pada `reminder_condition_groups`. Kolom nullable menjaga kompatibilitas aturan lama yang masih menggunakan `reminder_rules.logicBetweenGroups`.
