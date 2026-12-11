import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendCircularTelemetry,
  buildCsvReport,
  buildMqttTopics,
  calculateEstimatedCosts,
  evaluateDashboardThresholds,
  formatMetric,
  parseEsp32Availability,
  parseEsp32CommandAck,
  parseEsp32RelayState,
  inferLoadActivity,
  isPrivateOrLocalHostname,
  isPublicBrokerUrl,
  parseEsp32RelayResponse,
  parseEsp32ResetEnergyResponse,
  parseEsp32Status,
  summarizeTelemetrySamples,
  validateProxyTargetUrl,
} from './telemetryLogic';
import type { Esp32StatusResponse, TelemetrySample } from '../types/telemetry';

const validStatus: Esp32StatusResponse = {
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
};

test('parseEsp32Status validates exact firmware contract and rejects malformed objects', () => {
  assert.deepEqual(parseEsp32Status(validStatus), validStatus);
  assert.equal(parseEsp32Status(null), null);
  assert.equal(parseEsp32Status({ ...validStatus, voltage: '220.5' }), null);
  assert.equal(parseEsp32Status({ ...validStatus, linked: 'true' }), null);
  assert.equal(parseEsp32Status({ ...validStatus, power: Number.NaN }), null);
  assert.equal(parseEsp32Status({ ...validStatus, message_type: 'status' }), null);
  assert.equal(parseEsp32Status({ ...validStatus, device_id: 'another-device' }), null);
});

test('parseEsp32RelayResponse and parseEsp32ResetEnergyResponse validate contracts', () => {
  assert.deepEqual(parseEsp32RelayResponse({ relay: true }), { relay: true });
  assert.equal(parseEsp32RelayResponse({ relay: 'on' }), null);
  assert.deepEqual(parseEsp32ResetEnergyResponse({ status: 'ok' }), { status: 'ok' });
  assert.equal(parseEsp32ResetEnergyResponse({}), null);
});

test('MQTT parsers handle firmware relay, availability, acknowledgments, and invalid payloads', () => {
  assert.equal(parseEsp32RelayState({ relay_state: 'ON', state_source: 'firmware_output' }), true);
  assert.equal(parseEsp32RelayState({ relay_state: 'OFF' }), false);
  assert.equal(parseEsp32RelayState({ relay_state: 'unknown' }), null);
  assert.equal(parseEsp32RelayState('{bad json'), null);

  assert.deepEqual(parseEsp32Availability({ status: 'online' })?.status, 'online');
  assert.deepEqual(parseEsp32Availability({ status: 'offline' })?.status, 'offline');
  assert.equal(parseEsp32Availability({ status: 'connected' }), null);
  assert.equal(parseEsp32Availability({ device_id: 'other', status: 'online' }), null);

  const ack = parseEsp32CommandAck({
    accepted: false,
    command: 'ON',
    command_id: 'cmd-test',
    relay_state: 'OFF',
    state_source: 'firmware_output',
    reason: 'Relay polarity not verified; remote ON blocked',
    timestamp_ms: 42,
  });
  assert.equal(ack?.accepted, false);
  assert.equal(ack?.relay_state, false);
  assert.equal(ack?.command_id, 'cmd-test');
  assert.equal(parseEsp32CommandAck({ accepted: 'false' }), null);
});

test('formatMetric respects exact decimal precisions and returns N/A on invalid', () => {
  assert.equal(formatMetric(220.5, 2, true), '220.50');
  assert.equal(formatMetric(1.25, 3, true), '1.250');
  assert.equal(formatMetric(0, 2, false), 'N/A');
  assert.equal(formatMetric(null, 2, true), 'N/A');
});

test('inferLoadActivity distinguishes relay flag from electrical measurement inference', () => {
  assert.equal(inferLoadActivity(validStatus, true).state, 'active_inferred');
  assert.equal(
    inferLoadActivity({ ...validStatus, current: 0.01, power: 1.0 }, true).state,
    'idle_standby'
  );
  assert.equal(
    inferLoadActivity({ ...validStatus, relay: false, current: 0, power: 0 }, true).state,
    'relay_off_inferred'
  );
  assert.equal(
    inferLoadActivity({ ...validStatus, mains_on: false, voltage: 12.0 }, true).state,
    'no_mains'
  );
  assert.equal(
    inferLoadActivity({ ...validStatus, linked: false }, true).state,
    'unavailable'
  );
});

test('calculateEstimatedCosts computes tariff-based estimates separately from firmware cost', () => {
  const costs = calculateEstimatedCosts(2.45, 0.63, 2.0);
  assert.equal(costs.estimatedTotalCost, 4.9);
  assert.equal(costs.estimatedTodayCost, 1.26);
  assert.ok(Math.abs((costs.estimatedMonthlyProjectedCost ?? 0) - 37.8) < 1e-9);
});

