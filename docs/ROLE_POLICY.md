# Kebijakan Role SMART-POND

Aplikasi mempertahankan dua role sesuai keputusan project:

| Role | Cakupan akses |
|---|---|
| ADMIN | Seluruh fitur operasional, manajemen akun, manajemen kolam, dan manajemen perangkat. |
| PENGELOLA | Monitoring kualitas air, jadwal/pengingat, pencatatan aktivitas, monitoring operasional, dan persediaan. |

Dalam dokumen kebutuhan, U-1 (Pengelola Tambak) dan U-2 (Petugas Operasional) tetap menjadi dua persona/job yang berbeda. Karena aplikasi hanya memakai satu role PENGELOLA, keduanya menggunakan akses aplikasi yang sama. Pembagian tanggung jawab lapangan tetap dicatat melalui kolom penanggung jawab, petugas pelaksana, dan pencatat aktivitas.

Manajemen akun (FR-5) serta kolam/perangkat (FR-7) dibatasi untuk ADMIN. PENGELOLA tidak dapat membuka halaman maupun endpoint pengelolaan tersebut.
