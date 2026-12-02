export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Background loops only run on a persistent Node.js process (VPS/container).
  // Serverless platforms must invoke the cron endpoints externally instead.
  if (process.env.ENABLE_REMINDER_SCHEDULER === "true") {
    const { startReminderScheduler } = await import("./src/lib/reminder-scheduler");
    startReminderScheduler();
  }

  if (process.env.ENABLE_IOT_WATCHDOG !== "true") return;

  if (
    !process.env.FIREBASE_DATABASE_URL ||
    !process.env.FIREBASE_PROJECT_ID ||
    !process.env.FIREBASE_CLIENT_EMAIL ||
    !process.env.FIREBASE_PRIVATE_KEY
  ) {
    console.warn("SMART-POND watchdog tidak dijalankan: konfigurasi Firebase Admin belum lengkap.");
    return;
  }

  const { startDeviceWatchdog } = await import("./src/lib/iot/device-watchdog");
  startDeviceWatchdog();
}
