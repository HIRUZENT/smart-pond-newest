import { createHash } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase, type Database } from "firebase-admin/database";

let cachedDatabase: Database | null = null;
let warnedAboutMissingTelemetryIndex = false;

function readPositiveEnv(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * IoT firmware sends a heartbeat every 60 seconds.
 * The additional 10 seconds are a small network/processing grace period.
 */
export const IOT_HEARTBEAT_INTERVAL_MS = readPositiveEnv(
  "IOT_HEARTBEAT_INTERVAL_MS",
  60_000
);
export const IOT_HEARTBEAT_TIMEOUT_MS = readPositiveEnv(
  "IOT_HEARTBEAT_TIMEOUT_MS",
  70_000
);
export const IOT_WATCHDOG_INTERVAL_MS = readPositiveEnv(
  "IOT_WATCHDOG_INTERVAL_MS",
  10_000
);

export function getFirebaseDatabase(): Database {
  if (cachedDatabase) return cachedDatabase;

  const databaseURL = process.env.FIREBASE_DATABASE_URL;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!databaseURL || !projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Konfigurasi Firebase belum lengkap. Isi FIREBASE_DATABASE_URL, FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY."
    );
  }

  const app =
    getApps().find((item) => item.name === "smart-pond-admin") ??
    initializeApp(
      {
        credential: cert({ projectId, clientEmail, privateKey }),
        databaseURL,
      },
      "smart-pond-admin"
    );

  cachedDatabase = getDatabase(app);
  return cachedDatabase;
}

export type DevicePresence = {
  status: boolean;
  lastSeenAt: number;
  receivedAt: number;
  source: "STATUS_API" | "TELEMETRY_API" | "WATCHDOG" | "ADMIN";
  offlineReason?: string;
};

export type RealtimeDevicePresence = {
  status: boolean;
  lastSeenAt: number;
  receivedAt: number;
  source: string | null;
  offlineReason: string | null;
};

export type TelemetryReadingMetadata = {
  measuredAt: number;
  unit: string;
};

export type FirebaseTelemetryEvent = {
  id: string;
  eventKey: string;
  readings: Record<string, number>;
  units: Record<string, string>;
  readingTimes: Record<string, number>;
  measuredAt: number;
  receivedAt: number;
};

const DEFAULT_TELEMETRY_UNITS: Record<string, string> = {
  PH: "pH",
  TEMPERATURE: "°C",
  TDS: "mg/L",
  HOPPER_REMAINING_KG: "kg",
  HOPPER_REMAINING_PERCENT: "%",
};

export async function readDevicePresence(
  deviceCode: string
): Promise<RealtimeDevicePresence> {
  const snapshot = await getFirebaseDatabase()
    .ref(`devices/${deviceCode}/presence`)
    .get();

  const raw = snapshot.val() as Record<string, unknown> | null;

  return {
    status: raw?.status === true,
    lastSeenAt: Number(raw?.lastSeenAt ?? 0) || 0,
    receivedAt: Number(raw?.receivedAt ?? 0) || 0,
    source: typeof raw?.source === "string" ? raw.source : null,
    offlineReason:
      typeof raw?.offlineReason === "string" ? raw.offlineReason : null,
  };
}

export function isDevicePresenceOnline(
  presence: RealtimeDevicePresence,
  now = Date.now()
): boolean {
  return (
    presence.status === true &&
    presence.lastSeenAt > 0 &&
    now - presence.lastSeenAt <= IOT_HEARTBEAT_TIMEOUT_MS
  );
}

/**
 * Read telemetry history directly from Firebase RTDB.
 * Events are ordered by their numeric measuredAt timestamp and capped to
 * avoid returning an unbounded history to the monitoring pages.
 */
