# Pemasangan Patch IoT & Monitoring

1. Backup folder project dan database MySQL.
2. Ekstrak `SMARTPOND_IOT_MONITORING_PATCH.zip` ke folder root `smart-pond-newest` dan pilih Merge/Replace.
3. Jangan menimpa `.env` lokal.
4. Jalankan:

```powershell
npm run db:generate
npm run db:deploy
npm run dev
```

Migrasi menambahkan `ponds.deletedAt`; tidak menghapus data lama. Jangan gunakan `prisma migrate reset`.

## Firmware ESP32

Website melakukan refresh monitoring setiap 5 detik. Agar data baru benar-benar tersedia setiap 5 detik, firmware sensor harus mengirim `POST /api/iot/telemetry` dan firmware feeder harus mengirim `POST /api/iot/device-metrics` setiap 5 detik. Lihat `IOT_INTEGRATION_CONTRACT.md` dan `ESP32_HOPPER_TELEMETRY_5S_EXAMPLE.ino`.

Source firmware lengkap tidak terdapat di paket website ini; contoh `.ino` merupakan potongan integrasi yang perlu digabungkan ke firmware dan disesuaikan dengan kalibrasi hopper fisik.
