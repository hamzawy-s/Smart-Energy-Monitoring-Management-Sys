import type { AppPageId } from '../types/configuration';
import type { OperatingMode } from '../types/device';
import { FIRMWARE_COST_PER_KWH_EGP } from './telemetryLogic';

export type EvidenceId =
  | 'E01'
  | 'E02'
  | 'E03'
  | 'E04'
  | 'E05'
  | 'E06'
  | 'E07'
  | 'E08'
  | 'E09'
  | 'E10'
  | 'E11'
  | 'E12'
  | 'E13';

export interface EvidenceDefinition {
  id: EvidenceId;
  filename: string;
  title: string;
  assignmentTask: string;
  description: string;
  targetPage: AppPageId;
  requiredItems: string[];
}

export type EvidenceCaptureStatus = 'pending' | 'capturing' | 'captured' | 'failed';

export interface EvidenceCaptureRecord {
  id: EvidenceId;
  status: EvidenceCaptureStatus;
  dataUrl: string | null;
  capturedAt: number | null;
  dataSourceLabel: string;
  mode: OperatingMode | null;
  width: number | null;
  height: number | null;
  error: string | null;
}

export const EVIDENCE_DEFINITIONS: EvidenceDefinition[] = [
  {
    id: 'E01',
    filename: 'E01_Dashboard_Overview.png',
    title: 'Main Dashboard Overview',
    assignmentTask: 'Task 03',
    description:
      'Overall monitoring interface showing project identity, all 8 electrical KPIs, ESP32/HLW8110/Relay statuses, load control, power trend, anomaly readiness, and electricity cost.',
    targetPage: 'overview',
    requiredItems: [
      'Project name (SMART SYSTEMS)',
      'Voltage, Current, Active Power, Apparent Power',
      'Energy Consumption, Today Energy, Power Factor, Frequency',
      'ESP32, HLW8110, and Relay status indicators',
    ],
  },
  {
    id: 'E02',
    filename: 'E02_Real_Time_Monitoring.png',
    title: 'Real-Time Electrical Monitoring',
    assignmentTask: 'Task 01 and Task 03',
    description:
      'Real-time electrical snapshot paired with live time-series waveforms for Active Power, RMS Voltage, and RMS Current with browser reception timestamps.',
    targetPage: 'monitoring',
    requiredItems: [
      'Voltage, Current, Active Power, Energy, PF, Frequency',
      'Dashboard reception timestamps',
      'Real-time monitoring charts',
    ],
  },
  {
    id: 'E03',
    filename: 'E03_Power_Monitoring.png',
    title: 'Historical Power Monitoring',
    assignmentTask: 'Task 03',
    description:
      'Historical Active Power trend view with selectable time-window controls, time axis, power values, and persisted historical sample counts.',
    targetPage: 'monitoring',
    requiredItems: [
      'Historical active power chart with time axis',
      'Power values (W)',
      'Time range selection (5m / 15m / 1h / 24h)',
      'Historical data point count',
    ],
  },
  {
    id: 'E04',
    filename: 'E04_Energy_Analytics.png',
    title: 'Energy Consumption Analytics',
    assignmentTask: 'Task 03',
    description:
      'Daily, weekly, and monthly reconstructed energy consumption breakdown, total accumulated energy, and clear identification of local vs simulated history.',
    targetPage: 'analytics',
    requiredItems: [
      'Daily, weekly, and monthly energy consumption',
      'Total accumulated energy',
      'Energy history bar chart',
      'Local vs simulated data source identification',
    ],
  },
  {
    id: 'E05',
    filename: 'E05_Electricity_Cost.png',
    title: 'Electricity Cost Calculation',
    assignmentTask: 'Task 03',
    description:
      'Configurable tariff calculator in EGP displaying energy consumption, daily/monthly/total estimated costs, and explicit formula Estimated Cost = Energy Consumption × Tariff.',
    targetPage: 'analytics',
    requiredItems: [
      'Configurable electricity tariff and EGP currency',
      'Estimated daily, monthly, and total cost',
      'Formula: Estimated Cost = Energy Consumption × Tariff',
    ],
  },
  {
    id: 'E06',
    filename: 'E06_Alarm_Configuration.png',
    title: 'Alarm Threshold Configuration',
    assignmentTask: 'Task 03',
    description:
      'Dashboard threshold configuration for Max Voltage, Max Current, Max Active Power, and Min Power Factor with explicit Save Configuration action.',
    targetPage: 'alarms',
    requiredItems: [
      'Max voltage, current, power, and min PF inputs',
      'Save Configuration action',
      'Configured alarm level summary',
    ],
  },
  {
    id: 'E07',
    filename: 'E07_Alarm_History.png',
    title: 'Alarm History',
    assignmentTask: 'Task 03',
    description:
      'Dashboard alert log showing alert type, measured value, configured threshold, severity, timestamp, acknowledgment status, and clear DEMO label when offline.',
    targetPage: 'alarms',
    requiredItems: [
      'Alert type, detected measurement, configured threshold',
      'Severity and event timestamp',
      'Acknowledgment state and DEMO source label',
    ],
  },
  {
    id: 'E08',
    filename: 'E08_Remote_Load_Control.png',
    title: 'Remote Load Control',
    assignmentTask: 'Task 03',
    description:
      'GPIO4 Relay switching panel with ON/OFF controls, requested vs firmware-reported state, command execution log covering both ON and OFF scenarios, and transparent physical feedback boundary.',
    targetPage: 'load-control',
    requiredItems: [
      'Connected electrical load measurements',
      'ON/OFF controls, requested vs reported relay state',
      'Both ON and OFF command verification rows',
      'Software-only relay feedback disclaimer',
    ],
  },
  {
    id: 'E09',
    filename: 'E09_Device_Connectivity.png',
    title: 'Device Connectivity',
    assignmentTask: 'Task 02 and Task 03',
    description:
      'ESP32 controller status, HLW8110 Serial2 link state, HTTP REST API diagnostics, server proxy verification, Wi-Fi mode transparency, and latency monitoring.',
    targetPage: 'devices',
    requiredItems: [
      'ESP32 device & HTTP API connection status',
      'HLW8110 UART communication status',
      'Last update timestamp and communication error state',
      'Non-fabricated Wi-Fi operating mode status',
    ],
  },
  {
    id: 'E10',
    filename: 'E10_Hardware_Architecture.png',
    title: 'Hardware Architecture',
    assignmentTask: 'Task 01',
    description:
      'Interactive hardware topology showing HLW8110 (GPIO16 RX2 / GPIO17 TX2, 9600 8E1), ESP32, GPIO4 Relay Module, passive Circuit Breaker, Electrical Load, and Wi-Fi communication paths.',
    targetPage: 'architecture',
    requiredItems: [
      'HLW8110 -> UART (9600 8E1, GPIO16/17) -> ESP32',
      'ESP32 GPIO4 -> Relay Module -> Connected Load',
      'Circuit Breaker electrical protection path (passive)',
      'Distinct Measurement, Load Control, Communication paths',
    ],
  },
  {
    id: 'E11',
    filename: 'E11_Anomaly_Detection.png',
    title: 'Anomaly Detection',
    assignmentTask: 'Additional implementation evidence',
    description:
      'On-device ESP32 statistical Z-Score anomaly engine showing learning progress (30 required), 100-sample rolling buffer, Z > 2.5 detection, severity > 3.0 relay cutoff, and clear non-neural identification.',
    targetPage: 'anomaly-detection',
    requiredItems: [
      'Statistical Z-Score status & learning progress (30 req.)',
      '100-sample buffer capacity',
      'Z-Score > 2.5 and severe > 3.0 relay cutoff',
      'Statistical method notice (not neural network)',
    ],
  },
  {
    id: 'E12',
    filename: 'E12_Load_Testing.png',
    title: 'Electrical Load Testing',
    assignmentTask: 'Task 01',
    description:
      'Three-tier electrical load comparison across Low, Medium, and High scenarios showing V, I, P, PF, Frequency, Energy, comparison bar charts, and explicit simulated test data disclaimer.',
    targetPage: 'devices',
    requiredItems: [
      'Low Load, Medium Load, High Load separated scenarios',
      'V, I, Active Power, PF, Frequency, Energy per scenario',
      'Cross-scenario comparison charts',
      'SIMULATED TEST DATA — NOT REAL HARDWARE MEASUREMENTS label',
    ],
  },
  {
    id: 'E13',
    filename: 'E13_System_Communication.png',
    title: 'System Communication',
    assignmentTask: 'Task 02',
    description:
      'Communication stack overview detailing HLW8110 UART (9600 8E1, not Modbus RTU), ESP32 Wi-Fi + Port 80 HTTP REST API endpoints, /api/status JSON structure, and MQTT NOT CONFIGURED status.',
    targetPage: 'architecture',
    requiredItems: [
      'ESP32 HLW8110 UART & Wi-Fi HTTP REST architecture',
      'REST API endpoints & JSON response structure',
      'MQTT status clearly shown as NOT CONFIGURED',
      'Explicit statement that Modbus RTU is not implemented',
    ],
  },
];