export async function readDeviceTelemetryEvents(
  deviceCode: string,
  fromMs: number,
  toMs: number,
  limit = 20_000
): Promise<FirebaseTelemetryEvent[]> {
  const eventsRef = getFirebaseDatabase().ref(
    `devices/${deviceCode}/telemetry/events`
  );

  let raw: Record<string, Record<string, unknown>> | null = null;

  try {
    // Query a bounded tail, then filter by each parameter's own measuredAt.
    // A single RTDB event can contain pH/temperature/TDS sampled at slightly
    // different times; filtering by the batch timestamp would drop valid
    // readings at a requested period boundary.
    const snapshot = await eventsRef
      .orderByChild("measuredAt")
      .limitToLast(limit)
      .get();

    raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missingIndex =
      /Index not defined|indexOn/i.test(message) &&
      /measuredAt/i.test(message);

    if (!missingIndex) {
      throw error;
    }

    // Temporary compatibility path: the UI can still show ponds and telemetry
    // while the administrator deploys database.rules.json. This reads the
    // events node without server-side ordering, so the RTDB index is still
    // required for production-sized histories.
    if (!warnedAboutMissingTelemetryIndex) {
      console.warn(
        "[FIREBASE_RTDB_INDEX_FALLBACK] Index measuredAt belum diterapkan. Deploy database.rules.json; pembacaan sementara difilter di server."
      );
      warnedAboutMissingTelemetryIndex = true;
    }

    const fallbackSnapshot = await eventsRef.get();
    raw = fallbackSnapshot.val() as Record<string, Record<string, unknown>> | null;
  }

  if (!raw) return [];

  const parsed: FirebaseTelemetryEvent[] = [];

  for (const [id, event] of Object.entries(raw)) {
    if (!event || typeof event !== "object") continue;

    const rawReadings =
      event.readings && typeof event.readings === "object"
        ? (event.readings as Record<string, unknown>)
        : {};
    const rawUnits =
      event.units && typeof event.units === "object"
        ? (event.units as Record<string, unknown>)
        : {};
    const rawReadingTimes =
      event.readingTimes && typeof event.readingTimes === "object"
        ? (event.readingTimes as Record<string, unknown>)
        : {};

    const readings: Record<string, number> = {};
    const units: Record<string, string> = {};
    const readingTimes: Record<string, number> = {};

    for (const [key, value] of Object.entries(rawReadings)) {
      if (value === null || value === undefined || value === "") continue;
      const numericValue = Number(value);
      if (!Number.isFinite(numericValue)) continue;

      readings[key] = numericValue;
      units[key] =
        typeof rawUnits[key] === "string"
          ? String(rawUnits[key])
          : DEFAULT_TELEMETRY_UNITS[key] ?? "";
      readingTimes[key] =
        Number(rawReadingTimes[key] ?? event.measuredAt ?? event.receivedAt) || 0;
    }

    const measuredAt = Number(event.measuredAt ?? event.receivedAt) || 0;
    const receivedAt = Number(event.receivedAt ?? event.measuredAt) || 0;

    if (measuredAt <= 0 || Object.keys(readings).length === 0) continue;
    const hasReadingInRange = Object.keys(readings).some((parameter) => {
      const parameterAt = readingTimes[parameter] || measuredAt;
      return parameterAt >= fromMs && parameterAt <= toMs;
    });
    if (!hasReadingInRange) continue;

    parsed.push({
      id,
      eventKey: typeof event.eventKey === "string" ? event.eventKey : id,
      readings,
      units,
      readingTimes,
      measuredAt,
      receivedAt,
    });
  }

  return parsed
    .sort((a, b) => a.measuredAt - b.measuredAt)
    .slice(-Math.max(1, limit));
}

