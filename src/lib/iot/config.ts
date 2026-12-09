function readPositiveEnv(
  name: string,
  fallback: number
): number {
  const value = Number(process.env[name] ?? fallback);

  return Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

export const FEEDER_TELEMETRY_MAX_AGE_MS =
  readPositiveEnv(
    "FEEDER_TELEMETRY_MAX_AGE_MS",
    60_000
  );