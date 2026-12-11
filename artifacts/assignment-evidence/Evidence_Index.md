# Smart Energy Monitoring & Management - Assignment Evidence Index

- Generated: 2026-11-30T15:01:09.368Z
- Capture viewport: 1600 x 1000
- Captured screenshots: 14 / 14
- Mode: DEMO MODE (simulated telemetry)

| Evidence ID | Filename | Description | Assignment Reference | Data Source | Capture Status |
| --- | --- | --- | --- | --- | --- |
| E01 | `E01_Dashboard_Overview.png` | Dashboard Overview | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E02 | `E02_Real_Time_Monitoring.png` | Real-Time Measurements | Task 01 and Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E03 | `E03_Historical_Power.png` | Historical Power Chart | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E04 | `E04_Energy_Analytics.png` | Energy Analytics | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E05 | `E05_Electricity_Cost.png` | Electricity Cost | Task 03 | Actual application UI; Configured application data | CAPTURED |
| E06 | `E06_Alarm_Configuration.png` | Alarm Configuration | Task 03 | Actual application UI; Configured application data | CAPTURED |
| E07 | `E07_Alarm_History.png` | Alarm History | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E08A | `E08A_Relay_ON.png` | Relay ON | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E08B | `E08B_Relay_OFF.png` | Relay OFF | Task 03 | Actual application UI; Simulated application data | CAPTURED |
| E09 | `E09_Device_Connectivity.png` | Device Connectivity | Task 02 and Task 03 | Actual application UI; Hardware verification required | CAPTURED |
| E10 | `E10_Hardware_Architecture.png` | Hardware Architecture | Task 01 | Actual application UI; Hardware verification required | CAPTURED |
| E11 | `E11_Anomaly_Detection.png` | Anomaly Detection | Additional evidence | Actual application UI; Firmware feature / hardware verification required | CAPTURED |
| E12 | `E12_Load_Conditions.png` | Different Load Conditions | Task 01 | Actual application UI; Simulated application data | CAPTURED |
| E13 | `E13_Communication_Architecture.png` | Communication Architecture | Task 02 | Actual application UI; Firmware feature unavailable | CAPTURED |

## Remaining Hardware / Firmware Gaps

- Physical HLW8110 metrology and load calibration requires a wired ESP32 and calibrated instruments.
- GPIO4 relay and circuit-breaker physical behavior require bench verification and auxiliary feedback.
- Live ESP32 LAN/HTTP REST testing requires network routing to the physical device.
- MQTT is not implemented in the supplied firmware and remains Not Configured.
- Modbus RTU is not implemented by the current HLW8110 communication path.
- Physical severe Z-Score relay cutoff testing requires a powered live load and firmware logging.
