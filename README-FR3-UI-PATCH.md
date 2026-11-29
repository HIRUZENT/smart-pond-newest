# SMART-POND FR-3 UI patch

This patch replaces the FR-3 activity form with the supplied UI layout and adds device selection and per-inventory-row evidence uploads.

## Files included

- `src/components/modules/activities-workspace.tsx`
- `src/app/(dashboard)/activities/page.tsx`
- `src/app/api/activities/route.ts`
- `src/app/api/activities/[id]/route.ts`
- `src/app/api/activities/[id]/attachments/route.ts`
- `src/app/api/activities/[id]/attachments/[attachmentId]/route.ts`
- `prisma/schema.prisma`
- `prisma/migrations/20261129010000_activity_form_ui_alignment/migration.sql`

## Install

Copy the included `src` and `prisma` folders into the project and merge/replace the files. Then run:

```bash
npx prisma migrate deploy
npx prisma generate
npx tsc --noEmit
npm run lint
npm run dev
```

For local development, `npx prisma migrate dev` can be used instead of `migrate deploy`.

## Behavior

- The form defaults to the **Selesai** state to match the reference screenshot. Select **Untuk Dilakukan** for an uncompleted task.
- Activity type is stored internally as `OTHER`, or `FOLLOW_UP` when opened from a reminder; the field is hidden because it is not in the supplied design.
- The operator/device dropdown contains active users and active devices linked to the selected pond.
- The inventory unit is read-only and follows the selected item.
- Stock OUT checks available stock and decrements it; stock IN increments it.
- Existing inventory ledger rows are immutable when editing an activity. New rows append new ledger entries.
- Evidence accepts JPG, PNG, WEBP, and PDF up to 5 MB and is linked to its inventory movement.
- When status is **Untuk Dilakukan**, inventory movement inputs are disabled so planned work does not change stock prematurely.

## Storage note

Files are stored in `storage/activity-attachments/` on the local machine. Add `storage/activity-attachments/` to the existing `.gitignore`. Use shared object storage for production deployments that run across multiple instances or on serverless infrastructure.
