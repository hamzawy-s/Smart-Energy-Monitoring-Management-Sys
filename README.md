# Smart Energy Monitoring System

React/Vite dashboard and ESP32/HLW8110 firmware. The dashboard receives measurements through MQTT over secure WebSockets; the ESP32 starts outbound MQTT over TLS connections. The embedded HTTP server is for trusted local diagnostics only.

## Architecture

    GitHub main/feature branch -> GitHub Actions (lint, tests, build)
      -> Cloudflare Pages (static dist) -> pages.dev / future custom domain
      -> MQTT over WSS -> EMQX Cloud
    ESP32 + HLW8110 -> outbound MQTT over TLS -> EMQX Cloud
    ESP32 local HTTP diagnostics -> trusted local network only

The dashboard does not need the ESP32 private IP. The firmware does not host the cloud dashboard, and no port forwarding to the device is required.

## Device and MQTT contract

- Device ID: esp32-hlw8110-185e64
- Topic prefix: uge/smart-energy/esp32-hlw8110-185e64/
- Device publishes telemetry/status/relay/state/command/ack/events, subscribes to command. Dashboard subscribes to all device output topics and publishes only command.

| Topic suffix | Direction | Payload fields |
|---|---|---|
| telemetry | Device to dashboard | message_type=telemetry, device_id, linked, mains_on, voltage, current, power, apparent_power, energy, total_kwh, today_kwh, cost, cost_per_kwh, power_factor, frequency, relay_state, relay, ai_ready, ml_count, wifi_connected, mqtt_connected, timestamp_ms |
| status | Device to dashboard | device_id, status (online/offline), wifi_connected, meter_linked, mains_on, relay_state, mqtt_connected, timestamp_ms; offline is MQTT Last Will |
| relay/state | Device to dashboard | device_id, relay_state, relay_pin, state_source=firmware_output, command_source, timestamp_ms |
| command | Dashboard to device | device_id, command (ON/OFF), command_id, issued_at_ms, expires_at_ms |
| command/ack | Device to dashboard | device_id, command, optional command_id, accepted, relay_state, state_source, reason, timestamp_ms |
| events | Device to dashboard | device_id, event, message, timestamp_ms |

Each message has its own schema; telemetry fields are not assumed on status, relay, acknowledgment, or event messages. Dashboard telemetry validation rejects malformed measurements and mismatched device IDs. Browser receive time is retained; after 30 seconds without MQTT telemetry, readings remain visible as stale and device availability is no longer shown online.

Energy reset remains an HTTP-only local firmware operation. There is no MQTT reset topic. Relay feedback reports firmware output state, not physical relay contacts. The firmware safety gate remains false in the template; relay ON stays disabled until physical polarity is verified.

## EMQX setup

