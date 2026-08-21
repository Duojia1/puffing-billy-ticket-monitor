import { checkAndNotify, getConfig, loadDotEnv } from "./puffing-billy-monitor-lib.mjs";

await loadDotEnv();
const config = getConfig();
const intervalMs = Math.max(1, config.intervalMinutes) * 60 * 1000;

async function run() {
  const report = await checkAndNotify();
  const summary = report.results.map((item) => `${item.isoDate}:${item.available ? "available" : "none"}`).join(" ");
  console.log(`[${report.checkedAt}] ${summary}`);
}

await run();
setInterval(() => {
  run().catch((error) => console.error(error.stack || String(error)));
}, intervalMs);