export interface LoadTestScenarioReading {
  id: 'low' | 'medium' | 'high';
  name: string;
  loadDescription: string;
  voltage: number;
  current: number;
  apparentPower: number;
  power: number;
  powerFactor: number;
  frequency: number;
  sampleIntervalHours: number;
  energyKwh: number;
  estimatedCostEgp: number;
  isSimulated: boolean;
}

export function generateSimulatedLoadTestScenarios(
  tariffPerKwh: number,
  durationHours = 1
): LoadTestScenarioReading[] {
  const safeTariff = Number.isFinite(tariffPerKwh) && tariffPerKwh >= 0 ? tariffPerKwh : FIRMWARE_COST_PER_KWH_EGP;
  const safeHours = Number.isFinite(durationHours) && durationHours > 0 ? durationHours : 1;

  const presets: Array<{
    id: 'low' | 'medium' | 'high';
    name: string;
    loadDescription: string;
    voltage: number;
    current: number;
    powerFactor: number;
    frequency: number;
  }> = [
    {
      id: 'low',
      name: '1. Low Load',
      loadDescription: 'LED lighting & standby electronics (~60 W class)',
      voltage: 221.8,
      current: 0.285,
      powerFactor: 0.95,
      frequency: 50.0,
    },
    {
      id: 'medium',
      name: '2. Medium Load',
      loadDescription: 'Desktop workstation & fan (~680 W class)',
      voltage: 220.4,
      current: 3.31,
      powerFactor: 0.93,
      frequency: 50.01,
    },
    {
      id: 'high',
      name: '3. High Load',
      loadDescription: 'Heavy resistive/inductive heater (~2,210 W class)',
      voltage: 218.2,
      current: 11.52,
      powerFactor: 0.88,
      frequency: 49.98,
    },
  ];

  return presets.map((p) => {
    const apparentPower = Number((p.voltage * p.current).toFixed(2));
    const power = Number((apparentPower * p.powerFactor).toFixed(2));
    const energyKwh = Number(((power / 1000) * safeHours).toFixed(3));
    const estimatedCostEgp = Number((energyKwh * safeTariff).toFixed(3));
    return {
      id: p.id,
      name: p.name,
      loadDescription: p.loadDescription,
      voltage: p.voltage,
      current: p.current,
      apparentPower,
      power,
      powerFactor: p.powerFactor,
      frequency: p.frequency,
      sampleIntervalHours: safeHours,
      energyKwh,
      estimatedCostEgp,
      isSimulated: true,
    };
  });
}