The current EMQX Cloud Serverless tier offers a monthly free quota with a zero spend limit. Official docs list MQTT/TLS on port 8883 and WSS on port 8084. It supports password authentication and default topic authorization, but not JWT authentication or extended authorization. Dedicated Flex supports JWT, with paid hourly billing after trial. No broker has been provisioned for this project. Use the actual host and WebSocket endpoint/path shown in the deployment console. Do not use broker.emqx.io for production. See [EMQX plan authentication support](https://docs.emqx.com/en/cloud/latest/deployments/auth_overview.html), [Serverless ports](https://docs.emqx.com/en/cloud/latest/deployments/port_guide_serverless.html), [authorization support](https://docs.emqx.com/en/cloud/latest/deployments/authz_overview.html), and [Serverless quota and spend limits](https://docs.emqx.com/en/cloud/latest/price/pricing.html).

Start with Serverless only if separate password identities plus built-in per-client topic rules meet your needs. Set the spend limit to zero to prevent charges beyond free quota. Create unique device and dashboard users. Configure ACLs and deny all other topics. If you require short-lived dashboard JWTs or extended authorization, choose a plan that explicitly supports those features and configure Cloudflare Access before enabling relay control.

Device identity:
- Client ID should be bound to the stable device identity where supported.
- Publish: uge/smart-energy/esp32-hlw8110-185e64/telemetry
- Publish: uge/smart-energy/esp32-hlw8110-185e64/status
- Publish: uge/smart-energy/esp32-hlw8110-185e64/relay/state
- Publish: uge/smart-energy/esp32-hlw8110-185e64/command/ack
- Publish: uge/smart-energy/esp32-hlw8110-185e64/events
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/command
- Deny all unrelated topics.

Dashboard identity:
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/telemetry
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/status
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/relay/state
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/command/ack
- Subscribe: uge/smart-energy/esp32-hlw8110-185e64/events
- Publish: uge/smart-energy/esp32-hlw8110-185e64/command
- Deny all unrelated topics.

The dashboard gives commands a 15-second expiry. Firmware requires a synchronized clock, command ID, and expiry window (maximum 30 seconds); stale commands are rejected before relay handling.

Verify endpoint, TLS/WSS listeners, ACL behavior, and client ID restrictions in EMQX or MQTTX before enabling relay use. Never use EMQX management credentials as MQTT client credentials.

## Local development

Requirements: Node.js 22+, npm, Arduino CLI, ESP32 Arduino core, PubSubClient 2.8, ArduinoJson 6.21.6.

    npm ci
    npm run dev

npm run dev starts the existing Express/Vite local server. Express storage and optional LAN proxy APIs remain for local development. Cloudflare Pages serves static Vite assets and does not run Express. Cloud dashboard history, alerts, and settings use browser localStorage, so they persist per browser and do not synchronize across browsers. MQTT username and password are kept in JavaScript memory and cleared on reload. Never save MQTT credentials in settings, history, Vite environment variables, or a public build.

Settings accepts the broker-provided WSS endpoint/path, dashboard identity, and topic prefix. Use wss:// for cloud. ws://localhost is accepted for isolated local broker testing; relay actuation still requires WSS. A connected broker confirms it accepted credentials, but verify ACLs separately by testing permitted and denied topic access.

## Firmware

Source: firmware/esp32-hlw8110/esp32-hlw8110.ino. Copy secrets.example.h to secrets.h beside the sketch and fill it locally. secrets.h is ignored by Git.

- Board: ESP32 Dev Module (FQBN esp32:esp32:esp32); core 3.3.8 used for local compile.
- Libraries: PubSubClient 2.8 and ArduinoJson 6.21.6. WiFiClientSecure is included with the ESP32 core.
- MQTT is disabled until configured. Set the EMQX host, verified TLS port, unique device credentials, and broker CA PEM downloaded from deployment overview.
- Preserve UART RX2 GPIO16, TX2 GPIO17, 9600 baud, SERIAL_8E1, relay GPIO4, RELAY_ACTIVE_LOW=true and RELAY_POLARITY_VERIFIED=false.
- Reconnect uses exponential delay from 5 seconds to 120 seconds. MQTT Last Will publishes offline availability.
- Never replace certificate verification with setInsecure().

Compile without hardware using placeholders:

    arduino-cli core install esp32:esp32@3.3.8
    arduino-cli lib install "PubSubClient@2.8"
    arduino-cli lib install "ArduinoJson@6.21.6"
    Copy-Item firmware/esp32-hlw8110/secrets.example.h firmware/esp32-hlw8110/secrets.h
    arduino-cli compile --fqbn esp32:esp32:esp32 firmware/esp32-hlw8110

The example MQTT configuration is disabled and its placeholder CA cannot authenticate to a real broker. Compilation does not verify connectivity, certificates, ACLs, relay behavior, or wiring. Do not flash during these checks.

## Cloudflare Pages

Pages settings: framework preset Vite, root /, build command npm run build, output dist, with main selected as the production branch. public/_redirects enables SPA fallback. The workflow runs npm ci, lint, tests, build, and placeholder firmware compile before deploy. Pushes to main deploy production; the feature branch and PRs to main deploy previews when secrets exist. Missing Cloudflare secrets skip deployment after validation. See [Cloudflare Pages Git integration and project settings](https://developers.cloudflare.com/pages/get-started/git-integration/).

Set repository Actions secrets:
- CLOUDFLARE_API_TOKEN (Pages edit permission)
- CLOUDFLARE_ACCOUNT_ID
- CLOUDFLARE_PAGES_PROJECT_NAME

Create/import the Pages project in the Cloudflare dashboard before the first workflow deployment, set main as the production branch, then add the project name/account/token as GitHub secrets. Workflow files contain no secret values. No Pages project or deployment URL is currently verified.

Set up Cloudflare Access before production relay control. Restrict the dashboard to the owner's identity and include preview hosts. This repository does not verify an Access JWT or issue broker JWTs. Without Access, the dashboard is public; session-only MQTT credentials do not protect page access.

For a future custom domain, add it in Pages > Custom domains and let Cloudflare provision HTTPS. Use the CNAME target shown by Cloudflare for a subdomain. An apex domain requires the zone to use Cloudflare nameservers. See [Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/). Keep the pages.dev URL. No domain has been supplied or connected.

## Safety and storage

- Do not expose ESP32 HTTP port 80 publicly or configure router port forwarding.
- No relay commands or energy resets are part of validation.
- Relay ON remains blocked by firmware until polarity is physically verified.
- Browser data is local to each browser profile; clearing history affects only that browser.
- MQTT credentials are transient memory-only UI state, never bundled into Vite assets or saved to the server store.
- Keep .env, secrets.h, CA/private keys, Cloudflare tokens, broker passwords, logs, build output, and local history out of Git.

## Verification status

Implemented in code: firmware TLS client and certificate validation, stable identity/topic defaults, WSS dashboard transport, memory-only dashboard credentials, per-browser cloud persistence, and Pages validation/deployment workflow.

Tested in software: npm run lint passed; npm test passed 11/11; npm run build passed; placeholder ESP32 build passed with core 3.3.8 (1,085,114 bytes flash, 82%; 49,468 bytes static RAM, 15%). No live broker, ACL, Cloudflare deployment, or physical-device test was possible because those accounts/endpoints are not configured here.

Verified on hardware: not verified. No physical ESP32 was flashed or contacted.

Account owner setup still required: create/configure EMQX deployment and identities/ACLs; add Cloudflare Pages Actions secrets; deploy and verify its URL; configure Access; connect a registered domain if desired; copy the actual deployment CA and endpoint into local firmware secrets; upload firmware after isolated relay polarity verification.

## Checks

    npm run lint
    npm test
    npm run build