export async function markDeviceOfflineIfStale(
  deviceCode: string,
  now = Date.now(),
  timeoutMs = IOT_HEARTBEAT_TIMEOUT_MS
): Promise<{ marked: boolean; status: boolean; lastSeenAt: number }> {
  const ref = getFirebaseDatabase().ref(`devices/${deviceCode}/presence`);
  const result = await ref.transaction((current) => {
    if (!current) {
      // SQL may still mirror an online device while its RTDB presence node is
      // missing. The caller only reaches this transaction for a SQL-online
      // device, so create one offline transition that can be notified once.
      return {
        status: false,
        lastSeenAt: 0,
        receivedAt: now,
        source: "WATCHDOG",
        offlineReason: "HEARTBEAT_TIMEOUT",
      };
    }
    if (current.status !== true) return;

    const lastSeenAt = Number(current.lastSeenAt ?? 0) || 0;
    if (lastSeenAt > 0 && now - lastSeenAt <= timeoutMs) {
      // A newer heartbeat arrived before the transaction committed.
      return;
    }

    return {
      ...current,
      status: false,
      lastSeenAt,
      receivedAt: now,
      source: "WATCHDOG",
      offlineReason: "HEARTBEAT_TIMEOUT",
    };
  });

  const current = result.snapshot.val() as Record<string, unknown> | null;
  return {
    marked: result.committed,
    status: current?.status === true,
    lastSeenAt: Number(current?.lastSeenAt ?? 0) || 0,
  };
}

export async function writeDevicePresence(
  deviceCode: string,
  presence: DevicePresence
) {
  await getFirebaseDatabase()
    .ref(`devices/${deviceCode}/presence`)
    .set(presence);
}

export async function writeDeviceRegistration(input: {
  deviceCode: string;
  name: string;
  type: "SENSOR" | "FEEDER";
  registeredAt: number;
}) {
  await getFirebaseDatabase()
    .ref(`devices/${input.deviceCode}/registration`)
    .set({
      deviceCode: input.deviceCode,
      name: input.name,
      type: input.type,
      registeredAt: input.registeredAt,
    });

  await writeDevicePresence(input.deviceCode, {
    status: false,
    lastSeenAt: 0,
    receivedAt: input.registeredAt,
    source: "STATUS_API",
  });
}

export async function updateDeviceAssignment(
  deviceCode: string,
  pondId: string | null
) {
  await getFirebaseDatabase()
    .ref(`devices/${deviceCode}/assignment`)
    .update({
      pondId,
      updatedAt: Date.now(),
    });
}

export async function writeLatestDeviceTelemetry(
  deviceCode: string,
  readings: Record<string, number>,
  measuredAt: number,
  receivedAt: number
) {
  const latestRef = getFirebaseDatabase().ref(`devices/${deviceCode}/telemetry/latest`);
  const updates: Record<string, string | number> = {
    measuredAt,
    receivedAt,
  };

  for (const [parameter, value] of Object.entries(readings)) {
    updates[`readings/${parameter}`] = value;
    updates[`readingTimes/${parameter}`] = measuredAt;
    updates[`units/${parameter}`] = DEFAULT_TELEMETRY_UNITS[parameter] ?? "";
  }

  await latestRef.update(updates);
}

