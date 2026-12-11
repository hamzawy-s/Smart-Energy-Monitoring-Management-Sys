import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import JSZip from 'jszip';

const baseUrl = process.env.APP_URL ?? 'http://127.0.0.1:3000';
const root = process.cwd();
const evidenceDir = path.join(root, 'artifacts', 'assignment-evidence');
const zipPath = path.join(root, 'artifacts', 'Smart_Energy_Assignment_Evidence.zip');

fs.mkdirSync(evidenceDir, { recursive: true });

const evidence = [
  ['E01', 'E01_Dashboard_Overview.png', 'Dashboard Overview', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E02', 'E02_Real_Time_Monitoring.png', 'Real-Time Measurements', 'Task 01 and Task 03', 'Actual application UI', 'Simulated application data'],
  ['E03', 'E03_Historical_Power.png', 'Historical Power Chart', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E04', 'E04_Energy_Analytics.png', 'Energy Analytics', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E05', 'E05_Electricity_Cost.png', 'Electricity Cost', 'Task 03', 'Actual application UI', 'Configured application data'],
  ['E06', 'E06_Alarm_Configuration.png', 'Alarm Configuration', 'Task 03', 'Actual application UI', 'Configured application data'],
  ['E07', 'E07_Alarm_History.png', 'Alarm History', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E08A', 'E08A_Relay_ON.png', 'Relay ON', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E08B', 'E08B_Relay_OFF.png', 'Relay OFF', 'Task 03', 'Actual application UI', 'Simulated application data'],
  ['E09', 'E09_Device_Connectivity.png', 'Device Connectivity', 'Task 02 and Task 03', 'Actual application UI', 'Hardware verification required'],
  ['E10', 'E10_Hardware_Architecture.png', 'Hardware Architecture', 'Task 01', 'Actual application UI', 'Hardware verification required'],
  ['E11', 'E11_Anomaly_Detection.png', 'Anomaly Detection', 'Additional evidence', 'Actual application UI', 'Firmware feature / hardware verification required'],
  ['E12', 'E12_Load_Conditions.png', 'Different Load Conditions', 'Task 01', 'Actual application UI', 'Simulated application data'],
  ['E13', 'E13_Communication_Architecture.png', 'Communication Architecture', 'Task 02', 'Actual application UI', 'Firmware feature unavailable'],
];

function pngSize(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 24) return null;
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function navigate(page, label) {
  const roleButton = page.getByRole('button', { name: label, exact: true }).first();
  if (await roleButton.count()) {
    await roleButton.click();
  } else {
    await page.getByText(label, { exact: true }).first().click();
  }
  await page.waitForTimeout(650);
}

async function capture(page, id, filename) {
  const filePath = path.join(evidenceDir, filename);
  await page.screenshot({ path: filePath, fullPage: false });
  const stat = fs.statSync(filePath);
  const size = pngSize(filePath);
  if (stat.size === 0 || !size) throw new Error(`Invalid screenshot: ${filename}`);
  console.log(`Captured ${id}: ${filename} (${size.width}x${size.height}, ${stat.size} bytes)`);
  return { id, filename, size, stat };
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('text=DEMO MODE', { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(1500);

const captures = [];

try {
  captures.push(await capture(page, 'E01', 'E01_Dashboard_Overview.png'));

  await navigate(page, 'Real-Time Monitoring');
  await page.waitForTimeout(1800);
  captures.push(await capture(page, 'E02', 'E02_Real_Time_Monitoring.png'));

  await page.getByRole('button', { name: 'Last 15 minutes', exact: true }).click();
  await page.waitForTimeout(700);
  captures.push(await capture(page, 'E03', 'E03_Historical_Power.png'));

  await navigate(page, 'Energy Analytics');
  await page.waitForTimeout(1200);
  captures.push(await capture(page, 'E04', 'E04_Energy_Analytics.png'));
  captures.push(await capture(page, 'E05', 'E05_Electricity_Cost.png'));

  await navigate(page, 'Alarm Management');
  await page.waitForTimeout(700);
  captures.push(await capture(page, 'E06', 'E06_Alarm_Configuration.png'));

  await navigate(page, 'Device Management');
  await page.waitForTimeout(500);
  const highLoad = page.getByRole('button', { name: /High Load & Threshold Breach/ }).first();
  await highLoad.click();
  await page.waitForTimeout(1600);
  await navigate(page, 'Alarm Management');
  await page.waitForTimeout(900);
  captures.push(await capture(page, 'E07', 'E07_Alarm_History.png'));

  await navigate(page, 'Load Control');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Switch Load ON', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm Switch ON', exact: true }).click();
  await page.waitForTimeout(900);
  captures.push(await capture(page, 'E08A', 'E08A_Relay_ON.png'));

  await page.getByRole('button', { name: 'Switch Load OFF', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm Switch OFF', exact: true }).click();
  await page.waitForTimeout(900);
  captures.push(await capture(page, 'E08B', 'E08B_Relay_OFF.png'));

  await navigate(page, 'Device Management');
  await page.waitForTimeout(900);
  captures.push(await capture(page, 'E09', 'E09_Device_Connectivity.png'));

  await navigate(page, 'Hardware Architecture');
  await page.waitForTimeout(1000);
  captures.push(await capture(page, 'E10', 'E10_Hardware_Architecture.png'));

  await navigate(page, 'Anomaly Detection');
  await page.waitForTimeout(900);
  captures.push(await capture(page, 'E11', 'E11_Anomaly_Detection.png'));

  await navigate(page, 'Assignment Evidence');
  await page.waitForTimeout(1000);
  captures.push(await capture(page, 'E12', 'E12_Load_Conditions.png'));

  await navigate(page, 'Hardware Architecture');
  await page.waitForTimeout(700);
  captures.push(await capture(page, 'E13', 'E13_Communication_Architecture.png'));
} finally {
  await browser.close();
}

const capturedIds = new Set(captures.map((item) => item.id));
const generatedAt = new Date().toISOString();

const csvRows = [
  'evidence_id,filename,title,assignment_task,status,data_source,classification',
  ...evidence.map((row) => {
    const [id, filename, title, task, dataSource, classification] = row;
    const status = capturedIds.has(id) ? 'captured' : 'failed';
    const esc = (value) => `"${String(value).replace(/"/g, '""')}"`;
    return [id, filename, esc(title), esc(task), status, esc(dataSource), esc(classification)].join(',');
  }),
];
fs.writeFileSync(path.join(evidenceDir, 'Evidence_Index.csv'), `${csvRows.join('\n')}\n`, 'utf8');

const md = [
  '# Smart Energy Monitoring & Management - Assignment Evidence Index',
  '',
  `- Generated: ${generatedAt}`,
  `- Capture viewport: 1600 x 1000`,
  `- Captured screenshots: ${captures.length} / ${evidence.length}`,
  '- Mode: DEMO MODE (simulated telemetry)',
  '',
  '| Evidence ID | Filename | Description | Assignment Reference | Data Source | Capture Status |',
  '| --- | --- | --- | --- | --- | --- |',
  ...evidence.map((row) => {
    const [id, filename, title, task, dataSource, classification] = row;
    const status = capturedIds.has(id) ? 'CAPTURED' : 'FAILED';
    return `| ${id} | \`${filename}\` | ${title} | ${task} | ${dataSource}; ${classification} | ${status} |`;
  }),
  '',
  '## Remaining Hardware / Firmware Gaps',
  '',
  '- Physical HLW8110 metrology and load calibration requires a wired ESP32 and calibrated instruments.',
  '- GPIO4 relay and circuit-breaker physical behavior require bench verification and auxiliary feedback.',
  '- Live ESP32 LAN/HTTP REST testing requires network routing to the physical device.',
  '- MQTT is not implemented in the supplied firmware and remains Not Configured.',
  '- Modbus RTU is not implemented by the current HLW8110 communication path.',
  '- Physical severe Z-Score relay cutoff testing requires a powered live load and firmware logging.',
  '',
];
fs.writeFileSync(path.join(evidenceDir, 'Evidence_Index.md'), md.join('\n'), 'utf8');

const zip = new JSZip();
for (const file of fs.readdirSync(evidenceDir)) {
  if (file.endsWith('.png') || file === 'Evidence_Index.md' || file === 'Evidence_Index.csv') {
    zip.file(file, fs.readFileSync(path.join(evidenceDir, file)));
  }
}
fs.mkdirSync(path.dirname(zipPath), { recursive: true });
fs.writeFileSync(zipPath, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));

console.log(`Evidence package: ${zipPath}`);
console.log(`Index: ${path.join(evidenceDir, 'Evidence_Index.md')}`);
