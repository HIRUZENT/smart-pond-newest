# SMART-POND Reminder Scheduler Audit & Fix

## Perubahan utama

1. `src/app/api/reminders/[id]/route.ts`
   - Memperbaiki jalur PUT untuk aturan lama `MAINTENANCE_SCHEDULE` yang diedit melalui form IF-3 baru.
   - Jika payload secara eksplisit membawa `triggerType: DEVICE_METRIC`, API sekarang melewatkan cabang legacy yang sebelumnya mengabaikan `conditionGroups`.
   - Aturan dikonversi ke `DEVICE_METRIC`, kondisi grup baru disimpan, dan field jadwal legacy (`scheduledAt`, `nextRunAt`, `repeatIntervalMinutes`, `maintenanceTask`) dibersihkan.
   - Evaluasi kondisi terbaru tetap dijalankan setelah update.

2. File backend lain yang disertakan dalam ZIP disinkronkan dengan file dari arsip backend terbaru yang dikirim pengguna:
   - `instrumentation.ts`
   - `src/lib/reminder-condition-evaluator.ts`
   - `src/lib/reminder-notifications.ts`
   - `src/lib/reminder-scheduler.ts`
   - `src/app/api/reminders/route.ts`
   - `src/app/api/cron/reminders/route.ts`
   - `prisma/schema.prisma`
   - `src/lib/web-push.ts`
   - `src/app/(dashboard)/reminders/page.tsx`

## Diagnosis yang mendasari perubahan

Sebelumnya, handler PUT langsung masuk ke cabang legacy untuk setiap aturan dengan `triggerType !== DEVICE_METRIC`. Cabang itu memperbarui field lama, lalu return lebih awal. Karena itu payload form baru yang berisi `conditionGroups` tidak pernah disimpan untuk aturan lama `MAINTENANCE_SCHEDULE`.

Scheduler modern mengevaluasi aturan jam/hari hanya jika `triggerType = DEVICE_METRIC` dan terdapat kondisi `TIME_OF_DAY` atau `DAY_OF_WEEK`. Perbaikan menyelaraskan proses edit dengan model scheduler modern.

## Konfigurasi lokal

Pastikan `.env` lokal memiliki:
- `ENABLE_REMINDER_SCHEDULER=true`
- `REMINDER_SCHEDULER_INTERVAL_MS=60000`
- `CRON_SECRET` terisi

Restart `npm run dev` setelah perubahan `.env`.

## Uji manual

1. Buka aturan jadwal lama yang ingin diuji.
2. Tambahkan indikator `Waktu`, operator `=`, lalu pilih waktu 2–3 menit ke depan.
3. Pastikan mode pelaksanaan `MANUAL`, penanggung jawab adalah akun aktif, dan aturan aktif.
4. Simpan. Jika update sukses, aturan legacy yang diedit melalui form baru akan menjadi `DEVICE_METRIC` dan menyimpan condition group.
5. Tunggu waktu trigger atau panggil `POST /api/cron/reminders` dengan header `Authorization: Bearer <CRON_SECRET>`.
6. Periksa response `summary.clockRulesTriggered`, terminal untuk `REMINDER_EVENT_EVALUATED`, halaman `/notifications`, dan browser push.

## Catatan validasi

Perubahan diperiksa secara statis terhadap struktur kode dan model Prisma yang disertakan. Production build, migrasi, serta uji runtime terhadap MySQL/Firebase/Browser Push belum dijalankan di lingkungan ini. Jangan menganggap integrasi live sudah lulus sebelum uji manual pada mesin proyek.

Tidak ada perubahan skema database yang diperlukan untuk perbaikan handler PUT ini.
