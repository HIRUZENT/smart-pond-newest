# Perubahan Konfigurasi Trigger Waktu SMART-POND

Halaman yang diperbarui: `/reminders/new`.

## Pilihan jadwal untuk indikator Waktu

1. **Setiap beberapa hari**: interval 1–365 hari dan jam pemicu.
2. **Hari tertentu setiap minggu**: Senin–Minggu dan jam pemicu.
3. **Setiap hari**: jam pemicu.
4. **Tanggal tertentu setiap bulan**: tanggal 1–31 dan jam pemicu.

Semua jadwal menggunakan zona waktu `Asia/Jakarta` (WIB) dan diperiksa scheduler setiap menit.

## Cara kerja interval beberapa hari

Interval dihitung berdasarkan tanggal pembuatan kondisi jadwal. Contohnya, jadwal 3 hari sekali yang dibuat pada 2 Desember akan memiliki hari interval 2, 5, 8, dan seterusnya. Jadwal hanya berjalan pada jam yang dipilih. Jika jadwal dibuat setelah jam pemicu pada hari awal, pemicu pertama terjadi pada tanggal interval berikutnya.

Untuk tanggal bulanan yang tidak tersedia pada bulan tertentu (misalnya tanggal 31 pada Februari), pemicu dilewati pada bulan tersebut.

## Penyimpanan dan kompatibilitas

Konfigurasi jadwal disimpan pada kolom kondisi yang sudah ada (`metricKey`, `value`, dan `upperValue`). Tidak diperlukan perubahan schema atau migrasi database.

Kondisi pH, suhu, TDS, sisa pakan feeder, logika AND/OR, dan proses eksekusi Auto-Feeder tetap menggunakan alur yang sudah ada. Indikator `Hari` lama tetap didukung untuk kompatibilitas aturan yang sudah tersimpan.

## File konfigurasi

File `.env` sengaja tidak disertakan dalam arsip untuk menjaga kredensial database, Firebase, IoT, dan VAPID. Gunakan `.env` dari project lokal sebelumnya. File `.env.example` hanya berisi nama variabel tanpa nilai rahasia.
