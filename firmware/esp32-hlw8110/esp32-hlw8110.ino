/*
  Smart Energy Monitoring & Management System
  ESP32 + HLW8110 + Relay + HTTP REST + MQTT

  ACTUAL WIRING
  -------------
  HLW8110 TX  -> ESP32 GPIO16 (UART2 RX)
  HLW8110 RX  -> ESP32 GPIO17 (UART2 TX)
  HLW8110 VCC -> 5V (use the supply required by your exact HLW8110 module)
  HLW8110 GND -> GND

  Relay IN    -> ESP32 GPIO4
  Relay VCC   -> 5V (use the supply required by your relay module)
  Relay GND   -> GND

  UART: 9600 baud, 8 data bits, even parity, 1 stop bit (8E1)

  IMPORTANT PROTOCOL NOTES
  ------------------------
  - HLW8110 is read using the register/serial framing implemented below.
  - This code does NOT claim that the HLW8110 serial framing is Modbus RTU.
  - HTTP REST is retained for the existing dashboard/API integration.
  - MQTT is added for telemetry publishing and remote relay commands.
  - MQTT uses TLS with broker certificate verification. Configure the broker CA
    and unique authenticated device credentials in the ignored secrets.h file.

  REQUIRED ARDUINO LIBRARIES
  --------------------------
  1) PubSubClient by Nick O'Leary (MQTT)
  2) ArduinoJson 6.x
  WiFi, WebServer and Preferences are provided by the ESP32 Arduino core.

  SECURITY
  --------
  Replace all placeholder credentials in the CONFIGURATION section.
  Do not commit real Wi-Fi, web, or MQTT passwords to a public repository.
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WebServer.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <time.h>
#include <esp_system.h>

// Local, git-ignored configuration. Copy secrets.example.h to secrets.h.
#include "secrets.h"

// ============================================================================
// 1. CONFIGURATION
//    Credentials and relay polarity come from secrets.h (never committed).
// ============================================================================

// Device identity, Wi-Fi, SoftAP, web password and MQTT credentials are
// defined in secrets.h. Non-sensitive identifiers remain in this file.
// MQTT uses verified TLS. Keep its CA certificate and credentials in secrets.h.

// MQTT topics. Keep them private to this device/project and configure broker ACLs.
// Topic prefix standardised to the configured device ID.
// Must stay in sync with DEVICE_ID in secrets.h and the dashboard topic prefix.
#define MQTT_TOPIC_PREFIX "uge/smart-energy/esp32-hlw8110-185e64"
static const char *MQTT_TOPIC_TELEMETRY = MQTT_TOPIC_PREFIX "/telemetry";
static const char *MQTT_TOPIC_COMMAND   = MQTT_TOPIC_PREFIX "/command";
static const char *MQTT_TOPIC_STATUS    = MQTT_TOPIC_PREFIX "/status";
static const char *MQTT_TOPIC_RELAY     = MQTT_TOPIC_PREFIX "/relay/state";
static const char *MQTT_TOPIC_ACK       = MQTT_TOPIC_PREFIX "/command/ack";
static const char *MQTT_TOPIC_EVENTS    = MQTT_TOPIC_PREFIX "/events";

// Electrical and measurement configuration.
static const uint8_t RELAY_PIN = 4;
// RELAY_ACTIVE_LOW and RELAY_POLARITY_VERIFIED come from secrets.h.
// The inactive (OFF) level is always derived from RELAY_ACTIVE_LOW.
static const float COST_PER_KWH = 1.5f;     // Firmware tariff in EGP/kWh.
static const float LINE_PRESENT_V = 40.0f;

// HLW8110 UART configuration.
static const int HLW_RX_PIN = 16;
static const int HLW_TX_PIN = 17;
static const uint32_t HLW_BAUD_RATE = 9600;

// Meter calibration coefficients from the existing project firmware.
// These values must be calibrated against a trusted reference meter.
static float K1 = 5.0f;
static float K2 = 1.0f;

// Timing.
static const uint32_t METER_READ_INTERVAL_MS = 1000;
static const uint32_t MQTT_PUBLISH_INTERVAL_MS = 1000;
static const uint32_t MQTT_RECONNECT_INITIAL_MS = 5000;
static const uint32_t MQTT_RECONNECT_MAX_MS = 120000;
static const uint32_t WIFI_RETRY_INTERVAL_MS = 30000;
static const uint32_t MQTT_STATUS_INTERVAL_MS = 15000;
static const uint32_t DAILY_COUNTER_INTERVAL_MS = 86400000UL;

// Optional CORS support for a directly hosted frontend.
// For server-side proxy integration, leave this empty.
// If using a browser directly, set this to the exact frontend origin, e.g.
// "http://localhost:5173". Do not use "*" with credentialed cookies.
static const char *CORS_ALLOWED_ORIGIN = "";

// ============================================================================
// 2. HLW8110 REGISTERS AND DATA STRUCTURES
// ============================================================================

static const uint8_t REG_EMUCON   = 0x01;
static const uint8_t REG_HFCONST  = 0x02;
static const uint8_t REG_EMUCON2  = 0x13;
static const uint8_t REG_UFREQ    = 0x23;
static const uint8_t REG_RMSIA    = 0x24;
static const uint8_t REG_RMSU     = 0x26;
static const uint8_t REG_POWER_A  = 0x2C;
static const uint8_t REG_POWER_S  = 0x2E;
static const uint8_t REG_RMSIAC   = 0x70;
static const uint8_t REG_RMSUC    = 0x72;
static const uint8_t REG_POWERPAC = 0x73;
static const uint8_t REG_ENERGYAC = 0x76;

static const uint8_t LEN_2 = 2;
static const uint8_t LEN_3 = 3;
static const uint8_t LEN_4 = 4;

struct Coeff {
  uint16_t rmsIAC;
  uint16_t rmsUC;
  uint16_t powerPAC;
  uint16_t energyAC;
  uint16_t hfConst;
};

struct MeterReading {
  bool linked;
  bool mainsOn;
  float voltage;
  float current;
  float power;
  float frequency;
  float powerFactor;
  float apparentPower;
  uint32_t updatedMs;
};

struct EnergyData {
  float totalKWh;
  float todayKWh;
  float cost;
  uint32_t lastDailyResetMs;
};

struct AnomalyResult {
  bool isAnomaly;
  char type[16];
  float severity;
  char message[100];
};

// ============================================================================
// 3. GLOBAL OBJECTS AND STATE
// ============================================================================

HardwareSerial &HlwSerial = Serial2;
WebServer server(80);
WiFiClientSecure mqttNetworkClient;
PubSubClient mqttClient(mqttNetworkClient);

Coeff gCoeff = {0, 0, 0, 0, 0};
MeterReading gReading = {false, false, 0, 0, 0, 0, 0, 0, 0};
EnergyData gEnergy = {0, 0, 0, 0};

bool relayState = false;
uint32_t lastEnergyUpdateMs = 0;
uint32_t lastMeterReadMs = 0;
uint32_t lastHlwInitAttemptMs = 0;
uint32_t lastMqttPublishMs = 0;
uint32_t lastMqttAttemptMs = 0;
uint32_t mqttReconnectDelayMs = MQTT_RECONNECT_INITIAL_MS;
uint32_t lastMqttStatusMs = 0;
uint32_t lastWifiAttemptMs = 0;

bool mqttEverConnected = false;
bool ntpSyncStarted = false;
String authToken;
String csrfToken;
uint8_t loginFailureCount = 0;
uint32_t loginLockUntilMs = 0;
String lastRelayCommandSource = "startup";

// Statistical anomaly detection history.
static const uint16_t ML_HISTORY_SIZE = 100;
float voltageHistory[ML_HISTORY_SIZE] = {0};
float currentHistory[ML_HISTORY_SIZE] = {0};
float powerHistory[ML_HISTORY_SIZE] = {0};
uint16_t mlIndex = 0;
uint16_t mlCount = 0;
bool mlReady = false;

bool hasLastAnomaly = false;
AnomalyResult lastAnomaly = {false, "", 0.0f, ""};
uint32_t lastAnomalyMs = 0;
bool anomalyDetectedThisCycle = false;

// ============================================================================
// 4. SMALL HELPERS
// ============================================================================

bool isPlaceholder(const char *value) {
  if (value == nullptr || value[0] == '\0') return true;
  return strncmp(value, "YOUR_", 5) == 0 || strncmp(value, "CHANGE_", 7) == 0;
}

bool wifiCredentialsConfigured() {
  return !isPlaceholder(WIFI_SSID) && !isPlaceholder(WIFI_PASSWORD);
}

bool mqttConfigured() {
  return MQTT_ENABLED &&
         !isPlaceholder(MQTT_BROKER_HOST) && MQTT_BROKER_PORT != 0 &&
         !isPlaceholder(MQTT_USERNAME) && !isPlaceholder(MQTT_PASSWORD) &&
         !isPlaceholder(MQTT_ROOT_CA);
}

bool webPasswordConfigured() {
  return !isPlaceholder(WEB_PASSWORD) && strlen(WEB_PASSWORD) >= 8;
}

bool apPasswordConfigured() {
  return !isPlaceholder(AP_PASSWORD) && strlen(AP_PASSWORD) >= 8;
}

bool relayRemoteControlEnabled() {
  // Remote ON is only allowed after physical polarity verification.
  return RELAY_POLARITY_VERIFIED;
}

uint8_t relayOutputFor(bool state) {
  if (state) return RELAY_ACTIVE_LOW ? LOW : HIGH;
  return RELAY_ACTIVE_LOW ? HIGH : LOW;
}

bool stationConnected() {
  return WiFi.status() == WL_CONNECTED;
}

String currentWifiIP() {
  if (stationConnected()) return WiFi.localIP().toString();
  return WiFi.softAPIP().toString();
}

String mqttStateText() {
  if (!MQTT_ENABLED) return "disabled";
  if (!mqttConfigured()) return "not_configured";
  if (!stationConnected()) return "waiting_for_wifi";
  return mqttClient.connected() ? "connected" : "disconnected";
}

String randomHexToken() {
  char tokenBuffer[24];
  uint32_t a = esp_random();
  uint32_t b = esp_random();
  snprintf(tokenBuffer, sizeof(tokenBuffer), "%08lX%08lX",
           (unsigned long)a, (unsigned long)b);
  return String(tokenBuffer);
}

void createAuthToken() {
  authToken = randomHexToken();
  csrfToken = randomHexToken();
}

void addCorsHeaders() {
  if (CORS_ALLOWED_ORIGIN[0] == '\0') return;

  String origin = server.header("Origin");
  if (origin == CORS_ALLOWED_ORIGIN) {
    server.sendHeader("Access-Control-Allow-Origin", CORS_ALLOWED_ORIGIN);
    server.sendHeader("Access-Control-Allow-Credentials", "true");
    server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    server.sendHeader("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token");
    server.sendHeader("Vary", "Origin");
  }
}

void sendJson(int statusCode, const JsonDocument &doc) {
  String body;
  serializeJson(doc, body);
  addCorsHeaders();
  server.sendHeader("Cache-Control", "no-store");
  server.send(statusCode, "application/json", body);
}

void sendJsonError(int statusCode, const char *error, const char *detail) {
  StaticJsonDocument<256> doc;
  doc["success"] = false;
  doc["error"] = error;
  doc["detail"] = detail;
  sendJson(statusCode, doc);
}

bool checkAuth() {
  if (authToken.length() == 0 || !server.hasHeader("Cookie")) return false;

  String cookie = server.header("Cookie");
  String expected = "auth=" + authToken;
  int position = cookie.indexOf(expected);
  if (position < 0) return false;

  int endPosition = position + expected.length();
  return endPosition >= (int)cookie.length() || cookie.charAt(endPosition) == ';';
}

bool checkCsrf() {
  if (csrfToken.length() == 0 || !server.hasHeader("X-CSRF-Token")) return false;
  return server.header("X-CSRF-Token") == csrfToken;
}

void handlePreflight() {
  addCorsHeaders();
  server.sendHeader("Access-Control-Max-Age", "600");
  server.send(204, "text/plain", "");
}

void handleMethodNotAllowed(const char *hint) {
  addCorsHeaders();
  sendJsonError(405, "method_not_allowed", hint);
}

// ============================================================================
// 5. HLW8110 LOW-LEVEL COMMUNICATION
// ============================================================================

void hlwFlush() {
  while (HlwSerial.available()) {
    HlwSerial.read();
  }
}

uint8_t checksumOf(const uint8_t *data, uint8_t length) {
  uint16_t sum = 0;
  for (uint8_t i = 0; i < length; i++) sum += data[i];
  return (uint8_t)(~sum);
}

bool hlwWriteRaw(const uint8_t *frame, uint8_t length) {
  size_t written = HlwSerial.write(frame, length);
  HlwSerial.flush();
  return written == length;
}

bool hlwEnableWrite() {
  const uint8_t command[] = {0xA5, 0xEA, 0xE5, 0x8B};
  return hlwWriteRaw(command, sizeof(command));
}

bool hlwDisableWrite() {
  const uint8_t command[] = {0xA5, 0xEA, 0xDC, 0x94};
  return hlwWriteRaw(command, sizeof(command));
}

bool hlwResetChip() {
  const uint8_t command[] = {0xA5, 0xEA, 0x96, 0xDA};
  return hlwWriteRaw(command, sizeof(command));
}

bool hlwWriteReg16(uint8_t reg, uint16_t value) {
  uint8_t command = (uint8_t)(reg | 0x80);
  uint8_t frame[5] = {
    0xA5,
    command,
    (uint8_t)(value >> 8),
    (uint8_t)(value & 0xFF),
    0
  };
  frame[4] = checksumOf(frame, 4);

  if (!hlwEnableWrite()) return false;
  delay(2);
  bool writeOk = hlwWriteRaw(frame, sizeof(frame));
  delay(2);
  bool disableOk = hlwDisableWrite();
  delay(2);
  return writeOk && disableOk;
}

bool hlwReadReg(uint8_t reg, uint8_t *output, uint8_t expectedLength) {
  if (output == nullptr || expectedLength == 0 || expectedLength > 4) return false;

  hlwFlush();
  const uint8_t request[2] = {0xA5, reg};
  if (!hlwWriteRaw(request, sizeof(request))) return false;

  const uint8_t bytesNeeded = expectedLength + 1;
  uint8_t buffer[5] = {0};
  uint8_t received = 0;
  const uint32_t startedAt = millis();

  while (received < bytesNeeded && (millis() - startedAt) < 100) {
    while (HlwSerial.available() && received < bytesNeeded) {
      buffer[received++] = (uint8_t)HlwSerial.read();
    }
    delay(1);
  }

  if (received != bytesNeeded) return false;

  uint16_t sum = (uint16_t)(0xA5 + reg);
  for (uint8_t i = 0; i < expectedLength; i++) sum += buffer[i];

  if ((uint8_t)(~sum) != buffer[expectedLength]) return false;

  memcpy(output, buffer, expectedLength);
  return true;
}

uint32_t bytesToU32(const uint8_t *data, uint8_t length) {
  uint32_t value = 0;
  for (uint8_t i = 0; i < length; i++) {
    value = (value << 8) | data[i];
  }
  return value;
}

int32_t bytesToS24(const uint8_t *data) {
  uint32_t value = bytesToU32(data, 3);
  if (value & 0x800000UL) value |= 0xFF000000UL;
  return (int32_t)value;
}

int32_t bytesToS32(const uint8_t *data) {
  uint32_t value = bytesToU32(data, 4);
  return (int32_t)value;
}

bool hlwReadU16(uint8_t reg, uint16_t &value) {
  uint8_t bytes[2];
  if (!hlwReadReg(reg, bytes, LEN_2)) return false;
  value = (uint16_t)(((uint16_t)bytes[0] << 8) | bytes[1]);
  return true;
}

bool hlwReadS24(uint8_t reg, int32_t &value) {
  uint8_t bytes[3];
  if (!hlwReadReg(reg, bytes, LEN_3)) return false;
  value = bytesToS24(bytes);
  return true;
}

bool hlwReadS32(uint8_t reg, int32_t &value) {
  uint8_t bytes[4];
  if (!hlwReadReg(reg, bytes, LEN_4)) return false;
  value = bytesToS32(bytes);
  return true;
}

bool hlwReadCoefficients() {
  bool ok = true;
  ok &= hlwReadU16(REG_RMSIAC, gCoeff.rmsIAC);
  ok &= hlwReadU16(REG_RMSUC, gCoeff.rmsUC);
  ok &= hlwReadU16(REG_POWERPAC, gCoeff.powerPAC);
  ok &= hlwReadU16(REG_ENERGYAC, gCoeff.energyAC);
  ok &= hlwReadU16(REG_HFCONST, gCoeff.hfConst);

  if (gCoeff.rmsIAC == 0 || gCoeff.rmsUC == 0 || gCoeff.powerPAC == 0) {
    ok = false;
  }
  return ok;
}

bool hlwApplyMeterConfig() {
  bool write1 = hlwWriteReg16(REG_EMUCON, 0x1000);
  bool write2 = hlwWriteReg16(REG_EMUCON2, 0x0065);
  delay(50);
  bool coefficientsOk = hlwReadCoefficients();
  return write1 && write2 && coefficientsOk;
}

bool hlwInitMeter() {
  if (!hlwResetChip()) return false;
  delay(80);
  return hlwApplyMeterConfig();
}

// ============================================================================
// 6. ELECTRICAL PARAMETER CALCULATIONS
// ============================================================================

float calculateCurrentA(int32_t rmsCurrentRaw) {
  if (gCoeff.rmsIAC == 0 || K1 == 0) return 0.0f;
  double value = (double)rmsCurrentRaw * gCoeff.rmsIAC /
                 (K1 * 8388608.0) / 1000.0;
  return (float)fabs(value);
}

float calculateVoltageV(int32_t rmsVoltageRaw) {
  if (gCoeff.rmsUC == 0 || K2 == 0) return 0.0f;
  double value = (double)rmsVoltageRaw * gCoeff.rmsUC /
                 (K2 * 4194304.0) / 100.0;
  return (float)fabs(value);
}

float calculatePowerW(int32_t activePowerRaw) {
  if (gCoeff.powerPAC == 0 || K1 == 0 || K2 == 0) return 0.0f;
  double rawMagnitude = fabs((double)activePowerRaw);
  double value = rawMagnitude * gCoeff.powerPAC /
                 (K1 * K2 * 2147483648.0);
  return (float)value;
}

float calculateFrequencyHz(uint16_t frequencyRaw) {
  if (frequencyRaw == 0) return 0.0f;
  return (float)(3579545.0 / (8.0 * (double)frequencyRaw));
}

float calculateApparentPowerVA(int32_t apparentPowerRaw) {
  if (gCoeff.powerPAC == 0 || K1 == 0 || K2 == 0) return 0.0f;
  double rawMagnitude = fabs((double)apparentPowerRaw);
  double value = rawMagnitude * gCoeff.powerPAC /
                 (K1 * K2 * 2147483648.0);
  return (float)value;
}

void clearReadingValues() {
  gReading.voltage = 0.0f;
  gReading.current = 0.0f;
  gReading.power = 0.0f;
  gReading.frequency = 0.0f;
  gReading.powerFactor = 0.0f;
  gReading.apparentPower = 0.0f;
}

// ============================================================================
// 7. ENERGY ACCOUNTING
// ============================================================================

void updateEnergyCounters() {
  uint32_t now = millis();

  if (lastEnergyUpdateMs == 0) {
    lastEnergyUpdateMs = now;
    return;
  }

  uint32_t elapsedMs = now - lastEnergyUpdateMs;
  if (elapsedMs < 1000) return;

  // Integrate only valid readings with mains present.
  if (gReading.linked && gReading.mainsOn && isfinite(gReading.power) && gReading.power >= 0) {
    float elapsedHours = elapsedMs / 3600000.0f;
    float addedKWh = (gReading.power / 1000.0f) * elapsedHours;
    gEnergy.totalKWh += addedKWh;
    gEnergy.todayKWh += addedKWh;
  }

  gEnergy.cost = gEnergy.totalKWh * COST_PER_KWH;
  lastEnergyUpdateMs = now;

  // This is a rolling 24-hour counter from boot/reset, not a calendar-midnight counter.
  if (gEnergy.lastDailyResetMs == 0) gEnergy.lastDailyResetMs = now;
  if ((uint32_t)(now - gEnergy.lastDailyResetMs) >= DAILY_COUNTER_INTERVAL_MS) {
    gEnergy.todayKWh = 0.0f;
    gEnergy.lastDailyResetMs = now;
  }
}

void resetEnergyCounters() {
  gEnergy.totalKWh = 0.0f;
  gEnergy.todayKWh = 0.0f;
  gEnergy.cost = 0.0f;
  gEnergy.lastDailyResetMs = millis();
  lastEnergyUpdateMs = millis();
}

// ============================================================================
// 8. STATISTICAL ANOMALY DETECTION
// ============================================================================

float calculateMean(const float *data, uint16_t count) {
  if (count == 0) return 0.0f;
  double sum = 0.0;
  for (uint16_t i = 0; i < count; i++) sum += data[i];
  return (float)(sum / count);
}

float calculateStdDev(const float *data, uint16_t count, float mean) {
  if (count < 2) return 0.0f;
  double sumSquares = 0.0;
  for (uint16_t i = 0; i < count; i++) {
    double difference = data[i] - mean;
    sumSquares += difference * difference;
  }
  return (float)sqrt(sumSquares / count);
}

float calculateZScore(float value, float mean, float standardDeviation) {
  if (standardDeviation < 0.001f) return 0.0f;
  return (value - mean) / standardDeviation;
}

AnomalyResult detectAnomaly(float voltage, float current, float power) {
  AnomalyResult result;
  result.isAnomaly = false;
  result.type[0] = '\0';
  result.severity = 0.0f;
  result.message[0] = '\0';

  if (mlCount < 30) return result;

  float voltageMean = calculateMean(voltageHistory, mlCount);
  float voltageStd = calculateStdDev(voltageHistory, mlCount, voltageMean);
  float currentMean = calculateMean(currentHistory, mlCount);
  float currentStd = calculateStdDev(currentHistory, mlCount, currentMean);
  float powerMean = calculateMean(powerHistory, mlCount);
  float powerStd = calculateStdDev(powerHistory, mlCount, powerMean);

  float voltageZ = calculateZScore(voltage, voltageMean, voltageStd);
  float currentZ = calculateZScore(current, currentMean, currentStd);
  float powerZ = calculateZScore(power, powerMean, powerStd);

  if (fabsf(voltageZ) > 2.5f) {
    result.isAnomaly = true;
    strncpy(result.type, "Voltage", sizeof(result.type) - 1);
    result.severity = fabsf(voltageZ);
    snprintf(result.message, sizeof(result.message),
             "Voltage anomaly: %.2f V (Z=%.2f)", voltage, voltageZ);
  } else if (fabsf(currentZ) > 2.5f) {
    result.isAnomaly = true;
    strncpy(result.type, "Current", sizeof(result.type) - 1);
    result.severity = fabsf(currentZ);
    snprintf(result.message, sizeof(result.message),
             "Current anomaly: %.3f A (Z=%.2f)", current, currentZ);
  } else if (fabsf(powerZ) > 2.5f) {
    result.isAnomaly = true;
    strncpy(result.type, "Power", sizeof(result.type) - 1);
    result.severity = fabsf(powerZ);
    snprintf(result.message, sizeof(result.message),
             "Power anomaly: %.2f W (Z=%.2f)", power, powerZ);
  }

  result.type[sizeof(result.type) - 1] = '\0';
  result.message[sizeof(result.message) - 1] = '\0';
  return result;
}

void updateMLData(float voltage, float current, float power) {
  voltageHistory[mlIndex] = voltage;
  currentHistory[mlIndex] = current;
  powerHistory[mlIndex] = power;

  mlIndex = (mlIndex + 1) % ML_HISTORY_SIZE;
  if (mlCount < ML_HISTORY_SIZE) mlCount++;
  if (mlCount >= 30) mlReady = true;
}

// ============================================================================
// 9. MQTT PUBLISHING AND COMMAND HANDLING
// ============================================================================

bool setRelay(bool state);

void publishMqttEvent(const char *eventType, const char *message) {
  if (!mqttClient.connected()) return;

  StaticJsonDocument<384> doc;
  doc["device_id"] = DEVICE_ID;
  doc["event"] = eventType;
  doc["message"] = message;
  doc["timestamp_ms"] = millis();

  String payload;
  serializeJson(doc, payload);
  mqttClient.publish(MQTT_TOPIC_EVENTS, payload.c_str(), false);
}

void publishDeviceStatus(bool retained = true) {
  if (!mqttClient.connected()) return;

  StaticJsonDocument<320> doc;
  doc["device_id"] = DEVICE_ID;
  doc["status"] = "online";
  doc["wifi_connected"] = stationConnected();
  doc["meter_linked"] = gReading.linked;
  doc["mains_on"] = gReading.mainsOn;
  doc["relay_state"] = relayState ? "ON" : "OFF";
  doc["mqtt_connected"] = true;
  doc["timestamp_ms"] = millis();

  String payload;
  serializeJson(doc, payload);
  mqttClient.publish(MQTT_TOPIC_STATUS, payload.c_str(), retained);
}

void publishRelayState(const char *source) {
  if (!mqttClient.connected()) return;

  StaticJsonDocument<320> doc;
  doc["device_id"] = DEVICE_ID;
  doc["relay_state"] = relayState ? "ON" : "OFF";
  doc["relay_pin"] = RELAY_PIN;
  doc["state_source"] = "firmware_output";
  doc["command_source"] = source;
  doc["timestamp_ms"] = millis();

  String payload;
  serializeJson(doc, payload);
  mqttClient.publish(MQTT_TOPIC_RELAY, payload.c_str(), true);
}

void publishCommandAck(const char *command,
                       const char *commandId,
                       bool accepted,
                       const char *reason) {
  if (!mqttClient.connected()) return;

  StaticJsonDocument<384> doc;
  doc["device_id"] = DEVICE_ID;
  doc["command"] = command;
  if (commandId != nullptr && commandId[0] != '\0') doc["command_id"] = commandId;
  doc["accepted"] = accepted;
  doc["relay_state"] = relayState ? "ON" : "OFF";
  doc["state_source"] = "firmware_output";
  doc["reason"] = reason;
  doc["timestamp_ms"] = millis();

  String payload;
  serializeJson(doc, payload);
  mqttClient.publish(MQTT_TOPIC_ACK, payload.c_str(), false);
}

void publishTelemetry() {
  if (!mqttClient.connected()) return;

  StaticJsonDocument<640> doc;
  doc["message_type"] = "telemetry";
  doc["device_id"] = DEVICE_ID;
  doc["linked"] = gReading.linked;
  doc["mains_on"] = gReading.mainsOn;
  doc["voltage"] = gReading.voltage;
  doc["current"] = gReading.current;
  doc["power"] = gReading.power;
  doc["apparent_power"] = gReading.apparentPower;
  doc["energy"] = gEnergy.totalKWh;
  doc["total_kwh"] = gEnergy.totalKWh;
  doc["today_kwh"] = gEnergy.todayKWh;
  doc["cost"] = gEnergy.cost;
  doc["cost_per_kwh"] = COST_PER_KWH;
  doc["power_factor"] = gReading.powerFactor;
  doc["frequency"] = gReading.frequency;
  doc["relay_state"] = relayState ? "ON" : "OFF";
  doc["relay"] = relayState;
  doc["ai_ready"] = mlReady;
  doc["ml_count"] = mlCount;
  doc["wifi_connected"] = stationConnected();
  doc["mqtt_connected"] = mqttClient.connected();
  doc["timestamp_ms"] = millis();

  String payload;
  serializeJson(doc, payload);

  bool published = mqttClient.publish(MQTT_TOPIC_TELEMETRY, payload.c_str(), false);
  if (!published) {
    Serial.println("MQTT: telemetry publish failed (connection or packet size).");
  }
}

void handleMqttCommand(char *topic, uint8_t *payload, unsigned int length) {
  if (strcmp(topic, MQTT_TOPIC_COMMAND) != 0) return;

  if (length == 0 || length > 384) {
    publishCommandAck("UNKNOWN", "", false, "Invalid payload length");
    return;
  }

  char message[385];
  memcpy(message, payload, length);
  message[length] = '\0';

  StaticJsonDocument<384> doc;
  DeserializationError error = deserializeJson(doc, message);
  if (error) {
    publishCommandAck("UNKNOWN", "", false, "Invalid JSON payload");
    Serial.printf("MQTT: rejected invalid JSON command: %s\n", error.c_str());
    return;
  }

  const char *targetDevice = doc["device_id"] | "";
  const char *commandValue = doc["command"] | "";
  const char *commandId = doc["command_id"] | "";
  const uint64_t issuedAtMs = doc["issued_at_ms"] | static_cast<uint64_t>(0);
  const uint64_t expiresAtMs = doc["expires_at_ms"] | static_cast<uint64_t>(0);

  if (targetDevice[0] == '\0' || strcmp(targetDevice, DEVICE_ID) != 0) {
    publishCommandAck(commandValue, commandId, false, "Missing or mismatched device_id");
    Serial.println("MQTT: command rejected because device_id does not match.");
    return;
  }

  const time_t epochSeconds = time(nullptr);
  if (commandId[0] == '\0' || epochSeconds < 1700000000 || issuedAtMs == 0 ||
      expiresAtMs <= issuedAtMs || expiresAtMs - issuedAtMs > 30000ULL) {
    publishCommandAck(commandValue, commandId, false, "Missing command ID, invalid expiry, or device clock is not synchronized");
    return;
  }
  const uint64_t nowMs = static_cast<uint64_t>(epochSeconds) * 1000ULL;
  if (issuedAtMs > nowMs + 30000ULL || expiresAtMs < nowMs) {
    publishCommandAck(commandValue, commandId, false, "Stale or not-yet-valid command");
    return;
  }

  String command = String(commandValue);
  command.toUpperCase();

  if (command == "ON") {
    if (!setRelay(true)) {
      publishCommandAck("ON", commandId, false, "Relay polarity not verified; remote ON blocked");
      Serial.println("MQTT: relay ON rejected because polarity is unverified.");
      return;
    }
    lastRelayCommandSource = "mqtt";
    publishRelayState("mqtt");
    publishCommandAck("ON", commandId, true, "Relay output set to ON");
    Serial.println("MQTT command accepted: RELAY ON");
  } else if (command == "OFF") {
    setRelay(false);
    lastRelayCommandSource = "mqtt";
    publishRelayState("mqtt");
    publishCommandAck("OFF", commandId, true, "Relay output set to OFF");
    Serial.println("MQTT command accepted: RELAY OFF");
  } else {
    publishCommandAck(commandValue, commandId, false, "Unsupported command; use ON or OFF");
    Serial.println("MQTT: unsupported command rejected.");
  }
}

void connectMqttIfNeeded() {
  if (!MQTT_ENABLED || !mqttConfigured() || !stationConnected()) return;
  if (mqttClient.connected()) return;

  uint32_t now = millis();
  if ((uint32_t)(now - lastMqttAttemptMs) < mqttReconnectDelayMs) return;
  lastMqttAttemptMs = now;

  const String clientId = String(DEVICE_ID);

  StaticJsonDocument<128> willDoc;
  willDoc["device_id"] = DEVICE_ID;
  willDoc["status"] = "offline";
  willDoc["timestamp_ms"] = millis();
  String willPayload;
  serializeJson(willDoc, willPayload);

  Serial.printf("MQTT: connecting to %s:%u ...\n", MQTT_BROKER_HOST, MQTT_BROKER_PORT);

  bool connected = mqttClient.connect(
    clientId.c_str(),
    MQTT_USERNAME,
    MQTT_PASSWORD,
    MQTT_TOPIC_STATUS,
    0,
    true,
    willPayload.c_str()
  );

  if (connected) {
    mqttReconnectDelayMs = MQTT_RECONNECT_INITIAL_MS;
    mqttEverConnected = true;
    Serial.println("MQTT: connected.");

    bool subscribed = mqttClient.subscribe(MQTT_TOPIC_COMMAND, 0);
    Serial.printf("MQTT: command subscription %s.\n", subscribed ? "successful" : "failed");

    publishDeviceStatus(true);
    publishRelayState("reconnect_sync");
    publishMqttEvent("device_online", "ESP32 connected to MQTT broker");
  } else {
    Serial.printf("MQTT: connection failed, state=%d\n", mqttClient.state());
    mqttReconnectDelayMs = min(mqttReconnectDelayMs * 2, MQTT_RECONNECT_MAX_MS);
  }
}

// ============================================================================
// 10. RELAY CONTROL
// ============================================================================

bool setRelay(bool state) {
  if (state && !relayRemoteControlEnabled()) {
    Serial.println("SAFETY: relay ON blocked - RELAY_POLARITY_VERIFIED is false in secrets.h.");
    return false;
  }

  relayState = state;
  digitalWrite(RELAY_PIN, relayOutputFor(state));
  Serial.printf("Relay output set to %s on GPIO%u\n", state ? "ON" : "OFF", RELAY_PIN);
  return true;
}

// ============================================================================
// 11. METER UPDATE AND ANOMALY ACTIONS
// ============================================================================

void updateMeterReading() {
  int32_t rawCurrent = 0;
  int32_t rawVoltage = 0;
  int32_t rawActivePower = 0;
  int32_t rawApparentPower = 0;
  uint16_t rawFrequency = 0;

  bool ok = true;
  ok &= hlwReadS24(REG_RMSIA, rawCurrent);
  ok &= hlwReadS24(REG_RMSU, rawVoltage);
  ok &= hlwReadS32(REG_POWER_A, rawActivePower);
  ok &= hlwReadS32(REG_POWER_S, rawApparentPower);
  ok &= hlwReadU16(REG_UFREQ, rawFrequency);

  gReading.updatedMs = millis();
  gReading.linked = ok;
  anomalyDetectedThisCycle = false;

  if (!ok) {
    gReading.mainsOn = false;
    clearReadingValues();
    updateEnergyCounters();
    Serial.println("HLW8110: one or more register reads failed.");
    return;
  }

  float voltage = calculateVoltageV(rawVoltage);
  bool mainsOn = voltage >= LINE_PRESENT_V;
  gReading.mainsOn = mainsOn;

  if (!mainsOn) {
    clearReadingValues();
    updateEnergyCounters();
    return;
  }

  float current = calculateCurrentA(rawCurrent);
  float activePower = calculatePowerW(rawActivePower);
  float apparentPower = calculateApparentPowerVA(rawApparentPower);
  float frequency = calculateFrequencyHz(rawFrequency);
  float powerFactor = apparentPower > 0.001f ? activePower / apparentPower : 0.0f;

  if (!isfinite(powerFactor) || powerFactor < 0.0f) powerFactor = 0.0f;
  if (powerFactor > 1.0f) powerFactor = 1.0f;

  gReading.voltage = voltage;
  gReading.current = current;
  gReading.power = activePower;
  gReading.apparentPower = apparentPower;
  gReading.frequency = frequency;
  gReading.powerFactor = powerFactor;

  updateEnergyCounters();

  // Evaluate the current sample against the previously collected history.
  AnomalyResult anomaly = detectAnomaly(voltage, current, activePower);
  updateMLData(voltage, current, activePower);

  if (anomaly.isAnomaly) {
    anomalyDetectedThisCycle = true;
    hasLastAnomaly = true;
    lastAnomaly = anomaly;
    lastAnomalyMs = millis();

    Serial.printf("ANOMALY [%s]: %s\n", anomaly.type, anomaly.message);
    publishMqttEvent("anomaly_detected", anomaly.message);

    if (anomaly.severity > 3.0f && relayState) {
      setRelay(false);
      lastRelayCommandSource = "firmware_anomaly_protection";
      publishRelayState("firmware_anomaly_protection");
      publishMqttEvent("relay_shutdown", "Relay output switched OFF after severe statistical anomaly");
      Serial.println("PROTECTION ACTION: relay output switched OFF after severe anomaly.");
    }
  }
}

// ============================================================================
// 12. HTTP AUTHENTICATION AND LOCAL DIAGNOSTIC PAGE
// ============================================================================

const char LOGIN_HTML[] PROGMEM = R"rawliteral(
<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Smart Energy Monitor Login</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;
font-family:Inter,Arial,sans-serif;background:linear-gradient(135deg,#eff6ff,#f8fbff);color:#172554}
.card{width:min(92vw,390px);padding:32px;border:1px solid #dbeafe;border-radius:22px;background:#ffffffed;
box-shadow:0 20px 60px #1d4ed814}h1{font-size:22px;margin:0 0 8px}p{color:#64748b;font-size:14px;line-height:1.6}
input,button{width:100%;padding:13px 14px;border-radius:11px;font-size:14px}input{border:1px solid #cbd5e1;margin:12px 0}
button{border:0;background:#2563eb;color:white;font-weight:600;cursor:pointer}small{display:block;margin-top:16px;color:#64748b}
</style></head><body><main class="card"><h1>Smart Energy Monitor</h1>
<p>Sign in to access the local ESP32 monitoring interface.</p>
<form method="post" action="/login"><input type="password" name="password" placeholder="Web password" required>
<button type="submit">Sign in</button></form><small>ESP32 · HLW8110 · Energy Monitoring</small></main></body></html>
)rawliteral";

const char DASHBOARD_HTML[] PROGMEM = R"rawliteral(
<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Smart Energy Monitor</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px;font-family:Inter,Arial,sans-serif;background:#f3f7fd;color:#172554}
main{max-width:1180px;margin:auto}.top{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:22px}
h1{font-size:25px;margin:0 0 5px}.muted{color:#64748b;font-size:13px}.pill{border-radius:99px;padding:8px 12px;background:#eff6ff;color:#1d4ed8;font-size:12px;font-weight:700}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}.card{background:#fff;border:1px solid #e5edf8;border-radius:17px;padding:19px;box-shadow:0 8px 26px #1d4ed808}
.label{font-size:12px;color:#64748b}.value{font-size:29px;font-weight:750;margin-top:9px;letter-spacing:-.5px}.unit{font-size:13px;color:#64748b;margin-left:4px}
.row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:11px 0;border-bottom:1px solid #eef2f7}.row:last-child{border:0}
button{border:0;border-radius:10px;padding:11px 15px;background:#2563eb;color:#fff;font-weight:650;cursor:pointer;margin:4px}
button.off{background:#64748b}button.reset{background:#e2e8f0;color:#1e293b}.status{font-weight:650;font-size:13px}.good{color:#15803d}.bad{color:#dc2626}.warn{color:#b45309}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.wide{margin-top:14px}.foot{margin-top:20px;color:#64748b;font-size:12px}
@media(max-width:600px){body{padding:14px}.value{font-size:25px}}
</style></head><body><main>
<header class="top"><div><h1>Smart Energy Monitor</h1><div class="muted">ESP32 · HLW8110 · Local diagnostic dashboard</div></div>
<div id="mode" class="pill">CONNECTING</div></header>
<section class="grid">
<div class="card"><div class="label">Voltage</div><div class="value" id="voltage">--<span class="unit">V</span></div></div>
<div class="card"><div class="label">Current</div><div class="value" id="current">--<span class="unit">A</span></div></div>
<div class="card"><div class="label">Active Power</div><div class="value" id="power">--<span class="unit">W</span></div></div>
<div class="card"><div class="label">Apparent Power</div><div class="value" id="apparent">--<span class="unit">VA</span></div></div>
<div class="card"><div class="label">Energy</div><div class="value" id="energy">--<span class="unit">kWh</span></div></div>
<div class="card"><div class="label">Power Factor</div><div class="value" id="pf">--</div></div>
<div class="card"><div class="label">Frequency</div><div class="value" id="frequency">--<span class="unit">Hz</span></div></div>
<div class="card"><div class="label">Estimated Firmware Cost</div><div class="value" id="cost">--<span class="unit">EGP</span></div></div>
</section>
<section class="card wide"><h3>Device Status</h3>
<div class="row"><span>HLW8110 link</span><span id="meter" class="status">--</span></div>
<div class="row"><span>Mains detection</span><span id="mains" class="status">--</span></div>
<div class="row"><span>Relay output</span><span id="relay" class="status">--</span></div>
<div class="row"><span>Wi-Fi</span><span id="wifi" class="status">--</span></div>
<div class="row"><span>MQTT</span><span id="mqtt" class="status">--</span></div>
<div class="row"><span>Anomaly detection</span><span id="ai" class="status">--</span></div>
<div class="row"><span>IP address</span><span id="ip" class="status">--</span></div>
<div class="row"><span>Last update age</span><span id="age" class="status">--</span></div>
<div class="actions"><button id="relayButton" onclick="toggleRelay()">Toggle Relay</button>
<button class="reset" onclick="resetEnergy()">Reset Energy Counters</button></div>
<div id="message" class="muted"></div></section>
<div class="foot">Relay indication is the ESP32 firmware output state. It is not independent physical contact feedback.</div>
</main><script>
let relayState=false;let csrf='';
function val(id,value,unit='',digits=2){document.getElementById(id).innerHTML=Number.isFinite(Number(value))?Number(value).toFixed(digits)+(unit?'<span class="unit">'+unit+'</span>':''):'N/A';}
function status(id,text,ok){let e=document.getElementById(id);e.textContent=text;e.className='status '+(ok?'good':'bad');}
async function refresh(){try{let r=await fetch('/api/status',{cache:'no-store'});if(r.status===401){location.reload();return;}if(!r.ok)throw new Error('HTTP '+r.status);let d=await r.json();csrf=d.csrf_token||'';
val('voltage',d.voltage,'V',2);val('current',d.current,'A',3);val('power',d.power,'W',2);val('apparent',d.apparent_power,'VA',2);val('energy',d.total_kwh,'kWh',3);val('pf',d.power_factor,'',2);val('frequency',d.frequency,'Hz',2);val('cost',d.cost,'EGP',2);
status('meter',d.linked?'Connected':'No response',!!d.linked);status('mains',d.mains_on?'Detected':'Not detected',!!d.mains_on);
relayState=!!d.relay;status('relay',relayState?'ON':'OFF',relayState);status('wifi',d.wifi_connected?'Connected':'Disconnected',!!d.wifi_connected);
let mqttText=d.mqtt_state||'unknown';status('mqtt',mqttText, mqttText==='connected');status('ai',d.ai_ready?'Ready':'Learning '+d.ml_count+'/30',!!d.ai_ready);
document.getElementById('ip').textContent=d.wifi_ip||'--';document.getElementById('age').textContent=(d.reading_age_ms>=0?d.reading_age_ms+' ms':'Unavailable');
document.getElementById('mode').textContent=d.wifi_connected?'LIVE · ESP32 ONLINE':'LOCAL AP / WAITING';let canRelay=d.relay_control_enabled!==false;let rb=document.getElementById('relayButton');rb.disabled=!canRelay;rb.title=canRelay?'':'Relay polarity not verified in firmware';rb.textContent=relayState?'Turn OFF':'Turn ON';
}catch(e){document.getElementById('mode').textContent='API DISCONNECTED';document.getElementById('message').textContent='Update failed: '+e.message;}}
async function toggleRelay(){let next=relayState?'off':'on';document.getElementById('message').textContent='Sending '+next.toUpperCase()+' command...';try{let r=await fetch('/relay',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/x-www-form-urlencoded','X-CSRF-Token':csrf},body:'state='+next});let d=await r.json();if(!r.ok||!d.success)throw new Error(d.detail||'Command failed');await refresh();document.getElementById('message').textContent='Firmware relay output: '+(d.relay?'ON':'OFF');}catch(e){document.getElementById('message').textContent='Relay command failed: '+e.message;}}
async function resetEnergy(){if(!confirm('Reset total and today energy counters?'))return;try{let r=await fetch('/reset-energy',{method:'POST',cache:'no-store',headers:{'X-CSRF-Token':csrf}});let d=await r.json();if(!r.ok||!d.success)throw new Error(d.detail||'Reset failed');await refresh();document.getElementById('message').textContent='Energy counters reset.';}catch(e){document.getElementById('message').textContent='Reset failed: '+e.message;}}
refresh();setInterval(refresh,1000);
</script></body></html>
)rawliteral";

void handleRoot() {
  addCorsHeaders();
  server.sendHeader("Cache-Control", "no-store");
  if (!checkAuth()) {
    server.send_P(200, "text/html", LOGIN_HTML);
    return;
  }
  server.send_P(200, "text/html", DASHBOARD_HTML);
}

void handleLogin() {
  if (!server.hasArg("password")) {
    sendJsonError(400, "missing_password", "Submit the password field.");
    return;
  }

  if (!webPasswordConfigured()) {
    sendJsonError(503, "web_password_not_configured", "Set WEB_PASSWORD (>= 8 characters) in secrets.h before login.");
    return;
  }

  uint32_t now = millis();
  if (loginLockUntilMs != 0 && (int32_t)(loginLockUntilMs - now) > 0) {
    server.sendHeader("Retry-After", "30");
    sendJsonError(429, "login_locked", "Too many failed attempts. Try again later.");
    return;
  }

  if (server.arg("password") != WEB_PASSWORD) {
    if (loginFailureCount < 255) loginFailureCount++;
    if (loginFailureCount >= 5) {
      loginFailureCount = 0;
      loginLockUntilMs = now + 30000UL;
    }
    sendJsonError(401, "invalid_password", "The supplied password is incorrect.");
    return;
  }

  loginFailureCount = 0;
  loginLockUntilMs = 0;

  String cookie = "auth=" + authToken + "; Path=/; HttpOnly; SameSite=Strict";
  server.sendHeader("Set-Cookie", cookie);
  server.sendHeader("Location", "/");
  server.sendHeader("Cache-Control", "no-store");
  server.send(303, "text/plain", "Authenticated. Redirecting...");
}

void handleLogout() {
  server.sendHeader("Set-Cookie", "auth=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict");
  server.sendHeader("Location", "/");
  server.send(303, "text/plain", "Logged out.");
}

// ============================================================================
// 13. HTTP REST API — BACKWARD-COMPATIBLE FIELDS PLUS DIAGNOSTICS
// ============================================================================

void handleApiStatus() {
  if (!checkAuth()) {
    sendJsonError(401, "unauthorized", "Login is required before accessing /api/status.");
    return;
  }

  StaticJsonDocument<1024> doc;
  doc["device_id"] = DEVICE_ID;
  doc["linked"] = gReading.linked;
  doc["mains_on"] = gReading.mainsOn;
  doc["voltage"] = gReading.voltage;
  doc["current"] = gReading.current;
  doc["power"] = gReading.power;
  doc["frequency"] = gReading.frequency;
  doc["power_factor"] = gReading.powerFactor;
  doc["apparent_power"] = gReading.apparentPower;
  doc["relay"] = relayState;
  doc["relay_state_source"] = "firmware_output";
  doc["last_relay_command_source"] = lastRelayCommandSource;
  doc["load_active_estimate"] = gReading.linked && gReading.mainsOn && gReading.current > 0.03f;
  doc["ai_ready"] = mlReady;
  doc["ml_count"] = mlCount;
  doc["anomaly_detected"] = anomalyDetectedThisCycle;
  doc["has_last_anomaly"] = hasLastAnomaly;
  doc["last_anomaly_type"] = hasLastAnomaly ? lastAnomaly.type : "";
  doc["last_anomaly_severity"] = hasLastAnomaly ? lastAnomaly.severity : 0.0f;
  doc["last_anomaly_message"] = hasLastAnomaly ? lastAnomaly.message : "";
  doc["last_anomaly_timestamp_ms"] = hasLastAnomaly ? lastAnomalyMs : 0;
  doc["total_kwh"] = gEnergy.totalKWh;
  doc["today_kwh"] = gEnergy.todayKWh;
  doc["cost"] = gEnergy.cost;
  doc["cost_per_kwh"] = COST_PER_KWH;
  doc["wifi_connected"] = stationConnected();
  doc["wifi_ip"] = currentWifiIP();
  doc["wifi_mode"] = stationConnected() ? "station" : "softap_fallback";
  doc["mqtt_enabled"] = MQTT_ENABLED;
  doc["mqtt_configured"] = mqttConfigured();
  doc["mqtt_connected"] = mqttClient.connected();
  doc["mqtt_state"] = mqttStateText();
  doc["relay_control_enabled"] = relayRemoteControlEnabled();
  doc["csrf_token"] = csrfToken;
  doc["uptime_ms"] = millis();
  doc["timestamp_ms"] = millis();
  doc["reading_age_ms"] = gReading.updatedMs == 0 ? -1 : (int32_t)(millis() - gReading.updatedMs);

  sendJson(200, doc);
}

void handleRelayHttp() {
  if (!checkAuth()) {
    sendJsonError(401, "unauthorized", "Login is required before controlling the relay.");
    return;
  }

  if (!checkCsrf()) {
    sendJsonError(403, "csrf_failed", "Missing or invalid X-CSRF-Token header.");
    return;
  }

  if (!server.hasArg("state")) {
    sendJsonError(400, "missing_state", "Use POST /relay with state=on, off or toggle.");
    return;
  }

  String requested = server.arg("state");
  requested.toLowerCase();

  bool target;
  if (requested == "on") {
    target = true;
  } else if (requested == "off") {
    target = false;
  } else if (requested == "toggle") {
    target = !relayState;
  } else {
    sendJsonError(400, "invalid_state", "Valid states are on, off, or toggle.");
    return;
  }

  if (target && !relayRemoteControlEnabled()) {
    sendJsonError(409, "relay_polarity_unverified",
                  "Remote relay ON is disabled until relay polarity is verified in secrets.h.");
    return;
  }

  setRelay(target);
  requested = target ? "on" : "off";
  lastRelayCommandSource = "http_rest";
  publishRelayState("http_rest");
  publishMqttEvent("relay_command", relayState ? "HTTP REST set relay ON" : "HTTP REST set relay OFF");

  StaticJsonDocument<256> doc;
  doc["success"] = true;
  doc["accepted"] = true;
  doc["requested_state"] = requested;
  doc["relay"] = relayState;
  doc["relay_state_source"] = "firmware_output";
  doc["relay_control_enabled"] = relayRemoteControlEnabled();
  doc["load_active_estimate"] = gReading.linked && gReading.mainsOn && gReading.current > 0.03f;
  sendJson(200, doc);
}

void handleRelayGetRejected() {
  if (!checkAuth()) {
    sendJsonError(401, "unauthorized", "Login is required before controlling the relay.");
    return;
  }
  handleMethodNotAllowed("GET relay control is disabled. Use POST /relay with X-CSRF-Token.");
}

void handleResetEnergyHttp() {
  if (!checkAuth()) {
    sendJsonError(401, "unauthorized", "Login is required before resetting energy counters.");
    return;
  }

  if (!checkCsrf()) {
    sendJsonError(403, "csrf_failed", "Missing or invalid X-CSRF-Token header.");
    return;
  }

  resetEnergyCounters();
  publishMqttEvent("energy_reset", "Energy counters were reset through HTTP REST");

  StaticJsonDocument<192> doc;
  doc["success"] = true;
  doc["status"] = "ok";
  doc["total_kwh"] = gEnergy.totalKWh;
  doc["today_kwh"] = gEnergy.todayKWh;
  doc["cost"] = gEnergy.cost;
  sendJson(200, doc);
}

void handleResetEnergyGetRejected() {
  if (!checkAuth()) {
    sendJsonError(401, "unauthorized", "Login is required before resetting energy counters.");
    return;
  }
  handleMethodNotAllowed("GET reset is disabled. Use POST /reset-energy with X-CSRF-Token.");
}

void handleApiNotFound() {
  sendJsonError(404, "not_found", "The requested endpoint does not exist.");
}

// ============================================================================
// 14. WI-FI MANAGEMENT
// ============================================================================

void startWifi() {
  WiFi.persistent(false);
  WiFi.setAutoReconnect(true);

  if (wifiCredentialsConfigured()) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    Serial.printf("Wi-Fi: connecting to configured network");

    uint32_t startedAt = millis();
    while (!stationConnected() && (uint32_t)(millis() - startedAt) < 15000) {
      delay(300);
      Serial.print('.');
    }
    Serial.println();

    if (stationConnected()) {
      Serial.print("Wi-Fi connected. ESP32 IP: http://");
      Serial.println(WiFi.localIP());
      return;
    }

    Serial.println("Wi-Fi Station connection failed. Trying fallback access point.");
  } else {
    Serial.println("CONFIG: Wi-Fi credentials are placeholders. Station mode skipped.");
  }

  if (!apPasswordConfigured()) {
    Serial.println("ERROR: AP_PASSWORD is unset or a placeholder. SoftAP fallback NOT started.");
    Serial.println("ERROR: HTTP API is unreachable until Wi-Fi or SoftAP is configured.");
    if (wifiCredentialsConfigured()) {
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      lastWifiAttemptMs = millis();
    }
    return;
  }

  if (isPlaceholder(AP_SSID)) {
    Serial.println("WARNING: AP_SSID is a placeholder; using it as-is.");
  }

  WiFi.mode(WIFI_AP_STA);
  bool apStarted = WiFi.softAP(AP_SSID, AP_PASSWORD);
  if (apStarted) {
    Serial.printf("Fallback AP started. SSID: %s\n", AP_SSID);
    Serial.print("Connect to the AP and open http://");
    Serial.println(WiFi.softAPIP());
  } else {
    Serial.println("ERROR: fallback access point could not start.");
  }

  if (wifiCredentialsConfigured()) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    lastWifiAttemptMs = millis();
  }
}

void manageWifiReconnect() {
  if (stationConnected() || !wifiCredentialsConfigured()) return;

  uint32_t now = millis();
  if ((uint32_t)(now - lastWifiAttemptMs) < WIFI_RETRY_INTERVAL_MS) return;

  lastWifiAttemptMs = now;
  Serial.println("Wi-Fi: retrying Station Mode connection...");
  WiFi.mode(WIFI_AP_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// ============================================================================
// 15. HTTP SERVER INITIALIZATION
// ============================================================================

void startHttpServer() {
  const char *headerKeys[] = {"Cookie", "Origin", "X-CSRF-Token"};
  server.collectHeaders(headerKeys, 3);

  server.on("/", HTTP_GET, handleRoot);
  server.on("/", HTTP_POST, handleLogin); // Backward-compatible with the original firmware login route.
  server.on("/login", HTTP_POST, handleLogin);
  server.on("/logout", HTTP_GET, handleLogout);

  server.on("/api/status", HTTP_GET, handleApiStatus);
  server.on("/api/status", HTTP_OPTIONS, handlePreflight);

  server.on("/relay", HTTP_GET, handleRelayGetRejected);
  server.on("/relay", HTTP_POST, handleRelayHttp);
  server.on("/relay", HTTP_OPTIONS, handlePreflight);

  server.on("/reset-energy", HTTP_GET, handleResetEnergyGetRejected);
  server.on("/reset-energy", HTTP_POST, handleResetEnergyHttp);
  server.on("/reset-energy", HTTP_OPTIONS, handlePreflight);

  server.onNotFound(handleApiNotFound);
  server.begin();
  Serial.println("HTTP REST server started on port 80.");
}

// ============================================================================
// 16. SETUP
// ============================================================================

void setup() {
  // Safety-critical: assert the relay's configured inactive level before
  // anything slow (serial, Wi-Fi, meter init). This cannot protect the
  // ESP32 reset/boot window before setup() runs - see README.md.
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, relayOutputFor(false));
  relayState = false;

  Serial.begin(115200);
  delay(500);

  Serial.println();
  Serial.println("================================================");
  Serial.println(" Smart Energy Monitoring & Management System");
  Serial.println(" ESP32 + HLW8110 + HTTP REST + MQTT");
  Serial.println("================================================");

  createAuthToken();

  if (!webPasswordConfigured()) {
    Serial.println("CONFIG ERROR: WEB_PASSWORD is unset/placeholder. HTTP login disabled.");
  }
  if (!apPasswordConfigured()) {
    Serial.println("CONFIG ERROR: AP_PASSWORD is unset/placeholder. SoftAP disabled.");
  }
  if (!MQTT_ENABLED) {
    Serial.println("CONFIG: MQTT disabled for bring-up (MQTT_ENABLED=false).");
  } else if (!mqttConfigured()) {
    Serial.println("CONFIG ERROR: MQTT enabled but broker settings are invalid/placeholders.");
  }
  if (!RELAY_POLARITY_VERIFIED) {
    Serial.println("SAFETY: relay polarity NOT verified. Remote ON is blocked.");
  }
  if (isPlaceholder(DEVICE_ID)) {
    Serial.println("CONFIG ERROR: DEVICE_ID is a placeholder. Set a unique device ID.");
  }

  Serial.printf("Relay driven to configured OFF level on GPIO%u (active-%s, polarity %s).\n",
                RELAY_PIN,
                RELAY_ACTIVE_LOW ? "LOW" : "HIGH",
                RELAY_POLARITY_VERIFIED ? "VERIFIED" : "UNVERIFIED");

  HlwSerial.begin(HLW_BAUD_RATE, SERIAL_8E1, HLW_RX_PIN, HLW_TX_PIN);
  Serial.printf("HLW8110 UART initialized: GPIO%d RX, GPIO%d TX, %lu baud, 8E1.\n",
                HLW_RX_PIN, HLW_TX_PIN, (unsigned long)HLW_BAUD_RATE);

  Serial.println("Initializing HLW8110...");
  if (hlwInitMeter()) {
    Serial.println("HLW8110 communication and coefficient read: OK.");
  } else {
    Serial.println("WARNING: HLW8110 initialization or coefficient read failed.");
  }

  startWifi();

  mqttNetworkClient.setCACert(MQTT_ROOT_CA);
  mqttClient.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
  mqttClient.setCallback(handleMqttCommand);
  mqttClient.setKeepAlive(20);
  mqttClient.setSocketTimeout(2);
  mqttClient.setBufferSize(1024);

  startHttpServer();

  gEnergy.lastDailyResetMs = millis();
  lastEnergyUpdateMs = millis();
  lastMeterReadMs = millis();
  lastHlwInitAttemptMs = millis();

  Serial.println("System initialization complete.");
  Serial.println("REST endpoints:");
  Serial.println("  GET /api/status");
  Serial.println("  GET /relay?state=on");
  Serial.println("  GET /relay?state=off");
  Serial.println("  GET /reset-energy");
  Serial.println("Use the configured WEB_PASSWORD to log in.");
}

// ============================================================================
// 17. MAIN LOOP
// ============================================================================

void loop() {
  server.handleClient();

  manageWifiReconnect();
  if (stationConnected() && !ntpSyncStarted) {
    configTime(0, 0, "pool.ntp.org", "time.cloudflare.com");
    ntpSyncStarted = true;
  }
  connectMqttIfNeeded();

  if (mqttClient.connected()) {
    mqttClient.loop();
  }

  uint32_t now = millis();

  if ((uint32_t)(now - lastMeterReadMs) >= METER_READ_INTERVAL_MS) {
    lastMeterReadMs = now;
    updateMeterReading();
  }

  // Retry HLW8110 initialization after communication failures.
  if (!gReading.linked &&
      (uint32_t)(now - lastHlwInitAttemptMs) >= 10000UL) {
    lastHlwInitAttemptMs = now;
    Serial.println("HLW8110: attempting communication re-initialization...");
    if (hlwInitMeter()) {
      Serial.println("HLW8110: re-initialization successful.");
    } else {
      Serial.println("HLW8110: re-initialization failed; will retry.");
    }
  }

  if (mqttClient.connected() &&
      (uint32_t)(now - lastMqttPublishMs) >= MQTT_PUBLISH_INTERVAL_MS) {
    lastMqttPublishMs = now;
    publishTelemetry();
  }

  if (mqttClient.connected() &&
      (uint32_t)(now - lastMqttStatusMs) >= MQTT_STATUS_INTERVAL_MS) {
    lastMqttStatusMs = now;
    publishDeviceStatus(false);
  }

  delay(2);
}
