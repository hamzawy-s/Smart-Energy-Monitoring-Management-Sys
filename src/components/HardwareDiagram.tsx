import { useState } from 'react';
import type { CommunicationProtocol } from '../types/configuration';

type NodeId = 'hlw8110' | 'esp32' | 'relay' | 'breaker' | 'load' | 'transport';

interface NodeSpec {
  id: NodeId;
  title: string;
  pathGroup: 'Measurement Path' | 'Load Control & Protection Path' | 'Communication Path';
  summary: string;
  specs: Array<{ label: string; value: string }>;
}

const NODE_SPECS: Record<NodeId, NodeSpec> = {
  hlw8110: {
    id: 'hlw8110',
    title: 'HLW8110 Energy Measurement IC',
    pathGroup: 'Measurement Path',
    summary:
      'High-precision electrical metrology module measuring RMS voltage, RMS current, active power, apparent power, power factor, and line frequency over isolated UART.',
    specs: [
      { label: 'TX -> ESP32', value: 'GPIO16 (RX2)' },
      { label: 'RX -> ESP32', value: 'GPIO17 (TX2)' },
      { label: 'Power Supply', value: '5V / GND' },
      { label: 'UART Format', value: '9600 baud · 8E1 · Serial2' },
      { label: 'Protocol Note', value: 'HLW8110 binary register frames (Not Modbus RTU)' },
    ],
  },
  esp32: {
    id: 'esp32',
    title: 'ESP32 Main Microcontroller',
    pathGroup: 'Measurement Path',
    summary:
      'Samples HLW8110 over Serial2, maintains 100-sample statistical Z-Score anomaly detection (30-sample learning), drives GPIO4 relay, and serves HTTP REST / MQTT.',
    specs: [
      { label: 'UART Interface', value: 'Hardware Serial2 (GPIO16 / GPIO17)' },
      { label: 'Relay Control Pin', value: 'GPIO4 Digital Output' },
      { label: 'Network Modes', value: 'Wi-Fi Station / SoftAP Fallback' },
      { label: 'Anomaly Engine', value: 'Z-Score (Buffer 100, Learn 30, |Z| > 2.5, Severe > 3.0)' },
    ],
  },
  relay: {
    id: 'relay',
    title: 'Relay Switching Module',
    pathGroup: 'Load Control & Protection Path',
    summary:
      'Controls AC power connection to the electrical load based on ESP32 GPIO4 output. Firmware reports software state only; no independent physical contact sensor exists.',
    specs: [
      { label: 'Control Input (IN)', value: 'ESP32 GPIO4' },
      { label: 'Power Supply', value: '5V / GND' },
      { label: 'Feedback Limitation', value: 'Software relay flag only; load activity inferred from I & V' },
    ],
  },
  breaker: {
    id: 'breaker',
    title: 'Circuit Breaker (Physical Protection)',
    pathGroup: 'Load Control & Protection Path',
    summary:
      'Dedicated physical overcurrent and short-circuit protection device inline with mains supply. Strictly non-networked.',
    specs: [
      { label: 'Remote Control', value: 'None (Manual mechanical reset only)' },
      { label: 'Trip Feedback', value: 'Unavailable in current ESP32 firmware' },
      { label: 'Mains Detection', value: 'Inferred indirectly via HLW8110 voltage < 40V' },
    ],
  },
  load: {
    id: 'load',
    title: 'Connected Electrical Load',
    pathGroup: 'Load Control & Protection Path',
    summary:
      'Monitored AC appliance or industrial load downstream of the circuit breaker and relay module.',
    specs: [
      { label: 'Active Power Formula', value: 'P = V_rms × I_rms × PF' },
      { label: 'Apparent Power', value: 'S = V_rms × I_rms (VA)' },
      { label: 'Mains Threshold', value: '40.0 V RMS' },
    ],
  },
  transport: {
    id: 'transport',
    title: 'Secure MQTT Cloud & Local HTTP Layer',
    pathGroup: 'Communication Path',
    summary:
      'ESP32 connects outbound to MQTT over verified TLS; the cloud dashboard uses MQTT over WSS. ESP32 HTTP endpoints remain available only for trusted local diagnostics.',
    specs: [
      { label: 'MQTT (Cloud)', value: 'TLS device link + WSS dashboard link; scoped telemetry and command topics' },
      { label: 'HTTP REST (Local)', value: 'Port 80 diagnostics, relay control, and energy reset on trusted LAN' },
      { label: 'Cloud persistence', value: 'Browser localStorage per browser profile' },
    ],
  },
};

