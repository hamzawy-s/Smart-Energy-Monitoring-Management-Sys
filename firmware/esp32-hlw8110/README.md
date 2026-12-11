# ESP32 HLW8110 firmware

Main sketch: `esp32-hlw8110.ino` (copied from the user's current Arduino sketch). The local `secrets.h` is never tracked; create it from `secrets.example.h` and populate it with private deployment values.

## Board and libraries

- Board: ESP32 Dev Module, FQBN `esp32:esp32:esp32`.
- ESP32 Arduino core: 3.3.8 used for the local compile.
- ArduinoJson 6.21.6 and PubSubClient 2.8.
- `WiFiClientSecure` is supplied by the ESP32 core.

## Wiring (preserved)

| Signal | ESP32 |
|---|---:|
| HLW8110 TX to UART2 RX | GPIO16 |
| HLW8110 RX to UART2 TX | GPIO17 |
| HLW8110 UART | 9600 baud, SERIAL_8E1 |
| Relay module input | GPIO4 |

Use the supply voltage required by the exact meter/relay modules and retain appropriate isolation and mains protection. The HLW8110 parser and calibration are unchanged.

## TLS configuration

The sketch uses `WiFiClientSecure::setCACert()` and `PubSubClient`. It does not disable certificate checks. In local `secrets.h`, configure the broker host and TLS port shown by the EMQX deployment, a unique device username/password, and the broker CA PEM. MQTT remains disabled until enabled explicitly. Do not use `broker.emqx.io` or anonymous authentication for production.

The stable identity is `esp32-hlw8110-185e64`; the topic prefix is `uge/smart-energy/esp32-hlw8110-185e64`. Device identity does not depend on Wi-Fi SSID or private IP. The MQTT client ID currently includes the stable device ID plus the ESP32 MAC suffix; bind that client ID to the device identity in broker policy when supported.

The MQTT connection keeps its Last Will on `status`, subscribes to `command`, publishes telemetry/availability/relay output/acknowledgment/events, and reconnects with exponential backoff. Commands require a synchronized device clock, ID, and an expiry within 30 seconds. Message payload schemas and ACLs are documented in the repository README.

## Build

```powershell
arduino-cli core install esp32:esp32@3.3.8
arduino-cli lib install "PubSubClient@2.8"
arduino-cli lib install "ArduinoJson@6.21.6"
Copy-Item secrets.example.h secrets.h
arduino-cli compile --fqbn esp32:esp32:esp32 .
```

The example secrets use placeholders and have MQTT disabled. A successful compile does not verify a broker, CA chain, ACL, hardware wiring, or relay behavior. Do not flash as part of CI or software validation.

## Safety

The example preserves `RELAY_ACTIVE_LOW = true` and `RELAY_POLARITY_VERIFIED = false`. The firmware refuses relay ON while the polarity safety gate is false. Keep it false until the relay has been verified with isolated hardware and safe test conditions. MQTT acknowledgment and relay-state messages report firmware output state; they do not sense physical contact position. Energy counter reset remains local HTTP-only.
