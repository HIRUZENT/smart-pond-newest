# SMART-POND implementation bundle

This bundle is based on the uploaded `smart-pond-newest.zip`, retaining its Prisma schema,
existing migration history, Next.js 16 / Prisma 7 configuration, authentication and user-management code.

## Implemented in this bundle

- Role-aware dashboard navigation for ADMIN and PENGELOLA.
- FR-7: pond CRUD and device create/update APIs.
- FR-1: water-quality monitoring API and dashboard; IoT ingestion endpoint using an application token.
- FR-2: reminder rule list/create/update and notification inbox/read state.
- FR-3: operational activity create/read/update, status history, expenses and inventory movements.
- FR-4: operational summary derived from activity, expenses, inventory movement and feeder execution records.
- FR-6: inventory item create/read/update and transactional stock movement endpoint.
- Shared UI workspace and dashboard shell.

## Important behavior / limits

1. Existing MySQL migrations are retained. No database reset is required.
2. `PENGELOLA` combines the U-1 and U-2 responsibilities as instructed.
3. FR-4 reads operational data; it does not create duplicate activity or expense records.
4. Inventory changes are recorded in `InventoryMovement`. Stock-out checks available balance.
5. The IoT endpoint is an authenticated server endpoint; Firebase is not configured in this bundle.
6. The ingestion endpoint expects JSON:
   {
     "eventId": "unique-device-event-id",
     "deviceCode": "SENSOR-01",
     "pondCode": "pond-id-or-exact-pond-name",
     "measuredAt": "2026-11-27T06:00:00.000Z",
     "readings": { "ph": 7.4, "temperature": 29.1, "tds": 3.8 }
   }
   Header: `x-iot-token: <IOT_INGEST_TOKEN>`.
7. The current reminder API supports basic threshold/schedule/inventory rule configuration. A production scheduler,
   advanced condition-group evaluator, real feeder command transport, retry/outbox processing, and confirmed
   feeder-result ingestion still require the IoT protocol and scheduling deployment decisions.
8. The generic create forms are a functional first implementation, not a pixel-perfect recreation of every
   modal and multi-step detail screen in the provided design. Those screens should be refined in a visual QA pass.

## Apply / run

1. Back up the current project.
2. Merge these files into the project root, allowing replacement of the updated dashboard files.
3. Ensure `.env` contains the MySQL credentials and `IOT_INGEST_TOKEN`.
4. Run:
   - `npm install`
   - `npx prisma generate`
   - `npx prisma migrate status`
   - `npx tsc --noEmit`
   - `npm run dev`

Do not run `prisma migrate reset` on a database containing data.

## IoT test with PowerShell

Set `IOT_INGEST_TOKEN` in `.env`, restart Next.js, then call the endpoint using a known active
SENSOR `deviceCode` and the related pond ID or exact pond name:

```powershell
$headers = @{ "x-iot-token" = "YOUR_IOT_INGEST_TOKEN" }
$body = @{
  eventId = "sensor01-20261127-0001"
  deviceCode = "SENSOR-01"
  pondCode = "PASTE_POND_ID_OR_EXACT_NAME"
  measuredAt = "2026-11-27T06:00:00.000Z"
  readings = @{ ph = 7.4; temperature = 29.1; tds = 3.8 }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/iot/water-quality" -Headers $headers -ContentType "application/json" -Body $body
```

A threshold event is created for active FR-2 WATER_QUALITY rules using the rule's single
`parameter`, `minimumValue`, and `maximumValue` fields. The advanced `ReminderConditionGroup`
AND/OR evaluator is not yet scheduled or wired to the IoT event processor.
