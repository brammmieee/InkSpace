// Node only. Keep host-specific paths and addresses out of the browser bundle.
export const server = {
  loopback: "127.0.0.1",
  port: Number(process.env.PORT || 4317),
  jsonLimit: "24mb",
  modelLimit: "300mb",
  errorLength: 400,
  heartbeatMs: 15000,
  clientIdLength: 40,
  browserTimeoutMs: 10000,
  directory: process.env.MARKUP_DIR || "data",
  projectName: process.env.MARKUP_NAME || "My project",
};
export const host = `${server.loopback}:${server.port}`;
export const origin = `http://${host}`;
export const networks = [
  {
    name: "netbird",
    address: process.env.MARKUP_NETBIRD_IP,
    directory: process.env.MARKUP_NETBIRD_TLS_DIR,
    prefix: 16,
  },
  {
    name: "wifi",
    address: process.env.MARKUP_WIFI_IP,
    directory: process.env.MARKUP_TLS_DIR,
    prefix: 24,
  },
];
export const sharing = {
  port: Number(process.env.MARKUP_HTTPS_PORT || 4318),
  sessionMs: 30 * 24 * 60 * 60 * 1000,
  codeBytes: 16,
  secretBytes: 32,
  qr: { scale: 8, margin: 4 },
};
