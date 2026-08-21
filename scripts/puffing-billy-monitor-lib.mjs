import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const statePath = path.join(rootDir, "work", "monitor-state.json");

export const bookingUrl = "https://book.puffingbillyrailway.org.au/BookingProduct/AvailabilityBook/?";
export const adultFareCode = "2867_2810";

export function loadDotEnv() {
  return fs.readFile(path.join(rootDir, ".env"), "utf8")
    .then((content) => {
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
        const [key, ...valueParts] = trimmed.split("=");
        process.env[key] = valueParts.join("=").trim();
      }
    })
    .catch(() => {});
}

export function getConfig() {
  const targetDates = (process.env.PBR_TARGET_DATES || "2026-09-02,2026-09-03,2026-09-04")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    targetDates,
    adults: Number(process.env.PBR_ADULTS || "2"),
    intervalMinutes: Number(process.env.PBR_CHECK_INTERVAL_MINUTES || "15"),
    serverChanSendKey: process.env.PBR_SERVERCHAN_SENDKEY || "",
    pushPlusToken: process.env.PBR_PUSHPLUS_TOKEN || "",
    emailHost: process.env.PBR_EMAIL_HOST || "smtp.gmail.com",
    emailPort: Number(process.env.PBR_EMAIL_PORT || "465"),
    emailUser: process.env.PBR_EMAIL_USER || "",
    emailPass: (process.env.PBR_EMAIL_PASS || "").replace(/\s+/g, ""),
    emailTo: process.env.PBR_EMAIL_TO || "",
    headful: String(process.env.PBR_HEADFUL || "false").toLowerCase() === "true",
  };
}

export function toAuDate(isoDate) {
  const [year, month, day] = isoDate.split("-");
  return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
}

function stripHtml(html = "") {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function hasBookableSignal(result) {
  const html = `${result.availabilityHTML || ""} ${result.bookingPage || ""} ${result.categoryHTML || ""}`;
  const text = stripHtml(html).toLowerCase();
  if (!html.trim()) return false;
  if (text.includes("fully booked") || text.includes("unavailable") || text.includes("sold out")) return false;
  return /select|book|available|standard|premium|departure|time/.test(text);
}

function localTimeStamp() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  return `${yyyy}-${mm}-${dd}, ${hh}:${mi}:${ss}.${ms}`;
}

async function postBookingAction(action, body, cookie) {
  const url = `${bookingUrl}&${action}&localtime=${encodeURIComponent(localTimeStamp())}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      "x-requested-with": "XMLHttpRequest",
      "user-agent": "Mozilla/5.0",
      referer: bookingUrl,
      origin: "https://book.puffingbillyrailway.org.au",
      cookie,
    },
    body,
  });

  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { result: "RAW", raw: text };
  }
}

export async function checkAvailability(config = getConfig()) {
  const initial = await fetch(bookingUrl, { headers: { "user-agent": "Mozilla/5.0" } });
  const html = await initial.text();
  const oidToken = html.match(/setCookie\("oidToken",\s*"([^"]+)"/)?.[1] || "";
  const cookie = [
    `currentbrandWAFApplicationBookingProduct=${encodeURIComponent("PUFFING BILLY")}`,
    `oidToken=${encodeURIComponent(oidToken)}`,
  ].join("; ");

  for (let i = 0; i < config.adults; i += 1) {
    const adultResult = await postBookingAction("updateBookingFareQty", `fare=${adultFareCode}&roomtype=&increment=1`, cookie);
    if (adultResult.result !== "OK") throw new Error(`Adult quantity update failed: ${adultResult.result || adultResult.raw || "unknown"}`);
  }

  await postBookingAction("changeBookingFlowStage", "bookingFlowStage=1", cookie);
  const availabilityResult = await postBookingAction("updateAvailability", "BookingCategory=1", cookie);
  if (availabilityResult.result !== "OK" || !Array.isArray(availabilityResult.availability)) {
    throw new Error(`Availability lookup failed: ${availabilityResult.result || availabilityResult.raw || "unknown"}`);
  }

  const results = config.targetDates.map((isoDate) => {
    const auDate = toAuDate(isoDate);
    const found = availabilityResult.availability.find((item) => item.date === auDate);
    const available = found?.status === "Available";
    const detailNames = (found?.detailedAvailability || [])
      .filter((item) => item.available === "Available")
      .map((item) => item.name)
      .join(", ");

    return {
      isoDate,
      auDate,
      available,
      status: found?.status || "Not returned",
      details: detailNames || stripHtml(JSON.stringify(found || {})).slice(0, 500),
    };
  });

  if (results.some((item) => item.status === "Not returned")) {
    for (const result of results.filter((item) => item.status === "Not returned")) {
      const dateResult = await postBookingAction("changeDate", `eventId=1&newDate=${encodeURIComponent(result.auDate)}`, cookie);
      const available = hasBookableSignal(dateResult);
      result.available = available;
      result.status = available ? "Possible availability" : dateResult.valid || dateResult.result || "No availability signal";
      result.details = stripHtml(dateResult.availabilityHTML || dateResult.bookingPage || "").slice(0, 500);
    }
  }

  return { ok: true, checkedAt: new Date().toISOString(), results };
}

export async function readState() {
  try {
    return JSON.parse(await fs.readFile(statePath, "utf8"));
  } catch {
    return { notified: {}, runs: [] };
  }
}

export async function writeState(state) {
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  await fs.writeFile(statePath, JSON.stringify(state, null, 2));
}

export async function notifyWeChat(config, title, message) {
  if (config.serverChanSendKey) {
    const url = `https://sctapi.ftqq.com/${config.serverChanSendKey}.send`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ title, desp: message }),
    });
    return { channel: "ServerChan", ok: response.ok, text: await response.text() };
  }

  if (config.pushPlusToken) {
    const response = await fetch("https://www.pushplus.plus/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: config.pushPlusToken, title, content: message, template: "markdown" }),
    });
    return { channel: "PushPlus", ok: response.ok, text: await response.text() };
  }

  return { channel: "none", ok: false, text: "No WeChat push token configured." };
}