test('appendCircularTelemetry skips invalid/unlinked points and enforces max buffer', () => {
  const s1: TelemetrySample = {
    id: '1',
    receivedAt: 1000,
    source: 'live_rest',
    data: validStatus,
    valid: true,
  };
  const invalidSample: TelemetrySample = {
    id: '2',
    receivedAt: 2000,
    source: 'live_rest',
    data: { ...validStatus, linked: false },
    valid: false,
  };
  const s3: TelemetrySample = {
    id: '3',
    receivedAt: 3000,
    source: 'live_rest',
    data: validStatus,
    valid: true,
  };

  let buf = appendCircularTelemetry([], s1, 2, 60_000);
  buf = appendCircularTelemetry(buf, invalidSample, 2, 60_000);
  assert.equal(buf.length, 1);
  buf = appendCircularTelemetry(buf, s3, 2, 60_000);
  assert.equal(buf.length, 2);
  buf = appendCircularTelemetry(buf, { ...s3, id: '4', receivedAt: 4000 }, 2, 60_000);
  assert.equal(buf.length, 2);
  assert.equal(buf[0].id, '3');
});

test('evaluateDashboardThresholds triggers warning/critical alerts without firing on unlinked data', () => {
  const config = {
    enabled: true,
    maxVoltage: 240,
    maxCurrent: 10,
    maxPower: 2200,
    minPowerFactor: 0.8,
  };
  const nominal = evaluateDashboardThresholds(validStatus, config, 'demo', 1000);
  assert.equal(nominal.overallSeverity, 'normal');
  assert.equal(nominal.triggered.length, 0);

  const over = evaluateDashboardThresholds(
    { ...validStatus, voltage: 255, current: 12.5, power: 2800 },
    config,
    'live_rest',
    2000
  );
  assert.equal(over.overallSeverity, 'critical');
  assert.equal(over.triggered.length, 3);

  const unlinked = evaluateDashboardThresholds(
    { ...validStatus, linked: false, voltage: 260 },
    config,
    'live_rest',
    3000
  );
  assert.equal(unlinked.triggered.length, 0);
});

test('summarizeTelemetrySamples, buildCsvReport, and buildMqttTopics produce valid outputs', () => {
  const samples: TelemetrySample[] = [
    { id: 'a', receivedAt: 1000, source: 'demo', data: validStatus, valid: true },
    {
      id: 'b',
      receivedAt: 2000,
      source: 'demo',
      data: { ...validStatus, power: 324.4, total_kwh: 2.5 },
      valid: true,
    },
  ];
  const summary = summarizeTelemetrySamples(samples, 1.5);
  assert.equal(summary.sampleCount, 2);
  assert.equal(summary.avgPowerW, 300);
  assert.equal(summary.maxPowerW, 324.4);
  assert.equal(summary.estimatedCost, 3.75);

  const csv = buildCsvReport(samples, [], 1.5, 'EGP');
  assert.match(csv, /dashboard_reception_iso/);
  assert.match(csv, /220\.50/);

  const topics = buildMqttTopics('/uge/smart-energy/esp32-hlw8110-185e64/');
  assert.equal(topics.deviceId, 'esp32-hlw8110-185e64');
  assert.equal(topics.telemetry, 'uge/smart-energy/esp32-hlw8110-185e64/telemetry');
  assert.equal(topics.status, 'uge/smart-energy/esp32-hlw8110-185e64/status');
  assert.equal(topics.command, 'uge/smart-energy/esp32-hlw8110-185e64/command');
  assert.equal(topics.commandAck, 'uge/smart-energy/esp32-hlw8110-185e64/command/ack');
  assert.equal(topics.events, 'uge/smart-energy/esp32-hlw8110-185e64/events');
  assert.equal(topics.relayState, 'uge/smart-energy/esp32-hlw8110-185e64/relay/state');
});

test('isPrivateOrLocalHostname and validateProxyTargetUrl detect private LAN and invalid targets', () => {
  assert.equal(isPrivateOrLocalHostname('192.168.1.100'), true);
  assert.equal(isPrivateOrLocalHostname('10.0.0.5'), true);
  assert.equal(isPrivateOrLocalHostname('172.16.0.10'), true);
  assert.equal(isPrivateOrLocalHostname('esp32-energy.local'), true);
  assert.equal(isPrivateOrLocalHostname('energy.example.com'), false);

  assert.equal(validateProxyTargetUrl('').url, null);
  assert.equal(validateProxyTargetUrl('ftp://192.168.1.100').url, null);
  assert.equal(validateProxyTargetUrl('http://169.254.169.254/latest').url, null);

  const lan = validateProxyTargetUrl('http://192.168.1.100');
  assert.ok(lan.url);
  assert.equal(lan.isPrivateLan, true);
});

test('isPublicBrokerUrl blocks the shared development broker, not authenticated cloud brokers', () => {
  assert.equal(isPublicBrokerUrl('wss://broker.emqx.io:8084/mqtt'), true);
  assert.equal(isPublicBrokerUrl('wss://deployment.example.net/mqtt'), false);
});

