# SMART-POND — FR-7 Automatic Device Registration + Firebase RTDB

This patch changes FR-7 from manual device creation to automatic IoT registration and pond assignment.

## 1. Database responsibilities

### MySQL / Prisma
Stores relational application data:
- pond identity;
- device identity (`deviceCode`), display name and type;
- optional `pondId` until an operator assigns the device to a pond;
- administrative permission (`isActive`);
- live-status mirror (`isOnline`) and last API receipt (`lastSeenAt`);
- hashed device API token (`apiTokenHash`).

### Firebase Realtime Database
Stores the live IoT communication state:
- registration metadata;
- device presence and heartbeat timestamps;
- pond assignment mirror;
- latest sensor values.

RTDB path:

```text
devices/{deviceCode}/
  registration/
    deviceCode
    name
    type
    registeredAt
  presence/
    status
    lastSeenAt
    receivedAt
    source
  assignment/
    pondId
    updatedAt
  telemetry/latest/
    readings/PH
    readings/TEMPERATURE
    readings/TDS
    measuredAt
    receivedAt
  telemetry/events/{sha256-event-key}/
    eventKey
    readings
    measuredAt
    receivedAt
```

Firebase RTDB stores live presence, latest sensor values, and each received telemetry batch under `telemetry/events`. MySQL also stores normalized historical readings so FR-1 charts, reminder evaluation, and relational reports continue to work without requiring client-side joins against RTDB.

## 2. FR-7 user flow

1. Device calls `POST /api/iot/devices/register`.
2. Server authenticates the bootstrap registration secret.
3. Server creates an unassigned device in MySQL and registration/presence nodes in Firebase.
4. Server returns a per-device `deviceToken` once.
5. Device stores this token securely in firmware NVS/EEPROM.
6. The unassigned device appears in the FR-7 `Jenis Perangkat` dropdown.
7. Admin or Pengelola selects the registered device and presses `Hubungkan Perangkat`.
8. Server assigns `pondId` in MySQL and mirrors the assignment to Firebase.
9. FR-7 displays Online/Offline based on heartbeat; the page refreshes the device list every 10 seconds.

The old Topic, Endpoint, and Token ID fields are removed from the FR-7 UI.

## 3. Environment configuration

Install the Firebase Admin SDK:

```bash
npm install
```

The `package.json` in this patch adds `firebase-admin`. `npm install` will update `package-lock.json`.

Copy/merge these values into `.env` (do not commit `.env`):

```env
IOT_REGISTRATION_SECRET="GENERATE_A_LONG_RANDOM_SECRET"

FIREBASE_DATABASE_URL="https://YOUR_PROJECT-default-rtdb.asia-southeast1.firebasedatabase.app"
FIREBASE_PROJECT_ID="YOUR_FIREBASE_PROJECT_ID"
FIREBASE_CLIENT_EMAIL="firebase-adminsdk-xxxxx@YOUR_FIREBASE_PROJECT_ID.iam.gserviceaccount.com"
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\nYOUR_PRIVATE_KEY\\n-----END PRIVATE KEY-----\\n"

IOT_HEARTBEAT_TIMEOUT_MS="10000"
IOT_WATCHDOG_INTERVAL_MS="10000"
ENABLE_IOT_WATCHDOG="true"

CRON_SECRET="YOUR_EXISTING_LONG_CRON_SECRET"
```

Create a Firebase service account in Firebase Console / Google Cloud IAM and provide its Project ID, Client Email, and Private Key. Keep these server-only. Never use `NEXT_PUBLIC_` for service-account credentials.

Firebase Realtime Database rules can deny all direct client access because this application uses Firebase Admin SDK on the server:

```json
{
  "rules": {
    ".read": false,
    ".write": false
  }
}
```

Firebase Admin SDK accesses the database using service-account privileges and bypasses client security rules.

## 4. Device API contract

All production requests must use HTTPS.

### A. First registration

```http
POST /api/iot/devices/register
Authorization: Bearer {IOT_REGISTRATION_SECRET}
Content-Type: application/json
```

```json
{
  "deviceCode": "SENSOR-PH-001",
  "name": "Sensor Kualitas Air 001",
  "type": "SENSOR",
  "metadata": {
    "firmware": "1.0.0",
    "board": "ESP32"
  }
}
```

`type` must be `SENSOR` or `FEEDER`. `deviceCode` must contain 3–64 letters, numbers, underscores, or hyphens.

The response includes `credentials.deviceToken`. Save this token securely on the device. It is not returned by later list/detail APIs.

A repeated registration with the same `deviceCode` returns HTTP 409. If the device token is lost, use the rotate-token endpoint below with the bootstrap secret.

### B. Token recovery / initial provisioning for an existing legacy device