interface HardwareDiagramProps {
  linked: boolean | null;
  relayOn: boolean | null;
  activeProtocol: CommunicationProtocol;
  restConnected: boolean;
  mqttConnected: boolean;
}

export function HardwareDiagram({
  linked,
  relayOn,
  activeProtocol,
  restConnected,
  mqttConnected,
}: HardwareDiagramProps) {
  const [selectedNode, setSelectedNode] = useState<NodeId>('esp32');
  const spec = NODE_SPECS[selectedNode];

  const nodeClass = (id: NodeId) =>
    `cursor-pointer transition-opacity duration-150 ${
      selectedNode === id ? 'opacity-100' : 'opacity-90 hover:opacity-100'
    }`;

  return (
    <div className="space-y-5">
      <div className="glass-panel p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172554] sm:text-lg dark:text-slate-100">
              Interactive Hardware &amp; Protocol Topology
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Click any hardware node to inspect exact GPIO wiring, electrical boundaries, and protocol layers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B] dark:text-slate-300">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-2 w-5 rounded-full bg-[#3B82F6]" />
              <span>1. Measurement (UART 9600 8E1)</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-2 w-5 rounded-full bg-[#F59E0B]" />
              <span>2. Load Control &amp; Protection</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-2 w-5 rounded-full bg-[#16A34A]" />
              <span>3. Communication (Wi-Fi REST / MQTT)</span>
            </span>
          </div>
        </div>

        <div className="glass-inset overflow-x-auto p-3 sm:p-4">
          <svg
            viewBox="0 0 980 340"
            className="w-full min-w-[740px]"
            role="img"
            aria-label="ESP32 HLW8110 Relay Circuit Breaker and Web Dashboard Architecture Diagram"
          >
            <defs>
              <filter id="blueGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Path 1: HLW8110 -> UART -> ESP32 */}
            <path
              d="M 210 92 L 365 92"
              stroke="#3B82F6"
              strokeWidth="2.5"
              fill="none"
              strokeDasharray={linked === false ? '6 4' : undefined}
            />
            <circle cx="210" cy="92" r="4" fill="#60A5FA" filter="url(#blueGlow)" />
            <polygon points="365,92 355,86 355,98" fill="#3B82F6" />
            <text x="287" y="76" textAnchor="middle" className="fill-[#1D4ED8] text-[11px] font-semibold dark:fill-blue-400">
              UART Serial2 (9600 8E1)
            </text>
            <text x="287" y="110" textAnchor="middle" className="fill-[#64748B] text-[10px]">
              GPIO16 RX2 / GPIO17 TX2
            </text>

            {/* Path 2: ESP32 -> GPIO4 -> Relay -> Load */}
            <path d="M 465 139 L 465 215" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
            <circle cx="465" cy="139" r="4" fill="#FBBF24" filter="url(#blueGlow)" />
            <polygon points="465,215 459,205 471,205" fill="#F59E0B" />
            <text x="478" y="180" className="fill-[#D97706] text-[11px] font-semibold dark:fill-amber-400">
              GPIO4 Output
            </text>

            {/* Breaker -> Relay -> Load */}
            <path d="M 210 258 L 365 258" stroke="#F59E0B" strokeWidth="2.5" fill="none" />
            <circle cx="210" cy="258" r="4" fill="#FBBF24" />
            <polygon points="365,258 355,252 355,264" fill="#F59E0B" />
            <text x="287" y="244" textAnchor="middle" className="fill-[#64748B] text-[10px]">
              AC Mains Protection Path
            </text>

            <path
              d="M 565 258 L 720 258"
              stroke={relayOn ? '#F59E0B' : '#94A3B8'}
              strokeWidth="2.5"
              strokeDasharray={relayOn ? undefined : '6 4'}
              fill="none"
            />
            <circle cx="565" cy="258" r="4" fill={relayOn ? '#FBBF24' : '#94A3B8'} />
            <polygon points="720,258 710,252 710,264" fill={relayOn ? '#F59E0B' : '#94A3B8'} />
            <text x="642" y="244" textAnchor="middle" className="fill-[#64748B] text-[10px]">
              Switched AC Load Line
            </text>

            {/* Path 3: ESP32 -> Wi-Fi -> HTTP REST / MQTT -> Web Dashboard */}
            <path
              d="M 565 92 L 720 92"
              stroke="#16A34A"
              strokeWidth="2.5"
              fill="none"
              strokeDasharray={
                activeProtocol === 'rest'
                  ? restConnected
                    ? undefined
                    : '6 4'
                  : mqttConnected
                    ? undefined
                    : '6 4'
              }
            />
            <circle cx="565" cy="92" r="4" fill="#4ADE80" filter="url(#blueGlow)" />
            <polygon points="720,92 710,86 710,98" fill="#16A34A" />
            <text x="642" y="76" textAnchor="middle" className="fill-[#16A34A] text-[11px] font-semibold dark:fill-emerald-400">
              Wi-Fi ({activeProtocol === 'rest' ? 'HTTP REST :80' : 'MQTT Broker'})
            </text>
            <text x="642" y="110" textAnchor="middle" className="fill-[#64748B] text-[10px]">
              JSON Telemetry &amp; Commands
            </text>

            {/* Node: HLW8110 */}
            <g
              onClick={() => setSelectedNode('hlw8110')}
              className={nodeClass('hlw8110')}
              role="button"
              tabIndex={0}
              aria-label="Inspect HLW8110 module"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('hlw8110')}
            >
              <rect
                x="25"
                y="42"
                width="185"
                height="98"
                rx="16"
                className={`${
                  selectedNode === 'hlw8110'
                    ? 'fill-[#EFF6FF] stroke-[#3B82F6] dark:fill-blue-950/60 dark:stroke-blue-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'hlw8110' ? '2' : '1.5'}
              />
              <text x="41" y="69" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                HLW8110 Meter IC
              </text>
              <text x="41" y="89" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                TX: GPIO16 · RX: GPIO17
              </text>
              <text x="41" y="107" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                VCC: 5V · GND: GND
              </text>
              <text
                x="41"
                y="126"
                className={`text-[10px] font-semibold ${
                  linked ? 'fill-[#16A34A] dark:fill-emerald-400' : 'fill-[#D97706] dark:fill-amber-400'
                }`}
              >
                Link: {linked === null ? 'Unknown' : linked ? 'Linked' : 'Unlinked'}
              </text>
            </g>

            {/* Node: ESP32 */}
            <g
              onClick={() => setSelectedNode('esp32')}
              className={nodeClass('esp32')}
              role="button"
              tabIndex={0}
              aria-label="Inspect ESP32 microcontroller"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('esp32')}
            >
              <rect
                x="365"
                y="42"
                width="200"
                height="98"
                rx="16"
                className={`${
                  selectedNode === 'esp32'
                    ? 'fill-[#EFF6FF] stroke-[#3B82F6] dark:fill-blue-950/60 dark:stroke-blue-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'esp32' ? '2' : '1.5'}
              />
              <text x="381" y="69" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                ESP32 Controller
              </text>
              <text x="381" y="89" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                Serial2 + Wi-Fi STA/AP
              </text>
              <text x="381" y="107" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                Z-Score Engine (N=100)
              </text>
              <text x="381" y="126" className="fill-[#3B82F6] text-[10px] font-semibold dark:fill-blue-400">
                HTTP WebServer :80 / MQTT
              </text>
            </g>

            {/* Node: Web Dashboard / Transport */}
            <g
              onClick={() => setSelectedNode('transport')}
              className={nodeClass('transport')}
              role="button"
              tabIndex={0}
              aria-label="Inspect Web Dashboard Communication"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('transport')}
            >
              <rect
                x="720"
                y="42"
                width="235"
                height="98"
                rx="16"
                className={`${
                  selectedNode === 'transport'
                    ? 'fill-emerald-50/90 stroke-[#16A34A] dark:fill-emerald-950/50 dark:stroke-emerald-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'transport' ? '2' : '1.5'}
              />
              <text x="736" y="69" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                SMART SYSTEMS Dashboard
              </text>
              <text x="736" y="89" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                REST: {restConnected ? 'Connected' : 'Offline'} · MQTT:{' '}
                {mqttConnected ? 'Connected' : 'Standby'}
              </text>
              <text x="736" y="107" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                Persistent History &amp; Alerts
              </text>
              <text x="736" y="126" className="fill-[#16A34A] text-[10px] font-semibold dark:fill-emerald-400">
                Browser + Server Storage
              </text>
            </g>

            {/* Node: Circuit Breaker */}
            <g
              onClick={() => setSelectedNode('breaker')}
              className={nodeClass('breaker')}
              role="button"
              tabIndex={0}
              aria-label="Inspect Circuit Breaker"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('breaker')}
            >
              <rect
                x="25"
                y="215"
                width="185"
                height="88"
                rx="16"
                className={`${
                  selectedNode === 'breaker'
                    ? 'fill-amber-50/90 stroke-[#F59E0B] dark:fill-amber-950/50 dark:stroke-amber-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'breaker' ? '2' : '1.5'}
              />
              <text x="41" y="242" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                Circuit Breaker
              </text>
              <text x="41" y="261" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                Physical Overcurrent Guard
              </text>
              <text x="41" y="281" className="fill-[#D97706] text-[10px] font-semibold dark:fill-amber-400">
                No Remote Control / No Trip API
              </text>
            </g>

            {/* Node: Relay Module */}
            <g
              onClick={() => setSelectedNode('relay')}
              className={nodeClass('relay')}
              role="button"
              tabIndex={0}
              aria-label="Inspect Relay Module"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('relay')}
            >
              <rect
                x="365"
                y="215"
                width="200"
                height="88"
                rx="16"
                className={`${
                  selectedNode === 'relay'
                    ? 'fill-amber-50/90 stroke-[#F59E0B] dark:fill-amber-950/50 dark:stroke-amber-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'relay' ? '2' : '1.5'}
              />
              <text x="381" y="242" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                Relay Module (GPIO4)
              </text>
              <text x="381" y="261" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                IN: GPIO4 · 5V · GND
              </text>
              <text x="381" y="281" className="fill-[#172554]/80 text-[10px] font-semibold dark:fill-slate-300">
                Reported: {relayOn === null ? 'N/A' : relayOn ? 'ON' : 'OFF'}
              </text>
            </g>

            {/* Node: Electrical Load */}
            <g
              onClick={() => setSelectedNode('load')}
              className={nodeClass('load')}
              role="button"
              tabIndex={0}
              aria-label="Inspect Electrical Load"
              onKeyDown={(e) => e.key === 'Enter' && setSelectedNode('load')}
            >
              <rect
                x="720"
                y="215"
                width="235"
                height="88"
                rx="16"
                className={`${
                  selectedNode === 'load'
                    ? 'fill-[#EFF6FF] stroke-[#3B82F6] dark:fill-blue-950/50 dark:stroke-blue-400'
                    : 'fill-white/95 stroke-slate-200 dark:fill-slate-900/90 dark:stroke-slate-700'
                }`}
                strokeWidth={selectedNode === 'load' ? '2' : '1.5'}
              />
              <text x="736" y="242" className="fill-[#172554] text-[13px] font-semibold dark:fill-slate-100">
                Connected Electrical Load
              </text>
              <text x="736" y="261" className="fill-[#64748B] text-[11px] dark:fill-slate-400">
                Monitored AC Appliance
              </text>
              <text x="736" y="281" className="fill-[#64748B] text-[10px] dark:fill-slate-400">
                Activity Inferred from I &amp; V
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Selected Node Detail Inspector */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            {spec.title}
          </h3>
          <span className="text-xs font-semibold text-[#3B82F6] dark:text-blue-400">
            {spec.pathGroup}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-300">
          {spec.summary}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {spec.specs.map((item) => (
            <div key={item.label} className="glass-inset px-3.5 py-2.5">
              <div className="text-[11px] text-[#64748B] dark:text-slate-400">{item.label}</div>
              <div className="mt-0.5 font-mono text-xs font-medium text-[#172554] dark:text-slate-100">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
