# Smart Energy Monitoring and Management System

![React](https://img.shields.io/badge/React-19-087ea4)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6)
![Vite](https://img.shields.io/badge/Vite-646cff)
![Express](https://img.shields.io/badge/Express-000000)
![ESP32](https://img.shields.io/badge/ESP32-embedded-blue)
![HLW8110](https://img.shields.io/badge/HLW8110-metering-blue)

A smart electrical-monitoring dashboard for ESP32, HLW8110 metering, and relay-controlled loads. The system presents live or simulated voltage, current, power, energy, power factor, frequency, alarm, analytics, and load-control data.

**Main components:** ESP32 + HLW8110 + 2-channel relay module + C10 miniature circuit breaker + monitored AC load.

## Table of Contents

- [Project Overview](#project-overview)
- [Operating Modes](#operating-modes)
- [Implemented Features](#implemented-features)
- [System Architecture](#system-architecture)
- [Hardware and Wiring](#hardware-and-wiring)
- [Communication Architecture](#communication-architecture)
- [API Reference](#api-reference)
- [Software Structure](#software-structure)
- [Installation](#installation)
- [Configuration](#configuration)
- [Dashboard Use](#dashboard-use)
- [Screenshots and Evidence](#screenshots-and-evidence)
- [Testing and Validation](#testing-and-validation)
- [Troubleshooting](#troubleshooting)
- [Security and Electrical Safety](#security-and-electrical-safety)
- [Limitations and Roadmap](#limitations-and-roadmap)

## Project Overview

The project combines an embedded electrical measurement node with a browser dashboard. The ESP32 is responsible for Wi-Fi connectivity and relay control; the HLW8110 provides electrical measurements through UART; and the dashboard provides monitoring, history, threshold alarms, cost estimates, CSV reports, and optional MQTT support.

### Measured and calculated values

| Value | Unit | API field |
|---|---:|---|
| RMS voltage | V | `voltage` |
| RMS current | A | `current` |
| Active power | W | `power` |
| Apparent power | VA | `apparent_power` |
| Power factor | 0-1 | `power_factor` |
| Frequency | Hz | `frequency` |
| Accumulated energy | kWh | `total_kwh` |
| Today's energy | kWh | `today_kwh` |
| Firmware cost value | currency value | `cost` |

The live REST contract also reports `linked`, `mains_on`, `relay`, `ai_ready`, and `ml_count`. A `linked` value of `false` means that the ESP32 cannot establish the expected HLW8110 link.

## Operating Modes

### Live mode

Live mode requests `/api/status` from an ESP32 over HTTP REST or connects to an MQTT WebSocket broker:

- REST polling interval: configurable, minimum 500 ms in visible dashboards.
- MQTT: optional browser MQTT adapter and broker configuration.
- Dashboard measurements are accepted only after firmware JSON validation.
- Communications failures produce explicit status and remediation details instead of displaying fabricated zero readings.

### Demo mode

Demo mode generates local simulated telemetry. It includes nominal operation and fault scenarios for:

- High load
- HLW8110 link loss
- API disconnection
- Mains outage
- Learning reset

Demo data is explicitly identified in the interface and evidence package. It must not be treated as a physical meter reading or hardware validation.

## Implemented Features

- Real-time voltage, current, active power, apparent power, frequency, power factor, and energy values.
- Circular browser history with configurable retention.
- Power, voltage, and current charts.
- Configurable dashboard tariff and EGP, USD, or EUR display.
- CSV export containing telemetry and acknowledged/unacknowledged threshold alerts.
- Relay ON/OFF commands with REST or MQTT verification behavior.
- Configurable over-voltage, over-current, over-power, and low-power-factor alerts.
- Alert acknowledgment and history.
- Browser and server-side persistence for history, alerts, and non-secret settings.
- HTTP REST same-origin reverse proxy for LAN ESP32 deployments.
- MQTT adapter for a browser WebSocket broker, with topics and payload contracts prepared by the dashboard.
- Firmware Z-Score status presentation from `ai_ready` and `ml_count`.

`/api/status` and other ESP32 firmware are not included in this repository. The dashboard implements their documented client contract but cannot be used to verify actual HLW8110 firmware behavior without the firmware source or a running ESP32.

## System Architecture

### Complete system architecture

```mermaid
flowchart LR
    M[AC Mains] --> CB[C10 MCB]
    CB --> H[HLW8110 Meter]
    L[Connected AC Load] <--> R[Relay Module]
    H -->|UART TX/RX| E[ESP32]
    E -->|GPIO4| R
    R -->|Switched output| L
    E -->|Wi-Fi / HTTP REST Port 80| S[Express Dashboard Server]
    E -. optional planned MQTT .-> B[MQTT Broker]
    B -. optional WebSocket link .-> S
    S --> D[React Dashboard]
    D -->|Relay command and telemetry| S
```

The MQTT path is implemented as a browser/dashboard adapter only. It is not a confirmed ESP32 firmware implementation in this repository.

### Data flow

```mermaid
flowchart LR
    A[Electrical load] --> B[HLW8110]
    B --> C[ESP32 Serial2]
    C --> D[ESP32 processing]
    D --> E{Communication}
    E -->|Implemented| F[HTTP REST /api/status]
    E -.->|Prepared adapter| G[MQTT telemetry]
    F --> H[Express/Vite dashboard]
    G --> H
    H --> I[Charts, alarms, CSV, and cost analytics]
```

### Relay control flow

```mermaid
sequenceDiagram
    participant U as User
    participant D as Dashboard
    participant E as ESP32
    participant R as Relay

    U->>D: Request ON or OFF
    alt HTTP REST
        D->>E: GET /relay?state=on|off
        E->>R: Set GPIO4
        E-->>D: {relay: true|false}
        D->>E: GET /api/status
        E-->>D: Firmware relay state
    else MQTT planned/adapter
        D->>E: Publish relay/set
        E->>R: Set GPIO4
        E-->>D: Publish relay/state or telemetry
    end
```

### Anomaly detection flow

```mermaid
flowchart TD
    A[ESP32 electrical samples] --> B[Rolling voltage history]
    A --> C[Rolling current history]
    A --> D[Rolling power history]
    B --> E[Mean and standard deviation]
    C --> E
    D --> E
    E --> F[Z-Score evaluation]
    F -->|Z greater than 2.5| G[Anomaly detected]
    F -->|Severity greater than 3.0| H[Relay OFF while ON]
```

The ESP32 does not expose individual Z-Score values or anomaly-event history in `/api/status`. The dashboard presents only `ai_ready` and `ml_count` and does not fabricate detailed anomaly records.

## Hardware and Wiring

### Components

| Component | Function |
|---|---|
| ESP32 | Controller, Wi-Fi client or access point, HTTP REST server, UART and GPIO control |
| HLW8110 | AC voltage, current, power, energy, power-factor, and frequency measurement |
| 2-channel relay module | GPIO-controlled switching of the connected load |
| C10 MCB | Physical overcurrent protection; not remotely controlled |
| AC load | Test or application load, for example an AC lamp |
| Power supply | Low-voltage supply for ESP32, metering, and relay modules |

### Exact repository wiring

| Module | Module pin | ESP32 pin | Configuration |
|---|---|---|---|
| HLW8110 | TX | GPIO16 / RX2 | Serial2 |
| HLW8110 | RX | GPIO17 / TX2 | Serial2 |
| HLW8110 | VCC | 5V | Module supply |
| HLW8110 | GND | GND | Common ground |
| Relay | IN | GPIO4 | Digital output |
| Relay | VCC | 5V | Coil supply |
| Relay | GND | GND | Common ground |
| C10 MCB | AC line | Not connected to GPIO | Passive physical protection |

Serial2 settings are **9600 baud, 8 data bits, even parity, 1 stop bit (`8E1`)**.

The relay provides normal switching control. The C10 MCB provides electrical overcurrent protection and must be treated as an independent physical safety component.

## Communication Architecture

### HLW8110 UART

The repository documents the HLW8110 communication as proprietary binary UART register communication over Serial2. It does **not** implement or claim standard Modbus RTU:

- No Modbus RTU slave address
- No standard Modbus function codes
- No Modbus CRC-16 framing
- No Modbus device implementation is present

The assignment's original PZEM-004T reference is not used. HLW8110 is the actual documented implementation.

### HTTP REST

HTTP REST is the primary implemented network protocol described by the dashboard.

| Method | ESP32 path | Purpose | Authentication |
|---|---|---|---|
| `GET` | `/api/status` | Read telemetry and device state | Firmware password/session cookie when protected |
| `GET` | `/relay?state=on` | Turn relay ON | Firmware password/session cookie |
| `GET` | `/relay?state=off` | Turn relay OFF | Firmware password/session cookie |
| `GET` | `/reset-energy` | Reset firmware energy counters | Firmware password/session cookie |
| `POST` | `/login` | Establish firmware session cookie | Form field `password` |

The ESP32 firmware source is not supplied in this repository, so Wi-Fi fallback behavior and firmware authentication details cannot be verified beyond the dashboard contract.

### MQTT

MQTT is currently a **browser/dashboard adapter and integration specification**, not an implemented ESP32 function in the repository.

Default topic prefix:

```text
smartsystems/esp32
```

| Topic | Direction | Payload |
|---|---|---|
| `smartsystems/esp32/telemetry` | ESP32 to dashboard | `/api/status`-compatible JSON |
| `smartsystems/esp32/relay/set` | Dashboard to ESP32 | `{"state":"ON","relay":true}` or `{"state":"OFF","relay":false}` |
| `smartsystems/esp32/relay/state` | ESP32 to dashboard | `{"relay":true}` or `{"relay":false}` |
| `smartsystems/esp32/energy/reset` | Dashboard to ESP32 | `{"action":"reset"}` |
| `smartsystems/esp32/status` | ESP32 to dashboard | Availability payload, not parsed as telemetry |

The browser MQTT client requires `ws://` or `wss://`. A standard TCP `mqtt://` broker URL is not directly usable in the browser.

## API Reference

### ESP32 telemetry response

Illustrative example:

```json
{
  "linked": true,
  "mains_on": true,
  "voltage": 220.50,
  "current": 1.250,
  "power": 275.60,
  "frequency": 50.00,
  "power_factor": 0.95,
  "apparent_power": 290.10,
  "relay": true,
  "ai_ready": true,
  "ml_count": 45,
  "total_kwh": 2.450,
  "today_kwh": 0.630,
  "cost": 3.675
}
```

Every field is required and validated by `parseEsp32Status`. Unexpected types, missing fields, or non-finite numbers reject the payload.

### ESP32 relay response

```json
{"relay": true}
```

### ESP32 reset response

```json
{"status":"ok"}
```

After a relay command, the dashboard requires a subsequent `/api/status` request to confirm the firmware-reported relay state for HTTP REST.

### Express server API

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Proxy/MQTT configuration summary |
| `GET` | `/api/esp32-proxy-check` | Probe `/api/status` through `ESP32_PROXY_TARGET` |
| `GET` | `/api/storage/state` | Read persisted history, alerts, and settings |
| `POST` | `/api/storage/history` | Append a telemetry sample |
| `DELETE` | `/api/storage/history` | Clear telemetry history |
| `PUT` | `/api/storage/alerts` | Persist alert history |
| `PUT` | `/api/storage/settings` | Persist sanitized non-secret settings |
| `ALL` | `/api/esp32-proxy/api/status` | Same-origin proxy for ESP32 status |
| `ALL` | `/api/esp32-proxy/relay` | Same-origin proxy for relay commands |
| `ALL` | `/api/esp32-proxy/reset-energy` | Same-origin proxy for energy reset |
| `ALL` | `/api/esp32-proxy/login` | Same-origin proxy for ESP32 login |

The trusted proxy allows only the four ESP32 paths in the allowlist above.

## Software Structure

```text
.
├── src/
│   ├── components/       # Dashboard, charts, hardware, status, and relay UI
│   ├── hooks/            # Live/demo telemetry, polling, MQTT, storage, and commands
│   ├── pages/            # Overview, monitoring, analytics, alarms, reports, settings
│   ├── services/         # REST, MQTT, demo, history, and alert integrations
│   ├── types/            # Telemetry, configuration, device, and alarm contracts
│   ├── utils/            # Validation, calculations, CSV, and unit tests
│   ├── App.tsx
│   └── main.tsx
├── artifacts/
│   └── assignment-evidence/
├── data/
│   └── energy-store.json
├── Pic/
├── server.ts             # Express API, proxy, persistence, Vite middleware
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md
```

Technology stack:

- React 19
- TypeScript
- Vite 8
- Tailwind CSS 4
- Recharts
- Express 4
- MQTT.js
- Lucide React
- Browser Local Storage
- Node.js JSON file persistence

## Installation

### Prerequisites

- Node.js 20 or newer
- npm
- A browser
- Optional: physical ESP32 with compatible HLW8110 firmware
- Optional: MQTT broker with WebSocket support

### Dashboard setup

```powershell
cd "D:\Smart Energy Monitoring Management System"
npm install
npm run dev
```

Open `http://localhost:3000`.

Production build:

```powershell
npm run build
npx tsx server.ts
```

For production mode on Windows PowerShell:

```powershell
$env:NODE_ENV = "production"
npm run build
npx tsx server.ts
Remove-Variable NODE_ENV -ErrorAction SilentlyContinue
```

The server listens on `0.0.0.0:3000` by default. Set `PORT` to change it:

```powershell
$env:PORT = "3000"
npx tsx server.ts
```

### Firmware setup

No Arduino or PlatformIO firmware source is included. Before live operation, a compatible firmware must provide:

- HLW8110 Serial2 communication at 9600 baud, `8E1`
- GPIO4 relay control
- `/api/status`, `/relay`, `/reset-energy`, and optional `/login`
- JSON fields listed in [API Reference](#api-reference)

Use the board's official ESP32 package, configured serial port, and firmware serial monitor. Do not expose real passwords in firmware sources committed to GitHub.

### Hardware preparation

1. Disconnect mains power.
2. Connect ESP32 GPIO16, GPIO17, GPIO4, 5V, and GND exactly as listed.
3. Place the C10 MCB in the protected mains path.
4. Use a relay rated for the load voltage and current.
5. Enclose mains wiring and isolate it from low-voltage wiring.
6. Have qualified electrical personnel inspect high-voltage connections.
7. Apply power only after continuity and polarity checks.
8. Start with a low-power test load and a calibrated instrument.

## Configuration

Environment variables in `.env.example`:

| Variable | Purpose | Required |
|---|---|---|
| `ESP32_PROXY_TARGET` | Express-side ESP32 base URL | No |
| `MQTT_BROKER_URL` | Server configuration status field | No |
| `GEMINI_API_KEY` | Optional AI Studio integration | No for core dashboard |
| `APP_URL` | Optional AI Studio app URL | No for core dashboard |
| `PORT` | Express listening port | No |

Copy and customize:

```powershell
Copy-Item .env.example .env
```

Do not commit `.env` or real credentials.

### Dashboard settings

| Setting | Default | Purpose |
|---|---:|---|
| ESP32 base URL | empty | Direct ESP32 HTTP endpoint |
| Communication protocol | `rest` | REST or MQTT adapter |
| Connection timeout | 4000 ms | REST and MQTT feedback timeout |
| Polling interval | 1000 ms | Live/demo polling |
| MQTT topic prefix | `smartsystems/esp32` | MQTT namespace |
| MQTT reconnect period | 3000 ms | Browser reconnect interval |
| Dashboard tariff | 1.5 | Independent tariff calculation |
| Retention | 24 hours | Browser/server history window |
| Max history points | 3600 | Circular history limit |
| Max voltage alarm | 245 V | Dashboard threshold |
| Max current alarm | 12 A | Dashboard threshold |
| Max power alarm | 2500 W | Dashboard threshold |
| Minimum power factor | 0.75 | Dashboard threshold |

Firmware constants used by the dashboard contract:

- Mains threshold: 40 V
- Firmware tariff: 1.5 EGP/kWh
- Learning samples: 30
- Rolling buffer: 100 samples
- Z-Score threshold: 2.5
- Severe threshold: 3.0

## Dashboard Use

1. Open the dashboard and select **Demo** for simulated operation.
2. Set the ESP32 base URL and select **Live** for direct LAN access.
3. Enable **Use Server-Side REST Proxy** when the Express server can reach ESP32.
4. Authenticate through **ESP32 Cookie Login** if firmware authentication is enabled.
5. Use **Device Management** to inspect REST, MQTT, and relay status.
6. Configure alarms in **Settings** or **Alarm Management**.
7. Export telemetry and alerts from Reports or Settings.

Relay activity is inferred from current and power measurements. It does not prove physical relay contact closure. Independent auxiliary relay-feedback hardware would be required for physical confirmation.

## Screenshots and Evidence

All evidence images are application screenshots in DEMO or hardware-verification states.

### Dashboard and monitoring

![Dashboard overview](artifacts/assignment-evidence/E01_Dashboard_Overview.png)

**Dashboard overview — actual UI, simulated telemetry.**

![Real-time monitoring](artifacts/assignment-evidence/E02_Real_Time_Monitoring.png)

**Real-time monitoring — actual UI, simulated telemetry.**

![Historical power](artifacts/assignment-evidence/E03_Historical_Power.png)

**Historical power — actual UI, simulated telemetry.**

### Analytics and alarms

![Energy analytics](artifacts/assignment-evidence/E04_Energy_Analytics.png)

**Energy analytics — actual UI, configured/simulated data.**

![Cost calculation](artifacts/assignment-evidence/E05_Electricity_Cost.png)

**Electricity cost — actual UI, configured tariff.**

![Alarm configuration](artifacts/assignment-evidence/E06_Alarm_Configuration.png)

**Alarm threshold configuration.**

![Alarm history](artifacts/assignment-evidence/E07_Alarm_History.png)

**Alarm history — simulated telemetry.**

### Control and architecture

![Relay ON](artifacts/assignment-evidence/E08A_Relay_ON.png)

**Relay ON evidence — simulated relay command.**

![Relay OFF](artifacts/assignment-evidence/E08B_Relay_OFF.png)

**Relay OFF evidence — simulated relay command.**

![Hardware architecture](artifacts/assignment-evidence/E10_Hardware_Architecture.png)

**Hardware architecture — hardware verification required.**

![Communication architecture](artifacts/assignment-evidence/E13_Communication_Architecture.png)

**Communication architecture — HTTP REST verified in software; MQTT not configured in supplied firmware.**

Additional evidence is indexed in [Evidence_Index.md](artifacts/assignment-evidence/Evidence_Index.md).

## Testing and Validation

### Available validation

```powershell
npm run lint
npm run build
npx tsx --test src/utils/telemetryLogic.test.ts
```

The unit test suite covers:

- Firmware status schema validation
- Relay and reset response validation
- Metric formatting
- Load activity inference
- Tariff calculations
- Circular telemetry retention
- Dashboard threshold evaluation
- CSV/report generation
- MQTT topic construction
- Private LAN URL and proxy target validation

### Verification status

| Item | Status |
|---|---|
| React/Express build | Implemented; verify with `npm run lint` and `npm run build` |
| Unit tests | Implemented as `telemetryLogic.test.ts` |
| Demo telemetry | Implemented and browser-tested |
| REST client contract | Implemented in TypeScript |
| Live ESP32 LAN HTTP test | Not verified from this repository |
| HLW8110 UART metrology | Hardware verification required |
| GPIO4 relay switching | Hardware verification required |
| C10 MCB trip behavior | Bench verification required |
| MQTT broker integration | Adapter implemented; ESP32 firmware not supplied |
| Z-Score severe relay cutoff | Firmware/hardware verification required |
| Persistent server storage | Implemented in `data/energy-store.json` |

No test should claim physical calibration, relay feedback, or electrical protection unless it is performed with calibrated instruments and a controlled bench setup.

## Troubleshooting

| Problem | Possible cause | Recommended action |
|---|---|---|
| ESP32 not reachable | Wrong IP/hostname, Wi-Fi issue, or device offline | Verify ESP32 Wi-Fi, port 80, and base URL |
| Private LAN IP fails from hosted server | Hosted backend cannot route to private LAN | Run server on the LAN or use a private tunnel/VPN |
| Browser CORS or mixed-content error | Cross-origin HTTP blocked from HTTPS page | Use same-origin proxy or same-origin HTTP deployment |
| Authentication required | Firmware login cookie missing | Use ESP32 Cookie Login; enter password locally |
| HLW8110 readings invalid | TX/RX reversed, wrong baud/parity, or unpowered meter | Check GPIO16/GPIO17, 9600 8E1, VCC/GND |
| `linked=false` | Meter communication unavailable | Check UART wiring and HLW8110 supply |
| Relay command unconfirmed | Relay did not report requested state | Recheck `/api/status`, GPIO4, relay, and firmware |
| MQTT stays disconnected | Broker URL is not WebSocket enabled | Use `ws://` or `wss://`; deploy MQTT-over-WebSocket |
| Missing dependencies | `npm install` not completed | Run `npm install` from the repository root |
| `ESP32_PROXY_TARGET` not working | Target is private and backend is remote | Run the server on the ESP32 LAN |
| Invalid JSON | Firmware schema mismatch | Return all fields in the documented contract |

## Security and Electrical Safety

- Never hardcode real Wi-Fi passwords, firmware passwords, API secrets, or broker credentials.
- Keep `.env` files out of Git.
- The dashboard never persists ESP32 password fields in server storage.
- HTTP firmware authentication is not equivalent to modern encrypted credential and transport protection.
- Use HTTPS and authentication for any remotely reachable dashboard.
- MQTT brokers should use TLS, unique credentials, least-privilege topic ACLs, and broker-side access control.
- The C10 MCB is required protection but does not replace professional enclosure, earthing, fusing, isolation, and qualified inspection.
- Do not connect GPIO or USB equipment to mains voltage.
- Use isolated measurement and low-voltage test equipment.
- Relay contacts must be rated for the load; do not exceed relay or supply ratings.
- This demonstration is not a certified industrial protection system.

## Limitations and Roadmap

### Verified limitations

- ESP32 firmware source is absent from the repository.
- Physical HLW8110 readings and calibration are not demonstrated in this repository.
- Circuit-breaker and relay-switching behavior require physical bench verification.
- No auxiliary relay contact sensor confirms mechanical or electrical load switching.
- MQTT is an optional dashboard adapter; the supplied ESP32 firmware contract does not provide MQTT.
- Modbus RTU is not implemented for HLW8110.
- Historical storage is browser/server JSON-based, not an external database.
- Server retention is limited to 3600 stored telemetry samples.
- Telegram notifications are Serial-only stubs, not live message delivery.

### Future work

- Add ESP32 firmware source and build instructions.
- Add calibrated HLW8110 test evidence.
- Add independent relay feedback GPIO.
- Add MQTT firmware publisher/subscriber implementation.
- Evaluate and document Modbus RTU only if standard firmware support is added.
- Replace JSON history storage with a database for long-term analytics.
- Add automated end-to-end and hardware-in-the-loop tests.
- Add HTTPS/TLS and role-based dashboard authentication.
- Store MQTT credentials in a secure backend rather than browser settings.
- Extend alarm history with firmware anomaly event IDs and Z-Score values.

---

Evidence and status details: [Assignment Evidence Index](artifacts/assignment-evidence/Evidence_Index.md).
