# Implementasi Flowchart Skenario SMART-POND

Dokumen ini menjelaskan bagaimana dua flowchart yang dilampirkan dipetakan ke fitur aplikasi.

## Skenario 1 — Ganti Air

1. ADMIN sudah menambahkan kolam dan menghubungkan perangkat sensor.
2. PENGELOLA membuat aturan pengingat dengan nama tindakan, misalnya `Ganti air`, memilih kolam, lalu menambahkan kondisi `pH < 7` (atau ambang yang telah disepakati untuk kolam tersebut).
3. Aturan menggunakan tindakan `MANUAL` dan menetapkan petugas jika sudah diketahui.
4. Saat pembacaan sensor memenuhi kondisi, website membuat event pengingat dengan snapshot nama aturan, kolam, nilai pembacaan, ambang, dan waktu kejadian.
5. Pengguna membuka detail pengingat lalu memilih pencatatan aktivitas. Form akan membawa kolam, judul tindakan, instruksi, petugas, dan konteks pengingat.
6. Pengguna mengubah status menjadi `Selesai`, mengisi waktu pelaksanaan, tindakan, serta hasil. Jika tidak ada pengeluaran barang/biaya, bagian tersebut boleh dibiarkan kosong.
7. Website menyimpan aktivitas dan memperbarui monitoring operasional. Membaca notifikasi saja tidak mengubah status aktivitas.

## Skenario 2 — Isi Ulang Pakan pada Hopper

Flowchart menunjukkan pakan pada kolam/hopper perlu diisi ulang, lalu pengguna mencatat pengeluaran pakan dari persediaan pusat. Ini berbeda dari pemicu `INVENTORY_LOW` yang memantau saldo persediaan pusat.

1. ADMIN sudah menghubungkan perangkat feeder ke kolam. Tidak ada pengaturan takaran gram atau jumlah lemparan pada aplikasi.
2. Firmware membaca sensor HC-SR04 pada hopper dan mengirim persentase sisa pakan setiap 5 detik ke `/api/iot/device-metrics` sebagai `HOPPER_REMAINING_PERCENT` dengan satuan `%`.
3. PENGELOLA membuat aturan pengingat, misalnya `Isi ulang pakan Kolam 2`, dengan kondisi persentase hopper berada pada atau di bawah batas yang sudah dikalibrasi.
4. Untuk tindakan manual, pilih `MANUAL` dan tambahkan template mutasi persediaan: barang `Pakan`, arah `OUT`, jumlah misalnya `250`, satuan harus sama dengan master barang (contoh `g`).
5. Ketika persentase hopper memenuhi kondisi, website membuat pengingat. Pengguna membuka pengingat lalu memilih pencatatan aktivitas.
6. Form aktivitas membawa judul tindakan, kolam, instruksi, dan template mutasi `OUT 250 g`. Pengguna memeriksa jumlah aktual, melengkapi keterangan, lalu menyimpan aktivitas sebagai `Selesai`.
7. Website mengurangi stok persediaan pusat sebesar jumlah yang dicatat. Misalnya saldo 1.000 g menjadi 750 g. Mutasi tersebut terhubung ke aktivitas dan dapat ditelusuri melalui FR-4/FR-6.

**Penting:** endpoint website untuk persentase hopper sudah tersedia dalam revisi ini, tetapi dokumentasi firmware v2.3.0 yang diberikan belum menyebut pengiriman metric tersebut. Skenario ini belum dapat memicu pengingat otomatis dari HC-SR04 sampai firmware menambahkan request metric tersebut.

## Pemicu stok minimum persediaan pusat — FR-2/FR-6

Pemicu `INVENTORY_LOW` tetap dipakai untuk kasus saldo barang pada persediaan pusat mencapai atau berada di bawah batas minimum. Ini bukan sensor level hopper. Pengingat ini biasanya ditindaklanjuti dengan pengadaan/penambahan barang, sehingga mutasi yang dicatat dapat berupa `IN`.

## Skenario Auto-Feeder

Jika aturan menggunakan `AUTOMATIC` atau `BOTH`, website memeriksa persentase sisa pakan terbaru. Jika nilainya lebih dari 10% dan data berumur maksimal 15 detik, website mengirim perintah `THROW`. Perangkat menjalankan satu siklus motor lalu mengirim callback status. Jika nilai 10% atau kurang, data tidak ada, atau data kedaluwarsa, perintah tidak dikirim. Tidak ada pengurangan stok otomatis.
