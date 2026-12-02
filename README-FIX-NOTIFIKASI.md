# SMART-POND — Patch perbaikan notifikasi IoT

Patch ini berisi empat file source yang perlu menggantikan file dengan path yang sama di project SMART-POND.

## File yang diperbarui

1. `src/app/api/iot/telemetry/route.ts`
2. `src/app/api/iot/water-quality/route.ts`
3. `src/lib/reminder-condition-evaluator.ts`
4. `src/lib/web-push.ts`

## Perbaikan

- Kegagalan sinkronisasi Firebase tidak lagi menghentikan proses Web Push setelah data, event, dan penerima reminder disimpan ke MySQL.
- Response endpoint IoT sekarang mengembalikan status `firebase.synced` agar kegagalan Firebase tetap terlihat tanpa menggagalkan dispatch reminder.
- Evaluator mencatat diagnostik ketika tidak ada aturan aktif, aturan tidak memiliki kondisi, kondisi tidak cocok, atau event berhasil dibuat dan penerima ditentukan.
- Log Web Push menampilkan pesan error VAPID/push yang lebih informatif tanpa mencatat endpoint subscription maupun private key.

## Cara menerapkan

1. Backup empat file lama.
2. Ekstrak ZIP ini ke root project Next.js, lalu izinkan file dengan path yang sama ditimpa.
3. Pastikan `.env` project tetap berisi `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT` yang berasal dari pasangan VAPID yang sama.
4. Restart server development: hentikan `npm run dev`, kemudian jalankan lagi.
5. Pastikan aturan pengingat pH benar-benar ada dan aktif di `/reminders`, dengan indikator `pH Air`, operator `>`, nilai `10`, kolam yang benar, dan Fadil sebagai pelaksana.
6. Kirim pembacaan sensor baru dengan `externalEventId` yang benar-benar unik. ID yang pernah diterima akan diabaikan sebagai duplikat dan tidak dievaluasi ulang.

## Membaca hasil pengujian

Response `POST /api/iot/telemetry` memiliki bagian:

```json
{
  "notifications": {
    "jobs": 1,
    "sent": 1,
    "failed": 0
  },
  "firebase": {
    "synced": true,
    "warning": null
  }
}
```

Interpretasi:

- `jobs = 0`: tidak ada aturan yang cocok/aktif atau kondisi belum terpenuhi. Periksa log `REMINDER_EVALUATION_NO_ACTIVE_RULE`, `REMINDER_RULE_HAS_NO_CONDITIONS`, dan `REMINDER_RULE_NOT_MATCHED`.
- `jobs > 0`, `sent = 0`, `failed > 0`: evaluator menghasilkan penerima, tetapi Web Push gagal. Periksa `WEB_PUSH_CONFIG_ERROR` atau `WEB_PUSH_SEND_ERROR` dan pastikan browser penerima sudah memberi izin notifikasi.
- `firebase.synced = false`: Firebase gagal disinkronkan, tetapi proses reminder dan Web Push tetap diteruskan.

Catatan: database SQL yang sebelumnya diperiksa tidak memiliki aturan pH yang sedang diuji dan tabel `reminder_conditions` kosong. Buat/simpan kembali aturan pH setelah menerapkan patch, lalu pastikan kondisi tersebut muncul di database sebelum menguji sensor.

Patch ini belum dapat dijalankan melalui `npm run build` karena ZIP sumber yang diberikan tidak menyertakan `package.json`, `tsconfig.json`, atau file `.env`. Tidak ada perubahan skema database atau migration yang diperlukan oleh patch ini.
