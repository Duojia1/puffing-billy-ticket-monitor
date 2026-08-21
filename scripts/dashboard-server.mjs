import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { getConfig, loadDotEnv } from "./puffing-billy-monitor-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "dashboard");
const statePath = path.join(rootDir, "work", "monitor-state.json");
const outLogPath = path.join(rootDir, "work", "logs", "launchd.out.log");
const errLogPath = path.join(rootDir, "work", "logs", "launchd.err.log");
const nodePath = process.execPath;
const checkScript = path.join(rootDir, "scripts", "check-puffing-billy.mjs");
const port = Number(process.env.PBR_DASHBOARD_PORT || "4177");

let checkInFlight = null;

function sendJson(response, statusCode, body) {
  const payload = JSON.stringify(body, null, 2);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(payload);
}

function sendText(response, statusCode, body, contentType = "text/plain; charset=utf-8") {
  response.writeHead(statusCode, {
    "content-type": contentType,
    "cache-control": "no-store",
  });
  response.end(body);
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function tail(filePath, maxLines = 160) {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return content.split(/\r?\n/).slice(-maxLines).join("\n").trim();
  } catch {
    return "";
  }
}

function runCheckNow() {
  if (checkInFlight) return checkInFlight;

  checkInFlight = new Promise((resolve) => {
    const child = spawn(nodePath, [checkScript], {
      cwd: rootDir,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      checkInFlight = null;
      resolve({ code, ok: code === 0, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });

  return checkInFlight;
}

async function statusPayload() {
  await loadDotEnv();
  const config = getConfig();
  const state = await readJson(statePath, { notified: {}, runs: [] });
  const runs = Array.isArray(state.runs) ? state.runs : [];
  const latest = runs[runs.length - 1] || null;

  return {
    config: {
      targetDates: config.targetDates,
      adults: config.adults,
      intervalMinutes: config.intervalMinutes,
      emailConfigured: Boolean(config.emailUser && config.emailPass && config.emailTo),
    },
    latest,
    runs,
    notified: state.notified || {},
    logs: {
      stdout: await tail(outLogPath),
      stderr: await tail(errLogPath, 80),
    },
    dashboard: {
      checkInFlight: Boolean(checkInFlight),
      generatedAt: new Date().toISOString(),
    },
  };
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const resolvedPath = path.resolve(publicDir, `.${pathname}`);

  if (!resolvedPath.startsWith(publicDir)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  try {
    const content = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath);
    const contentType = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml; charset=utf-8",
    }[ext] || "application/octet-stream";
    response.writeHead(200, { "content-type": contentType });
    response.end(content);
  } catch {
    sendText(response, 404, "Not found");
  }
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.method === "GET" && request.url.startsWith("/api/status")) {
      sendJson(response, 200, await statusPayload());
      return;
    }

    if (request.method === "POST" && request.url.startsWith("/api/check-now")) {
      const result = await runCheckNow();
      sendJson(response, result.ok ? 200 : 500, result);
      return;
    }

    if (request.method === "GET") {
      await serveStatic(request, response);
      return;
    }

    sendText(response, 405, "Method not allowed");
  } catch (error) {
    sendJson(response, 500, { ok: false, error: error.stack || String(error) });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Puffing Billy dashboard: http://127.0.0.1:${port}`);
});
