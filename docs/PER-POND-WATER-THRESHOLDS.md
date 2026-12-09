# Pengaturan Ambang Batas Kualitas Air per Kolam

## Tujuan

Bagian **Ambang Batas Kualitas Air Default** pada halaman detail kolam sekarang dapat diedit oleh ADMIN. Nilai disimpan pada record `Pond` di MySQL dan dipakai sebagai batas pembanding pada FR-1 Monitoring Kualitas Air.

## Nilai awal

- pH: minimum 6.5, maksimum 8.5
- Suhu: minimum 6.5, maksimum 7.5 °C
- TDS: minimum 6.5, maksimum 8.3 mg/L

Nilai awal di atas mengikuti nilai default project. Setiap kolam menyimpan nilainya sendiri.

## Field database yang digunakan

Tidak ada kolom atau migrasi database baru. Fitur memakai enam kolom `Pond` yang sudah tersedia:

- `phMinimum`, `phMaximum`
- `temperatureMinimum`, `temperatureMaximum`
- `tdsMinimum`, `tdsMaximum`

## Alur simpan

1. ADMIN membuka `/ponds/[id]`.
2. ADMIN mengubah batas minimum dan maksimum.
3. Frontend memvalidasi nilai dasar, lalu mengirim `PATCH /api/ponds/[id]` dengan objek `waterQualityThresholds`.
4. API memvalidasi nilai dan menyimpan keenam kolom dalam transaksi bersama audit log.
5. `/api/monitoring` dan `/api/monitoring/[id]` membaca batas yang sama melalui `getPondWaterQualityThresholds`.
6. Dashboard monitoring dan detail monitoring memperbarui data melalui polling berkala (10 detik).

## Validasi

- Semua enam nilai wajib diisi saat menyimpan konfigurasi ambang.
- Nilai maksimal dua angka desimal.
- pH: 0 sampai 14.
- Suhu: 0 sampai 100 °C.
- TDS: 0 sampai 999.99 mg/L (sesuai kapasitas `DECIMAL(5,2)`).
- Batas minimum harus lebih kecil daripada batas maksimum.

## Hubungan dengan FR-2

Aturan pengingat kualitas air FR-2 tetap mengevaluasi kondisi sesuai kondisi/pemicu yang tersimpan pada masing-masing aturan. Ketika aturan kualitas air dibuat atau diedit, API FR-2 juga memperbarui batas kolam yang tersimpan. Dengan demikian nilai terakhir yang disimpan pada kolam menjadi batas tampilan/status monitoring FR-1. Mengedit batas di halaman konfigurasi kolam mengubah acuan status monitoring tanpa mengubah definisi kondisi pada aturan pengingat yang sudah ada.

## Hak akses

Pengubahan konfigurasi kolam tetap dibatasi untuk role `ADMIN`. Role `PENGELOLA` tetap dapat membuka halaman monitoring, tetapi tidak dapat mengubah pengaturan kolam.
