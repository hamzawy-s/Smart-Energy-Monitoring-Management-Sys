import type { DemoFaultScenario, Esp32StatusResponse } from '../types/telemetry';
import { FIRMWARE_COST_PER_KWH_EGP } from '../utils/telemetryLogic';

export interface DemoSimulationState {
  relay: boolean;
  mlCount: number;
  aiReady: boolean;
  totalKwh: number;
  todayKwh: number;
  scenario: DemoFaultScenario;
  tickCount: number;
  lastTickAt: number;
}

export function createInitialDemoState(): DemoSimulationState {
  return {
    relay: true,
    mlCount: 24,
    aiReady: false,
    totalKwh: 2.45,
    todayKwh: 0.63,
    scenario: 'nominal',
    tickCount: 0,
    lastTickAt: Date.now(),
  };
}

export function stepDemoSimulation(
  prev: DemoSimulationState,
  elapsedMs = 1000
): {
  nextState: DemoSimulationState;
  status: Esp32StatusResponse | null;
  apiOk: boolean;
  errorText: string | null;
} {
  const tickCount = prev.tickCount + 1;
  const dtHours = Math.max(0.2, Math.min(5, elapsedMs / 1000)) / 3600;

  if (prev.scenario === 'api_disconnected') {
    return {
      nextState: { ...prev, tickCount, lastTickAt: Date.now() },
      status: null,
      apiOk: false,
      errorText: 'Simulated ESP32 HTTP API disconnection (DEMO FAULT SCENARIO).',
    };
  }

  let linked = true;
  let mainsOn = true;
  let voltage = 221.4 + Math.sin(tickCount * 0.35) * 1.8;
  let frequency = 50.0 + Math.cos(tickCount * 0.25) * 0.04;
  let powerFactor = prev.relay ? 0.94 + Math.sin(tickCount * 0.2) * 0.02 : 0.0;
  let baseCurrent = prev.relay ? 1.28 + Math.sin(tickCount * 0.45) * 0.14 : 0.0;

  if (prev.scenario === 'hlw_link_lost') {
    linked = false;
  } else if (prev.scenario === 'mains_outage') {
    mainsOn = false;
    voltage = 4.2;
    frequency = 0.0;
    baseCurrent = 0.0;
    powerFactor = 0.0;
  } else if (prev.scenario === 'high_load') {
    voltage = 248.6 + Math.sin(tickCount * 0.4) * 1.5;
    baseCurrent = prev.relay ? 13.4 + Math.sin(tickCount * 0.5) * 0.4 : 0.0;
    powerFactor = prev.relay ? 0.68 : 0.0;
  }

  const current = Number(Math.max(0, baseCurrent).toFixed(3));
  const roundedVoltage = Number(Math.max(0, voltage).toFixed(2));
  const roundedPf = Number(Math.max(0, Math.min(1, powerFactor)).toFixed(2));
  const apparentPower = Number((roundedVoltage * current).toFixed(2));
  const power = Number((apparentPower * roundedPf).toFixed(2));
  const roundedFreq = Number(Math.max(0, frequency).toFixed(2));

  let mlCount = prev.mlCount;
  let aiReady = prev.aiReady;
  if (linked && mainsOn && prev.relay) {
    mlCount = Math.min(100, prev.mlCount + 1);
    aiReady = mlCount >= 30;
  }

  const energyIncrementKwh = linked && mainsOn ? (power / 1000) * dtHours : 0;
  const totalKwh = Number((prev.totalKwh + energyIncrementKwh).toFixed(3));
  const todayKwh = Number((prev.todayKwh + energyIncrementKwh).toFixed(3));
  const cost = Number((totalKwh * FIRMWARE_COST_PER_KWH_EGP).toFixed(3));

  const status: Esp32StatusResponse = {
    linked,
    mains_on: mainsOn,
    voltage: linked ? roundedVoltage : 0,
    current: linked ? current : 0,
    power: linked ? power : 0,
    frequency: linked ? roundedFreq : 0,
    power_factor: linked ? roundedPf : 0,
    apparent_power: linked ? apparentPower : 0,
    relay: prev.relay,
    ai_ready: aiReady,
    ml_count: mlCount,
    total_kwh: totalKwh,
    today_kwh: todayKwh,
    cost,
  };

  return {
    nextState: {
      ...prev,
      mlCount,
      aiReady,
      totalKwh,
      todayKwh,
      tickCount,
      lastTickAt: Date.now(),
    },
    status,
    apiOk: true,
    errorText: null,
  };
}