```http
POST /api/iot/devices/rotate-token
Authorization: Bearer {IOT_REGISTRATION_SECRET}
Content-Type: application/json
```

```json
{
  "deviceCode": "SENSOR-PH-001"
}
```

The response returns a new `deviceToken`. Replace the old token in device storage.

### C. Heartbeat / status

The device must send `status=true` every **5 seconds**, not only once when it boots. This lets the server distinguish a live device from one that stopped unexpectedly.

```http
POST /api/iot/devices/status
Authorization: Bearer {DEVICE_TOKEN}
Content-Type: application/json
```

```json
{
  "deviceCode": "SENSOR-PH-001",
  "status": true
}
```

When the device performs a controlled shutdown, send:

```json
{
  "deviceCode": "SENSOR-PH-001",
  "status": false
}
```

A successful request updates Firebase RTDB and mirrors `isOnline` / `lastSeenAt` in MySQL.

### D. Sensor telemetry

The existing telemetry endpoint now requires the same per-device bearer token:

```http
POST /api/iot/telemetry
Authorization: Bearer {DEVICE_TOKEN}
Content-Type: application/json
```

```json
{
  "deviceCode": "SENSOR-PH-001",
  "readings": [
    { "parameter": "PH", "value": 7.2, "unit": "pH", "measuredAt": "2026-12-01T08:00:00+07:00", "externalEventId": "SENSOR-PH-001-000001" },
    { "parameter": "TEMPERATURE", "value": 29.5, "unit": "°C", "measuredAt": "2026-12-01T08:00:00+07:00", "externalEventId": "SENSOR-PH-001-000002" },
    { "parameter": "TDS", "value": 7, "unit": "mg/L", "measuredAt": "2026-12-01T08:00:00+07:00", "externalEventId": "SENSOR-PH-001-000003" }
  ]
}
```

The historical records are saved in MySQL for FR-1, reminder evaluation and reporting. The latest sensor values and presence are mirrored to Firebase RTDB.

## 5. Heartbeat watchdog

- Device sends heartbeat every 5 seconds.
- Watchdog checks online devices every 10 seconds.
- If RTDB has no fresh `status=true` heartbeat for more than 10 seconds, it writes `status=false` to RTDB and `isOnline=false` to MySQL.
- A received explicit `status=false` immediately marks the device offline.
- `isActive` is a separate administrative permission flag; it is not the online status.

For a persistent Node.js deployment, `instrumentation.ts` starts the watchdog when `ENABLE_IOT_WATCHDOG=true`.

The endpoint for an external scheduler is:

```http
GET /api/cron/iot-device-watchdog
Authorization: Bearer {CRON_SECRET}
```

Call it every 10 seconds if the host does not run the persistent Node process. Serverless platforms do not guarantee a `setInterval` worker between requests; for those platforms, use a persistent worker or an external scheduler that truly supports a 10-second cadence. A once-per-minute cron does **not** satisfy the 10-second requirement.

## 6. Database migration and installation

**Important:** the previous project had a failed migration named `20261201010000_unique_activity_per_reminder` (Prisma P3018/P3009). Recover that failed migration first. Do not mark it rolled back blindly if it left partial schema changes.

After confirming the existing migration history is healthy:

```bash
npm install
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate
npm run build
```

This patch adds migration `20261201030000_fr7_iot_registration_presence`:
- makes `devices.pondId` nullable so a device can register before assignment;
- adds `devices.isOnline`;
- adds unique `devices.apiTokenHash`;
- adds the index for online status / last seen;
- retains existing device rows and re-creates the pond foreign key with `ON DELETE SET NULL`.

Do not run `prisma migrate reset`.

## 7. Verification checklist

- [ ] Firebase Admin credentials connect successfully.
- [ ] A new device can register using the bootstrap secret.
- [ ] A row appears in MySQL `devices` with `pondId=NULL`, `isOnline=false`, and an `apiTokenHash`.
- [ ] Firebase has `devices/{deviceCode}/registration` and `/presence`.
- [ ] The registered device appears in the FR-7 dropdown.
- [ ] Selecting it assigns `pondId` in MySQL and Firebase.
- [ ] Device heartbeat `true` changes RTDB `presence.status=true` and MySQL `isOnline=true`.
- [ ] Explicit status `false` immediately changes both stores to offline.
- [ ] If heartbeats stop for more than 10 seconds, watchdog changes both stores to offline.
- [ ] Sensor telemetry without a valid per-device bearer token returns HTTP 401.
- [ ] FR-1 historical readings and reminders continue to work after device assignment.

## 8. Important operational note

A device must first register and then be assigned to a pond in FR-7 before its sensor telemetry is accepted. An unassigned device may send heartbeats and appear in the registration dropdown, but sensor readings are rejected until it is assigned to an active pond.
