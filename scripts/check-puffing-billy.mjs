import { checkAndNotify } from "./puffing-billy-monitor-lib.mjs";

try {
  const report = await checkAndNotify();
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
} catch (error) {
  console.error(error.stack || String(error));
  process.exit(1);
}
