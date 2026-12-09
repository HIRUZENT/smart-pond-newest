/*
 * SMART-POND - contoh integrasi telemetry HC-SR04 setiap 5 detik.
 *
 * Ini adalah potongan integrasi, bukan firmware lengkap. Gabungkan dengan
 * firmware feeder yang sudah memiliki koneksi Wi-Fi, token perangkat, dan
 * fungsi kalibrasi jarak menjadi persentase isi hopper.
 *
 * Wajib disesuaikan:
 * - SMARTPOND_API_BASE_URL: alamat server yang dapat dijangkau ESP32.
 * - DEVICE_CODE dan DEVICE_TOKEN: identitas/token perangkat terdaftar.
 * - readHopperRemainingPercent(): implementasi pembacaan HC-SR04 yang sudah
 *   dikalibrasi terhadap bentuk dan kapasitas hopper aktual.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <time.h>
#include <math.h>

const char* SMARTPOND_API_BASE_URL = "https://YOUR-SMARTPOND-DOMAIN";
const char* DEVICE_CODE = "FEEDER-KOLAM-01";
const char* DEVICE_TOKEN = "YOUR_DEVICE_API_TOKEN";

constexpr unsigned long HOPPER_TELEMETRY_INTERVAL_MS = 5000;
unsigned long lastHopperTelemetryAt = 0;

// Implementasikan fungsi ini memakai kalibrasi HC-SR04 pada firmware Anda.
// Hasil wajib 0.0 sampai 100.0; jangan mengirim angka tebakan jika sensor gagal.
float readHopperRemainingPercent();

String utcIsoTimestamp() {
  time_t now = time(nullptr);
  struct tm timeInfo;
  gmtime_r(&now, &timeInfo);
  char buffer[25];
  strftime(buffer, sizeof(buffer), "%Y-%m-%dT%H:%M:%SZ", &timeInfo);
  return String(buffer);
}

void sendHopperTelemetryEveryFiveSeconds() {
  if (WiFi.status() != WL_CONNECTED) return;

  const float percent = readHopperRemainingPercent();
  if (!isfinite(percent) || percent < 0.0f || percent > 100.0f) {
    // Sensor tidak valid: jangan mengirim nilai 0 palsu.
    return;
  }

  const String measuredAt = utcIsoTimestamp();
  const String eventId = String(DEVICE_CODE) + "-hopper-" + String((uint32_t)time(nullptr));
  const String url = String(SMARTPOND_API_BASE_URL) + "/api/iot/device-metrics";

  String payload = "{\"deviceCode\":\"" + String(DEVICE_CODE) +
    "\",\"readings\":[{\"metricKey\":\"HOPPER_REMAINING_PERCENT\",\"value\":" +
    String(percent, 1) + ",\"unit\":\"%\",\"measuredAt\":\"" + measuredAt +
    "\",\"externalEventId\":\"" + eventId + "\"}]}";

  HTTPClient http;
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  const int statusCode = http.POST(payload);
  http.end();

  // Tambahkan logging/retry non-blocking sesuai implementasi firmware.
  // Endpoint menerima retry event yang sama secara idempotent.
  if (statusCode < 200 || statusCode >= 300) {
    Serial.printf("Hopper telemetry gagal, HTTP %d\n", statusCode);
  }
}

void setupHopperTelemetryClock() {
  // Pastikan waktu sudah tersinkron NTP sebelum mengirim measuredAt.
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loopHopperTelemetry() {
  const unsigned long now = millis();
  if (now - lastHopperTelemetryAt >= HOPPER_TELEMETRY_INTERVAL_MS) {
    lastHopperTelemetryAt = now;
    sendHopperTelemetryEveryFiveSeconds();
  }
}

/*
 * Pemanggilan integrasi pada firmware utama:
 *
 * void setup() {
 *   ... inisialisasi Wi-Fi, HC-SR04, Serial ...
 *   setupHopperTelemetryClock();
 * }
 *
 * void loop() {
 *   ... proses feeder lain ...
 *   loopHopperTelemetry();
 * }
 */