export interface MissingEvidenceItem {
  id: string;
  taskRef: string;
  requirement: string;
  currentGap: string;
  requiredAction: string;
}

export const MISSING_PHYSICAL_EVIDENCE_ITEMS: MissingEvidenceItem[] = [
  {
    id: 'GAP-01',
    taskRef: 'Task 01',
    requirement: 'Physical HLW8110 Metrology & Load Calibration',
    currentGap: 'Web environment runs without physical AC mains or wired HLW8110 IC on Serial2.',
    requiredAction:
      'Connect ESP32 + HLW8110 to Low/Medium/High physical AC test loads, verify 9600 8E1 UART readings against a calibrated multimeter, and capture in LIVE MODE.',
  },
  {
    id: 'GAP-02',
    taskRef: 'Task 01 & Task 03',
    requirement: 'Physical Relay Contact & Circuit Breaker Verification',
    currentGap:
      'Current firmware reports GPIO4 output state only without an auxiliary relay contact sensor or circuit breaker trip pin.',
    requiredAction:
      'Photograph physical relay switching and manual circuit breaker trip bench test separately; add auxiliary feedback GPIOs if hardware contact verification is required.',
  },
  {
    id: 'GAP-03',
    taskRef: 'Task 02',
    requirement: 'Live ESP32 Wi-Fi & HTTP REST Field Test',
    currentGap:
      'Hosted cloud preview cannot route directly to a private LAN ESP32 IP (e.g. 192.168.x.x) unless accessed on the same LAN or bridged via tunnel.',
    requiredAction:
      'Run the dashboard on the local LAN alongside the powered ESP32, configure ESP32 Base URL, switch to LIVE MODE, and re-capture E09 and E13.',
  },
  {
    id: 'GAP-04',
    taskRef: 'Task 02',
    requirement: 'Live MQTT Broker Telemetry & Command Exchange',
    currentGap:
      'Current ESP32 firmware implements HTTP REST on port 80 only; MQTT status accurately remains NOT CONFIGURED.',
    requiredAction:
      'Flash MQTT-enabled ESP32 firmware pointing to a WebSocket-capable MQTT broker and configure the ws:// or wss:// broker URL in Settings.',
  },
  {
    id: 'GAP-05',
    taskRef: 'Additional Evidence',
    requirement: 'Hardware Z-Score Severe Anomaly Relay Cutoff Test',
    currentGap:
      'Firmware /api/status exposes ai_ready and ml_count only; Telegram notifications log to Serial only.',
    requiredAction:
      'After 30 baseline samples on live hardware, induce a controlled load spike (>3.0 Z-Score severity) and document physical GPIO4 relay cutoff and ESP32 Serial logs.',
  },
];

