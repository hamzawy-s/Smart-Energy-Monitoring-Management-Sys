import { CheckCircle2, FileCode2, Info } from 'lucide-react';
import { HardwareDiagram } from '../components/HardwareDiagram';
import type { ConnectionSummary } from '../hooks/useConnectionStatus';
import type { AppSettings } from '../types/configuration';
import type { Esp32StatusResponse } from '../types/telemetry';
import { buildMqttTopics } from '../utils/telemetryLogic';

interface HardwareArchitecturePageProps {
  current: Esp32StatusResponse | null;
  settings: AppSettings;
  connectionSummary: ConnectionSummary;
}

export function HardwareArchitecturePage({
  current,
  settings,
  connectionSummary,
}: HardwareArchitecturePageProps) {
  const topics = buildMqttTopics(settings.mqttTopicPrefix);
  const restConnected = connectionSummary.restStatus === 'connected';
  const mqttConnected = connectionSummary.mqttStatus === 'connected';

  const sampleMqttPayload = JSON.stringify(
    {
      linked: true,
      mains_on: true,
      voltage: 220.5,
      current: 1.25,
      power: 275.6,
      frequency: 50.0,
      power_factor: 0.95,
      apparent_power: 290.1,
      relay: true,
      ai_ready: true,
      ml_count: 45,
      total_kwh: 2.45,
      today_kwh: 0.63,
      cost: 3.675,
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <HardwareDiagram
        linked={connectionSummary.isLiveTelemetryValid && current ? current.linked : null}
        relayOn={connectionSummary.isLiveTelemetryValid && current ? current.relay : null}
        activeProtocol={settings.communicationProtocol}
        restConnected={restConnected}
        mqttConnected={mqttConnected}
      />

      {/* Exact Wiring & Protocol Evaluation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-panel p-5 sm:p-6">
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            Exact Hardware Connections (ESP32 + HLW8110 + Relay)
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 text-[#64748B] dark:border-slate-800/70 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Module</th>
                  <th className="py-2.5 pr-3 font-medium">Pin</th>
                  <th className="py-2.5 pr-3 font-medium">ESP32 Target</th>
                  <th className="py-2.5 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40 font-mono dark:divide-slate-800/60">
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    HLW8110
                  </td>
                  <td className="py-2.5 pr-3">TX</td>
                  <td className="py-2.5 pr-3">GPIO16 (RX2)</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Serial2 9600 8E1
                  </td>
                </tr>
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    HLW8110
                  </td>
                  <td className="py-2.5 pr-3">RX</td>
                  <td className="py-2.5 pr-3">GPIO17 (TX2)</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Serial2 9600 8E1
                  </td>
                </tr>
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    HLW8110
                  </td>
                  <td className="py-2.5 pr-3">VCC / GND</td>
                  <td className="py-2.5 pr-3">5V / GND</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Metrology supply
                  </td>
                </tr>
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    Relay Module
                  </td>
                  <td className="py-2.5 pr-3">IN</td>
                  <td className="py-2.5 pr-3">GPIO4</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Digital load switch
                  </td>
                </tr>
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    Relay Module
                  </td>
                  <td className="py-2.5 pr-3">VCC / GND</td>
                  <td className="py-2.5 pr-3">5V / GND</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Coil supply
                  </td>
                </tr>
                <tr className="transition-colors hover:bg-[#EFF6FF]/45 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-[#172554] dark:text-slate-100">
                    Circuit Breaker
                  </td>
                  <td className="py-2.5 pr-3">AC Line</td>
                  <td className="py-2.5 pr-3">Not Connected</td>
                  <td className="py-2.5 font-sans text-[#64748B] dark:text-slate-400">
                    Physical overcurrent protection
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Protocol Evaluation: UART vs MQTT & Modbus RTU Check */}
        <div className="glass-panel p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
              <Info className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
              Communication &amp; Modbus RTU Evaluation
            </h3>
          </div>
          <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#64748B] dark:text-slate-300">
            <div className="glass-inset p-3.5">
              <div className="font-semibold text-[#172554] dark:text-slate-100">
                1. Local Sensor Bus: HLW8110 UART (Not Modbus RTU)
              </div>
              <p className="mt-1">
                The HLW8110 communicates with the ESP32 over <code className="font-mono">Serial2</code> at{' '}
                <code className="font-mono">9600 baud, 8E1</code> using the HLW8110 proprietary binary register frame format. Because the HLW8110 does not implement Modbus RTU framing or CRC-16 Modbus registers, this dashboard explicitly does <strong>not</strong> claim Modbus RTU support.
              </p>
            </div>

            <div className="glass-inset p-3.5">
              <div className="font-semibold text-[#172554] dark:text-slate-100">
                2. Network Layer: HTTP REST (:80) + Modular MQTT Broker
              </div>
              <p className="mt-1">
                The existing ESP32 firmware exposes HTTP REST endpoints (<code className="font-mono">/api/status</code>, <code className="font-mono">/relay</code>, <code className="font-mono">/reset-energy</code>) preserved for local monitoring and troubleshooting. The modular MQTT adapter subscribes to structured JSON telemetry and publishes relay commands with feedback verification when MQTT firmware is deployed.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ESP32 MQTT Firmware Integration Specification */}
      <div className="glass-panel p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/15 dark:text-blue-400">
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-[#172554] dark:text-slate-100">
            ESP32 MQTT Firmware Contract &amp; Topics
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium text-[#64748B] dark:text-slate-300">
              Telemetry JSON Published to <code className="font-mono">{topics.telemetry}</code>
            </div>
            <pre className="overflow-x-auto rounded-2xl border border-slate-800/80 bg-[#0F172A] p-4 font-mono text-[11px] text-slate-100">
              {sampleMqttPayload}
            </pre>
          </div>
          <div className="space-y-3 text-xs">
            <div className="glass-inset p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#172554] dark:text-slate-100">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                <span>Relay Command Subscription</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                Topic: {topics.relayCommand}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                Payload: {`{"state":"ON","relay":true}`} or {`{"state":"OFF","relay":false}`}
              </div>
            </div>
            <div className="glass-inset p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#172554] dark:text-slate-100">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                <span>Relay State Feedback Publication</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                Topic: {topics.relayState}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                Payload: {`{"relay":true}`} (verified by dashboard before UI confirmation)
              </div>
            </div>
            <div className="glass-inset p-3.5">
              <div className="font-semibold text-[#172554] dark:text-slate-100">
                Preserved HTTP REST Troubleshooting Endpoints (Port 80)
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#64748B]">
                GET /api/status · GET /relay?state=on|off · GET /reset-energy
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