function smtpCommand(socket, command, expectedCodes, label = command || "<connect>") {
  return new Promise((resolve, reject) => {
    let buffer = "";

    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || "";
      if (!/^\d{3} /.test(lastLine)) return;

      socket.off("data", onData);
      const code = Number(lastLine.slice(0, 3));
      if (!expectedCodes.includes(code)) {
        reject(new Error(`SMTP command failed: ${label} => ${buffer.trim()}`));
        return;
      }
      resolve(buffer);
    };

    socket.on("data", onData);
    if (command) socket.write(`${command}\r\n`);
  });
}

function encodeSubject(value) {
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function normalizeEmailBody(message) {
  return message.replace(/\n/g, "\r\n");
}

function emailRecipients(config) {
  return String(config.emailTo || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export async function notifyEmail(config, title, message) {
  const recipients = emailRecipients(config);
  if (!config.emailUser || !config.emailPass || recipients.length === 0) {
    return { channel: "email", ok: false, text: "Gmail SMTP is not configured." };
  }

  const socket = tls.connect({
    host: config.emailHost,
    port: config.emailPort,
    servername: config.emailHost,
  });

  try {
    await smtpCommand(socket, "", [220]);
    await smtpCommand(socket, `EHLO ${config.emailHost}`, [250]);
    await smtpCommand(socket, "AUTH LOGIN", [334]);
    await smtpCommand(socket, Buffer.from(config.emailUser).toString("base64"), [334], "AUTH username");
    await smtpCommand(socket, Buffer.from(config.emailPass).toString("base64"), [235], "AUTH password");
    await smtpCommand(socket, `MAIL FROM:<${config.emailUser}>`, [250]);
    for (const recipient of recipients) {
      await smtpCommand(socket, `RCPT TO:<${recipient}>`, [250, 251], "RCPT TO");
    }
    await smtpCommand(socket, "DATA", [354]);

    const email = [
      `From: Puffing Billy Monitor <${config.emailUser}>`,
      `To: ${recipients.join(", ")}`,
      `Subject: ${encodeSubject(title)}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      normalizeEmailBody(message),
      ".",
      "",
    ].join("\r\n");

    await smtpCommand(socket, email, [250]);
    await smtpCommand(socket, "QUIT", [221]);
    return { channel: "Gmail SMTP", ok: true, text: `Email sent to ${recipients.length} recipient(s).` };
  } finally {
    socket.end();
  }
}

export async function notify(config, title, message) {
  if (config.emailUser || config.emailPass || config.emailTo) {
    return notifyEmail(config, title, message);
  }
  return notifyWeChat(config, title, message);
}

export async function checkAndNotify() {
  await loadDotEnv();
  const config = getConfig();
  const report = await checkAvailability(config);
  const state = await readState();
  const previousRun = Array.isArray(state.runs) ? state.runs.at(-1) : null;
  const previousByDate = new Map((previousRun?.results || []).map((item) => [item.isoDate, item]));
  const newlyAvailable = report.results.filter((item) => item.available && !previousByDate.get(item.isoDate)?.available);

  if (newlyAvailable.length > 0) {
    const lines = newlyAvailable.map((item) => `- ${item.isoDate} (${item.status})`);
    const message = [
      "Puffing Billy 发现目标日期可能有票：",
      "",
      ...lines,
      "",
      `人数：${config.adults} * Adult`,
      `订票页：${bookingUrl}`,
      "",
      "请尽快手动打开网页选票。脚本不会替你下单。",
    ].join("\n");

    const notifyResult = await notify(config, "Puffing Billy 有票提醒", message);
    for (const item of newlyAvailable) {
      state.notified[item.isoDate] = { at: report.checkedAt, status: item.status, notifyResult };
    }
  }

  state.runs = [...(state.runs || []), report].slice(-50);
  await writeState(state);
  return { ...report, newlyAvailable };
}
