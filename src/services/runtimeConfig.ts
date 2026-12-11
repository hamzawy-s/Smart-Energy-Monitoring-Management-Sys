/**
 * Stores browser MQTT credentials in JavaScript memory only. A page reload clears
 * them; they are never written to localStorage, server persistence, or a Vite bundle.
 */
let mqttCredentials = { username: '', password: '' };

export function setRuntimeMqttCredentials(username: string, password: string): void {
  mqttCredentials = { username, password };
}

export function getRuntimeMqttCredentials(): { username: string; password: string } {
  return { ...mqttCredentials };
}