export function createInitialEvidenceRecords(): Record<EvidenceId, EvidenceCaptureRecord> {
  const map = {} as Record<EvidenceId, EvidenceCaptureRecord>;
  for (const def of EVIDENCE_DEFINITIONS) {
    map[def.id] = {
      id: def.id,
      status: 'pending',
      dataUrl: null,
      capturedAt: null,
      dataSourceLabel: 'Not captured',
      mode: null,
      width: null,
      height: null,
      error: null,
    };
  }
  return map;
}

export function buildEvidenceIndexCsv(records: Record<EvidenceId, EvidenceCaptureRecord>): string {
  const header = [
    'evidence_id',
    'filename',
    'title',
    'assignment_task',
    'status',
    'data_source',
    'captured_iso',
    'resolution',
    'description',
  ].join(',');

  const rows = EVIDENCE_DEFINITIONS.map((def) => {
    const rec = records[def.id];
    const resolution = rec.width && rec.height ? `${rec.width}x${rec.height}` : 'N/A';
    const capturedIso = rec.capturedAt ? new Date(rec.capturedAt).toISOString() : 'N/A';
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    return [
      def.id,
      def.filename,
      esc(def.title),
      esc(def.assignmentTask),
      rec.status,
      esc(rec.dataSourceLabel),
      capturedIso,
      resolution,
      esc(def.description),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

export function buildEvidenceReportMarkdown(
  records: Record<EvidenceId, EvidenceCaptureRecord>,
  currentMode: OperatingMode
): string {
  const capturedCount = EVIDENCE_DEFINITIONS.filter((d) => records[d.id].status === 'captured').length;
  const lines: string[] = [
    '# Smart Energy Monitoring & Management System — Assignment Evidence Index',
    '',
    `- **Organization:** SMART SYSTEMS`,
    `- **Active Dashboard Mode at Export:** ${currentMode === 'live' ? 'LIVE MODE (ESP32 Hardware)' : 'DEMO MODE (Simulated Telemetry)'}`,
    `- **Captured Screenshots:** ${capturedCount} / ${EVIDENCE_DEFINITIONS.length}`,
    `- **Generated At:** ${new Date().toISOString()}`,
    '',
    '## Evidence Checklist & Index',
    '',
    '| ID | Filename | Title | Assignment Task | Status | Data Source | Captured At |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const def of EVIDENCE_DEFINITIONS) {
    const rec = records[def.id];
    const ts = rec.capturedAt ? new Date(rec.capturedAt).toISOString() : '—';
    lines.push(
      `| ${def.id} | \`${def.filename}\` | ${def.title} | ${def.assignmentTask} | ${rec.status.toUpperCase()} | ${rec.dataSourceLabel} | ${ts} |`
    );
  }

  lines.push(
    '',
    '## Missing Evidence Requiring Physical Hardware Testing or Firmware Updates',
    ''
  );
  for (const gap of MISSING_PHYSICAL_EVIDENCE_ITEMS) {
    lines.push(`- **${gap.id} (${gap.taskRef}) — ${gap.requirement}:** ${gap.currentGap} *Action:* ${gap.requiredAction}`);
  }

  return lines.join('\n');
}