export async function recordDeviceHeartbeat(
  deviceCode: string,
  source: "STATUS_API" | "TELEMETRY_API",
  readings?: Record<string, number>,
  measuredAt?: number,
  eventKey?: string,
  readingMetadata?: Record<string, TelemetryReadingMetadata>
) {
  const now = Date.now();
  const database = getFirebaseDatabase();

  // Presence is the live source of truth. The timestamp is server receipt
  // time, not the sensor's measurement time, so delayed packets still prove
  // that the device is connected now.
  await database.ref(`devices/${deviceCode}/presence`).set({
    status: true,
    lastSeenAt: now,
    receivedAt: now,
    source,
  });

  if (readings && Object.keys(readings).length > 0) {
    const latestRef = database.ref(`devices/${deviceCode}/telemetry/latest`);
    const units: Record<string, string> = {};
    const readingTimes: Record<string, number> = {};

    for (const [parameter, value] of Object.entries(readings)) {
      if (!Number.isFinite(value)) continue;
      const metadata = readingMetadata?.[parameter];
      const parameterMeasuredAt = metadata?.measuredAt ?? measuredAt ?? now;
      const unit = metadata?.unit ?? DEFAULT_TELEMETRY_UNITS[parameter] ?? "";
      units[parameter] = unit;
      readingTimes[parameter] = parameterMeasuredAt;
    }

    // Keep the latest value per parameter monotonic. A late/retried packet
    // remains in history but cannot overwrite a newer value on the dashboard.
    await latestRef.transaction((current) => {
      const next = current && typeof current === "object"
        ? { ...(current as Record<string, unknown>) }
        : {};
      const currentReadings = next.readings && typeof next.readings === "object"
        ? { ...(next.readings as Record<string, unknown>) }
        : {};
      const currentUnits = next.units && typeof next.units === "object"
        ? { ...(next.units as Record<string, unknown>) }
        : {};
      const currentTimes = next.readingTimes && typeof next.readingTimes === "object"
        ? { ...(next.readingTimes as Record<string, unknown>) }
        : {};

      for (const [parameter, value] of Object.entries(readings)) {
        if (!Number.isFinite(value)) continue;
        const incomingAt = readingTimes[parameter] ?? measuredAt ?? now;
        const storedAt = Number(currentTimes[parameter] ?? 0) || 0;
        if (incomingAt >= storedAt) {
          currentReadings[parameter] = value;
          currentUnits[parameter] = units[parameter] ?? DEFAULT_TELEMETRY_UNITS[parameter] ?? "";
          currentTimes[parameter] = incomingAt;
        }
      }

      const allTimes = Object.values(currentTimes).map((value) => Number(value) || 0);
      next.readings = currentReadings;
      next.units = currentUnits;
      next.readingTimes = currentTimes;
      next.measuredAt = allTimes.length ? Math.max(...allTimes) : measuredAt ?? now;
      next.receivedAt = now;
      return next;
    });

    // Keep each received batch as an immutable history event. eventKey is
    // stable across device retries, so the same event overwrites its own key
    // instead of creating duplicate history rows.
    const stableEventKey = eventKey || `${deviceCode}:${measuredAt ?? now}:${now}`;
    const firebaseEventKey = createHash("sha256").update(stableEventKey).digest("hex");
    await database.ref(`devices/${deviceCode}/telemetry/events/${firebaseEventKey}`).set({
      eventKey: stableEventKey,
      readings,
      units,
      readingTimes,
      measuredAt: measuredAt ?? now,
      receivedAt: now,
    });
  }

  return now;
}

export type FeederCommand = {
  executionId: string;
  idempotencyKey: string;
  command: "FEED";
  throwCount: number;
  feedItemId: string | null;
  feedItemName: string | null;
  doseGramsPerThrow: number | null;
  issuedAt: number;
  status: "PENDING";
};

/** Idempotently place a command in the device's Firebase RTDB queue. */
export async function writeFeederCommand(
  deviceCode: string,
  command: FeederCommand,
): Promise<void> {
  const ref = getFirebaseDatabase().ref(`devices/${deviceCode}/commands/${command.executionId}`);
  const result = await ref.transaction((current) => {
    if (!current) return command;
    if (current.executionId === command.executionId && current.idempotencyKey === command.idempotencyKey) {
      return current;
    }
    return;
  });
  const stored = result.snapshot.val() as Record<string, unknown> | null;
  if (!stored || stored.executionId !== command.executionId || stored.idempotencyKey !== command.idempotencyKey) {
    throw new Error("Perintah feeder dengan executionId yang sama memiliki data berbeda.");
  }
}

/** Store the device callback result alongside the queued command for diagnostics. */
export async function writeFeederCommandResult(
  deviceCode: string,
  executionId: string,
  result: { status: string; result: Record<string, unknown>; completedAt: number },
): Promise<void> {
  await getFirebaseDatabase()
    .ref(`devices/${deviceCode}/commands/${executionId}`)
    .update({
      status: result.status,
      result: result.result,
      completedAt: result.completedAt,
      leaseUntil: null,
    });
}
