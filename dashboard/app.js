const els = {
  overallStatus: document.querySelector("#overallStatus"),
  lastChecked: document.querySelector("#lastChecked"),
  interval: document.querySelector("#interval"),
  emailStatus: document.querySelector("#emailStatus"),
  refreshButton: document.querySelector("#refreshButton"),
  checkButton: document.querySelector("#checkButton"),
  targetSummary: document.querySelector("#targetSummary"),
  dateCards: document.querySelector("#dateCards"),
  runCount: document.querySelector("#runCount"),
  history: document.querySelector("#history"),
  logs: document.querySelector("#logs"),
  logState: document.querySelector("#logState"),
};

const dateFormatter = new Intl.DateTimeFormat("zh-Hans-HK", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function localTime(iso) {
  if (!iso) return "-";
  return dateFormatter.format(new Date(iso));
}

function ageMinutes(iso) {
  if (!iso) return Infinity;
  return Math.round((Date.now() - new Date(iso).getTime()) / 60000);
}

function statusClass(item) {
  if (item?.available) return "available";
  if (/possible/i.test(item?.status || "")) return "possible";
  return "sold";
}

function statusLabel(item) {
  if (item?.available) return "有票";
  if (/possible/i.test(item?.status || "")) return "可能有票";
  return item?.status || "未知";
}

function renderDates(latest, config) {
  const results = latest?.results || [];
  const byDate = new Map(results.map((item) => [item.isoDate, item]));
  const dates = config.targetDates || [];

  els.dateCards.innerHTML = dates.map((isoDate) => {
    const item = byDate.get(isoDate) || { isoDate, status: "未检查", available: false };
    const kind = statusClass(item);
    const details = item.details || "等待下一次检查结果。";
    return `
      <article class="date-card ${kind}">
        <div class="date-top">
          <div>
            <div class="date-main">${isoDate}</div>
            <div class="date-meta">${item.auDate || "-"}</div>
          </div>
          <span class="badge ${kind}">${statusLabel(item)}</span>
        </div>
        <div class="date-details">${escapeHtml(details)}</div>
      </article>
    `;
  }).join("");
}

function renderHistory(runs) {
  const lastRuns = [...(runs || [])].slice(-8).reverse();
  els.runCount.textContent = `${runs?.length || 0} 次`;

  if (lastRuns.length === 0) {
    els.history.innerHTML = `<div class="history-meta">暂无运行记录。</div>`;
    return;
  }

  els.history.innerHTML = lastRuns.map((run) => {
    const chips = (run.results || []).map((item) => {
      const cls = item.available ? "available" : "";
      const text = `${item.isoDate.slice(5)} ${item.available ? "有票" : item.status || "无票"}`;
      return `<span class="mini ${cls}">${escapeHtml(text)}</span>`;
    }).join("");
    return `
      <div class="history-row">
        <div class="history-meta">${localTime(run.checkedAt)}</div>
        <div class="history-result">${chips}</div>
      </div>
    `;
  }).join("");
}

function renderStatus(data) {
  const latest = data.latest;
  const config = data.config;
  const minutes = ageMinutes(latest?.checkedAt);
  const anyAvailable = latest?.results?.some((item) => item.available);

  els.overallStatus.textContent = anyAvailable ? "发现可用" : latest?.ok ? "运行正常" : "等待数据";
  els.lastChecked.textContent = latest?.checkedAt ? `${localTime(latest.checkedAt)} (${minutes} 分钟前)` : "-";
  els.interval.textContent = `${config.intervalMinutes} 分钟`;
  els.emailStatus.textContent = config.emailConfigured ? "Gmail 已配置" : "未配置";
  els.targetSummary.textContent = `${config.adults} Adult`;
  els.logState.textContent = data.logs.stderr ? "有错误日志" : "无错误日志";
  els.logs.textContent = [data.logs.stderr, data.logs.stdout].filter(Boolean).join("\n\n") || "暂无日志。";

  renderDates(latest, config);
  renderHistory(data.runs || []);
}

async function refresh() {
  els.refreshButton.disabled = true;
  try {
    const response = await fetch("/api/status");
    renderStatus(await response.json());
  } finally {
    els.refreshButton.disabled = false;
  }
}

async function checkNow() {
  els.checkButton.disabled = true;
  els.checkButton.textContent = "检查中";
  try {
    await fetch("/api/check-now", { method: "POST" });
    await refresh();
  } finally {
    els.checkButton.disabled = false;
    els.checkButton.innerHTML = `<span aria-hidden="true">▶</span>立即检查`;
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

els.refreshButton.addEventListener("click", refresh);
els.checkButton.addEventListener("click", checkNow);
refresh();
setInterval(refresh, 60000);
