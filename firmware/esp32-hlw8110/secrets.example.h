/*
  Smart Energy ESP32 — configuration template.

  Copy this file to "secrets.h" in the same folder and fill in real values.
  secrets.h is git-ignored and must never be committed.

  Every value below is a non-functional placeholder on purpose.
  Do not put real production credentials in this example file.
*/

#pragma once

#include <stdint.h>

// Device identity. Must be unique if several units share one MQTT broker.
static const char *DEVICE_ID = "esp32-hlw8110-185e64";

// Wi-Fi station credentials. Leave placeholders to use SoftAP fallback only.
static const char *WIFI_SSID = "YOUR_WIFI_SSID";
static const char *WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// SoftAP fallback. SSID may be public, password must be private and >= 8 chars.
// If the password is left as a placeholder, the AP is NOT started.
static const char *AP_SSID = "YOUR_AP_SSID";
static const char *AP_PASSWORD = "YOUR_AP_PASSWORD";

// HTTP login password (>= 8 chars). Placeholder disables HTTP login/API access.
static const char *WEB_PASSWORD = "YOUR_WEB_PASSWORD";

// MQTT over verified TLS. Use the deployment host/port supplied by EMQX.
// Paste the CA certificate for the broker into MQTT_ROOT_CA (PEM format).
// Keep MQTT disabled until unique credentials and broker ACLs are verified.
static const bool MQTT_ENABLED = false;
static const char *MQTT_BROKER_HOST = "YOUR_MQTT_BROKER_HOST";
static const uint16_t MQTT_BROKER_PORT = 8883; // replace with the broker's verified TLS port
static const char *MQTT_USERNAME = "YOUR_MQTT_USERNAME";
static const char *MQTT_PASSWORD = "YOUR_MQTT_PASSWORD";
static const char *MQTT_ROOT_CA = R"CERT(YOUR_BROKER_CA_CERTIFICATE_PEM)CERT";

/*
  Relay hardware polarity.

  Set RELAY_ACTIVE_LOW to the value you measured with the isolated test in
  README.md. Do not guess it.

  RELAY_POLARITY_VERIFIED must stay false until you have physically verified
  the module. While false, remote relay ON commands are refused.
*/
#define RELAY_ACTIVE_LOW true
#define RELAY_POLARITY_VERIFIED false
