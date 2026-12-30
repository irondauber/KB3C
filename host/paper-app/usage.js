const fs = require("fs");
const path = require("path");
const https = require("https");
const osHomedir = require("os");
const { execFileSync } = require("child_process");

function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}

function ymd(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function remain(used) {
  if (typeof used !== "number" || !Number.isFinite(used)) return null;
  return Math.max(0, Math.min(100, Math.round(100 - used)));
}

function readJson(file) {
  try {
    let text = fs.readFileSync(file, "utf8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return JSON.parse(text);
  } catch (err) {
    return null;
  }
}

function finishHttp(status, text, error) {
  let json = null;
  try { json = JSON.parse(text); } catch (err) { json = null; }
  return { status: status || 0, json, text: text || "", error: error || "" };
}

function nodeRequest(url, opts) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const body = opts.body || null;
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + u.search,
      method: opts.method || "GET",
      headers: opts.headers || {},
      timeout: 20000
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(finishHttp(res.statusCode, Buffer.concat(chunks).toString("utf8"))));
    });
    req.on("timeout", () => {
      req.destroy();
      resolve(finishHttp(0, "", "超时"));
    });
    req.on("error", (err) => resolve(finishHttp(0, "", (err && err.code) || "连不上")));
    if (body) req.write(body);
    req.end();
  });
}

function browserRequest(url, opts) {
  return new Promise((resolve) => {
    let net;
    try { net = require("electron").net; } catch (err) { net = null; }
    if (!net || !net.request) {
      resolve(finishHttp(0, "", "没有浏览器网络"));
      return;
    }
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const req = net.request({
      url,
      method: opts.method || "GET",
      redirect: "error"
    });
    const headers = opts.headers || {};
    Object.keys(headers).forEach((key) => {
      if (String(key).toLowerCase() === "content-length") return;
      req.setHeader(key, headers[key]);
    });
    const timer = setTimeout(() => {
      try { req.abort(); } catch (err) {}
      done(finishHttp(0, "", "超时"));
    }, 20000);
    req.on("response", (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(Buffer.from(c)));
      res.on("end", () => {
        clearTimeout(timer);
        done(finishHttp(res.statusCode, Buffer.concat(chunks).toString("utf8")));
      });
      res.on("error", (err) => {
        clearTimeout(timer);
        done(finishHttp(0, "", (err && err.message) || "连不上"));
      });
    });
    req.on("error", (err) => {
      clearTimeout(timer);
      const msg = (err && (err.code || err.message)) || "连不上";
      done(finishHttp(0, "", String(msg).replace(/^net::/, "")));
    });
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

const { parentPort, workerData } = require("worker_threads");
const pending = new Map();
let requestId = 0;
if (parentPort && workerData === "usage") {
  parentPort.on("message", (msg) => {
    if (!msg || !pending.has(msg.id)) return;
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  });
}

function request(url, opts) {
  if (parentPort && workerData === "usage") {
    return new Promise((resolve) => {
      const id = ++requestId;
      pending.set(id, resolve);
      parentPort.postMessage({ http: { id, url, opts } });
    });
  }
  if (process.versions && process.versions.electron) return browserRequest(url, opts || {});
  return nodeRequest(url, opts || {});
}

function jwtExp(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(Buffer.from(part, "base64").toString("utf8"));
    return json.exp || 0;
  } catch (err) {
    return 0;
  }
}

function jwtClaim(token, pathKeys) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    let json = JSON.parse(Buffer.from(part, "base64").toString("utf8"));
    for (const key of pathKeys) {
      json = json && json[key];
    }
    return json || "";
  } catch (err) {
    return "";
  }
}

function home() {
  return process.env.USERPROFILE || process.env.HOME || osHomedir.homedir();
}

function cursorDb() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  const candidates = [
    path.join(appData, "Cursor", "User", "globalStorage", "state.vscdb"),
    path.join(local, "Cursor", "User", "globalStorage", "state.vscdb"),
    path.join(h, "Library", "Application Support", "Cursor", "User", "globalStorage", "state.vscdb"),
    path.join(h, ".config", "Cursor", "User", "globalStorage", "state.vscdb")
  ];
  return candidates.find((p) => fs.existsSync(p)) || "";
}

function sqliteBin() {
  const win = process.platform === "win32";
  const name = win ? "sqlite3.exe" : "sqlite3";
  const cands = [];
  if (process.resourcesPath) {
    cands.push(path.join(process.resourcesPath, name));
  }
  cands.push(path.join(__dirname, "vendor", name));
  try {
    cands.push(path.join(path.dirname(process.execPath || ""), name));
  } catch (err) {}
  for (const p of cands) {
    if (p && fs.existsSync(p)) return p;
  }
  /* Linux/mac：用系统 sqlite3；Windows 打包应自带 sqlite3.exe */
  return win ? "" : "sqlite3";
}

function normalizeSqliteOut(out) {
  return String(out || "").replace(/^\uFEFF/, "").trim();
}

function sqliteItemValueViaCli(dbPath, key) {
  const bin = sqliteBin();
  if (!bin) return "";
  const safeKey = String(key).replace(/'/g, "''");
  const sql = "SELECT value FROM ItemTable WHERE key='" + safeKey + "';";
  const opts = {
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
    timeout: 3000,
    windowsHide: true
  };
  try {
    return normalizeSqliteOut(execFileSync(bin, ["-readonly", dbPath, sql], opts));
  } catch {
    return "";
  }
}

// The desktop programs own their login sessions. Never replace or rotate their credentials.
function cursorToken(dbPath) {
  const access = sqliteItemValueViaCli(dbPath, "cursorAuth/accessToken");
  const exp = jwtExp(access);
  return access.startsWith("eyJ") && (!exp || exp * 1000 > Date.now()) ? access : "";
}

async function readCursor() {
  const db = cursorDb();
  if (!db) return { error: "没找到 Cursor" };
  if (!sqliteBin() && process.platform === "win32") {
    return { error: "缺少 sqlite3，无法读取 Cursor 登录" };
  }
  const token = cursorToken(db);
  if (!token) return { error: "Cursor 未登录" };
  const res = await request("https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      "Connect-Protocol-Version": "1",
      "Content-Length": 2
    },
    body: "{}"
  });
  const plan = res.json && res.json.planUsage;
  if (!plan) {
    if (res.status === 401 || res.status === 403) return { error: "Cursor 登录已过期" };
    return { error: "Cursor 用量没读到" };
  }
  let used = plan.totalPercentUsed;
  if (typeof used !== "number" && plan.limit > 0 && Number.isFinite(plan.remaining)) {
    used = ((plan.limit - plan.remaining) / plan.limit) * 100;
  }
  const tokens = remain(used);
  const reset = res.json.billingCycleEnd ? ymd(Number(res.json.billingCycleEnd)) : null;
  if (tokens === null || !reset) return { error: "Cursor 用量没读到" };
  return { tokens, reset, source: "online" };
}

function claudeDesktopDirs() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  const dirs = [
    path.join(appData, "Claude"),
    path.join(h, ".config", "Claude"),
    path.join(h, "Library", "Application Support", "Claude"),
    path.join(local, "Claude"),
    path.join(local, "Claude-Data")
  ];
  /* MSIX 商店版会虚拟化到 Packages\...\LocalCache\Roaming\Claude */
  const pkg = path.join(local, "Packages");
  try {
    fs.readdirSync(pkg).forEach((name) => {
      if (!/^Claude/i.test(name) && !/^Anthropic/i.test(name)) return;
      dirs.push(path.join(pkg, name, "LocalCache", "Roaming", "Claude"));
      dirs.push(path.join(pkg, name, "LocalCache", "Roaming", "Claude-3p"));
    });
  } catch (err) {}
  return dirs;
}

function claudeDesktopSignedIn(dir) {
  if (!dir || !fs.existsSync(dir)) return false;
  const cfg = path.join(dir, "config.json");
  const hist = path.join(dir, "plan-usage-history.json");
  if (fs.existsSync(hist)) return true;
  if (!fs.existsSync(cfg)) return false;
  try {
    const text = fs.readFileSync(cfg, "utf8");
    return text.includes("oauth:tokenCache");
  } catch (err) {
    return false;
  }
}

/* 桌面客户端约每 5 分钟写入，无需解密 token */
function readClaudeDesktopHistory() {
  let best = null;
  let signedIn = false;
  claudeDesktopDirs().forEach((dir) => {
    if (claudeDesktopSignedIn(dir)) signedIn = true;
    const file = path.join(dir, "plan-usage-history.json");
    const data = readJson(file);
    if (!data) return;
    const samples = Array.isArray(data.samples) ? data.samples : null;
    let used = null;
    let at = 0;
    let which = "sd";
    if (samples && samples.length) {
      const last = samples[samples.length - 1];
      const u = (last && last.u) || last || {};
      const fh = typeof u.fh === "number" ? u.fh : null;
      const sd = typeof u.sd === "number" ? u.sd : null;
      const so = typeof u.so === "number" ? u.so : null;
      const sn = typeof u.sn === "number" ? u.sn : null;
      const vals = [
        { k: "fh", v: fh },
        { k: "sd", v: sd },
        { k: "so", v: so },
        { k: "sn", v: sn }
      ].filter((x) => typeof x.v === "number");
      if (!vals.length) return;
      vals.sort((a, b) => b.v - a.v);
      used = vals[0].v;
      which = vals[0].k;
      at = Number(last.t) || Date.parse(last.t) || 0;
      if (at && at < 1e12) at *= 1000;
    } else if (typeof data.fh === "number" || typeof data.sd === "number") {
      const fh = typeof data.fh === "number" ? data.fh : -1;
      const sd = typeof data.sd === "number" ? data.sd : -1;
      used = Math.max(fh, sd);
      which = fh >= sd ? "fh" : "sd";
      try { at = fs.statSync(file).mtimeMs; } catch (err) { at = Date.now(); }
    }
    if (used === null) return;
    /* 样本超过 2 小时视为过期 */
    if (at && Date.now() - at > 2 * 3600 * 1000) return;
    if (at > 0 && (!best || at > best.at)) best = { used, which, at };
  });
  if (!best) {
    return signedIn
      ? { error: "Claude 桌面已登录，请保持客户端打开一会再刷新" }
      : null;
  }
  const tokens = remain(best.used);
  // History contains no reset timestamp. Leave it unknown, including on USB.
  const seconds = best.which === "fh" ? 18000 : 604800;
  return tokens === null ? null : { tokens, at: best.at, seconds, source: "local" };
}

async function readClaudeFromCliCredentials() {
  const file = path.join(home(), ".claude", ".credentials.json");
  const creds = readJson(file);
  const token = creds && creds.claudeAiOauth && creds.claudeAiOauth.accessToken;
  if (!token) return null;
  const res = await request("https://api.anthropic.com/api/oauth/usage", {
    headers: {
      Authorization: "Bearer " + token,
      "anthropic-beta": "oauth-2025-04-20"
    }
  });
  const windows = [res.json && res.json.five_hour, res.json && res.json.seven_day].filter(Boolean);
  let best = null;
  windows.forEach((w) => {
    if (typeof w.utilization !== "number") return;
    if (!best || w.utilization > best.utilization) best = w;
  });
  if (!best) return { error: "Claude 用量接口没返回数据" };
  const tokens = remain(best.utilization);
  const reset = ymd(Date.parse(best.resets_at));
  if (tokens === null || !reset) return { error: "Claude 用量没读到" };
  const periods = windows.map(w => ({
    tokens: remain(w.utilization), seconds: w === res.json.five_hour ? 18000 : 604800,
    reset: ymd(Date.parse(w.resets_at))
  })).filter(w => w.tokens !== null);
  return { tokens, reset, periods, source: "online", seconds: best === res.json.five_hour ? 18000 : 604800 };
}

async function readClaude() {
  /* 1) 桌面客户端采样文件（网页/桌面登录都会写，无需 CLI） */
  const desktop = readClaudeDesktopHistory();
  if (desktop && !desktop.error) return desktop;
  /* 2) Claude Code CLI 凭据 + 官方 usage API */
  const cli = await readClaudeFromCliCredentials();
  if (cli && !cli.error) return cli;
  if (cli && cli.error) return cli;
  if (desktop && desktop.error) return desktop;
  return { error: "Claude 未登录（需桌面客户端或 Claude Code）" };
}

function codexAuthCandidates() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  return [
    process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, "auth.json") : "",
    path.join(h, ".codex", "auth.json"),
    path.join(h, ".config", "codex", "auth.json"),
    path.join(h, "Library", "Application Support", "Codex", "auth.json"),
    path.join(h, "Library", "Application Support", "OpenAI", "Codex", "auth.json"),
    path.join(appData, "Codex", "auth.json"),
    path.join(local, "Codex", "auth.json"),
    path.join(local, "OpenAI", "Codex", "auth.json")
  ].filter(Boolean);
}

function loadCodexAuth() {
  for (const file of codexAuthCandidates()) {
    if (!fs.existsSync(file)) continue;
    const data = readJson(file);
    if (!data) continue;
    const tokens = data.tokens || data;
    const access = tokens.access_token || data.access_token;
    if (access) return { tokens, access };
  }
  return null;
}

function asNum(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function windowFrom(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const used = asNum(obj.used_percent != null ? obj.used_percent : obj.usedPercent);
  if (used === null || used < 0) return null;
  let seconds = asNum(obj.limit_window_seconds != null ? obj.limit_window_seconds : obj.limitWindowSeconds) || 0;
  const minutes = asNum(obj.window_minutes != null ? obj.window_minutes : (obj.windowDurationMins != null ? obj.windowDurationMins : obj.window_duration_mins)) || 0;
  if (!seconds && minutes) seconds = minutes * 60;
  let resetAt = asNum(obj.reset_at != null ? obj.reset_at : (obj.resetAt != null ? obj.resetAt : (obj.resets_at != null ? obj.resets_at : obj.resetsAt))) || 0;
  if (resetAt > 1e12) resetAt = Math.floor(resetAt / 1000);
  const after = asNum(obj.reset_after_seconds != null ? obj.reset_after_seconds : obj.resetAfterSeconds) || 0;
  return { used, seconds, resetAt, after };
}

function collectWindows(node, out, depth) {
  if (!node || depth > 7) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collectWindows(item, out, depth + 1));
    return;
  }
  if (typeof node !== "object") return;
  const win = windowFrom(node);
  if (win) out.push(win);
  Object.keys(node).forEach((key) => {
    if (key === "credits" || key === "info") return;
    const child = node[key];
    if (child && typeof child === "object") collectWindows(child, out, depth + 1);
  });
}

function pickCodexWindow(root) {
  const windows = [];
  collectWindows(root, windows, 0);
  if (!windows.length) return null;
  /* 桌面 Free 显示的是「1 个月」。有月窗口就用它，否则用最长的。 */
  const month = windows.filter((w) => w.seconds >= 20 * 24 * 3600);
  const pool = month.length ? month : windows.slice();
  pool.sort((a, b) => (b.seconds || 0) - (a.seconds || 0));
  return pool[0];
}

function usageFromWindow(best, at = Date.now()) {
  if (!best) return null;
  const left = remain(best.used);
  let resetMs = (best.resetAt || 0) * 1000;
  if (!resetMs && best.after > 0) resetMs = at + best.after * 1000;
  const reset = resetMs > 0 ? ymd(resetMs) : null;
  if (left === null) return null;
  return { tokens: left, reset, seconds: best.seconds };
}

function tailText(file, bytes) {
  let fd;
  try {
    const size = fs.statSync(file).size;
    if (!size) return "";
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fd = fs.openSync(file, "r");
    fs.readSync(fd, buf, 0, buf.length, start);
    return buf.toString("utf8");
  } catch (err) {
    return "";
  } finally {
    if (fd) {
      try { fs.closeSync(fd); } catch (err) {}
    }
  }
}

// Only parse actual quota events. Arbitrary text (including prompts and tool output)
// may contain percentages or copied API payloads, but is never a quota sample.
function codexUsage(root, at = Date.now()) {
  const best = usageFromWindow(pickCodexWindow(root), at);
  if (!best) return null;
  const windows = [];
  collectWindows(root, windows, 0);
  const periods = new Map();
  for (const w of windows) {
    const row = usageFromWindow(w, at);
    if (row && row.seconds && !periods.has(row.seconds)) periods.set(row.seconds, row);
  }
  return { ...best, at, periods: [...periods.values()].sort((a, b) => a.seconds - b.seconds) };
}

function parseCodexSamples(text) {
  const rows = text.split("\n");
  for (let ix = rows.length - 1; ix >= 0; ix--) {
    if (!rows[ix].includes('"rate_limits"')) continue;
    let event;
    try { event = JSON.parse(rows[ix]); } catch { continue; }
    const data = event?.payload;
    if (event?.type !== "event_msg" || data?.type !== "token_count" || !data.rate_limits) continue;
    const at = Date.parse(event.timestamp);
    if (!Number.isFinite(at) || at > Date.now() + 1000) continue;
    const limits = data.rate_limits;
    const quota = codexUsage([limits.primary, limits.secondary], at);
    if (quota) return { ...quota, source: "local" };
  }
  return null;
}

function readCodexLocal() {
  const { recentCodexSessions } = require("./task");
  let latest = null;
  for (const file of recentCodexSessions().slice(0, 8)) {
    if (latest && file.mtime < latest.at) break;
    const sample = parseCodexSamples(tailText(file.full, 1024 * 1024));
    if (sample && (!latest || latest.at < sample.at)) latest = sample;
  }
  return latest;
}

async function fetchCodexUsage(access, account) {
  const headers = {
    Authorization: "Bearer " + access,
    Accept: "application/json",
    "User-Agent": "codex-cli/0.99.0",
    Origin: "https://chatgpt.com",
    Referer: "https://chatgpt.com/"
  };
  if (account) headers["ChatGPT-Account-Id"] = String(account);
  let res = await request("https://chatgpt.com/backend-api/wham/usage", { headers });
  if ((!res.json || !pickCodexWindow(res.json)) && res.status !== 401 && res.status !== 403) {
    res = await request("https://chatgpt.com/backend-api/codex/usage", { headers });
  }
  return res;
}

async function readCodex() {
  // Only scan session files when live readings are unavailable.
  const auth = loadCodexAuth();
  if (!auth) {
    return readCodexLocal() || { error: "Codex 未登录" };
  }
  const access = auth.access;
  const account = auth.tokens.account_id
    || jwtClaim(access, ["https://api.openai.com/auth", "chatgpt_account_id"]);
  // When the owner's session expires, fall back to timestamped local samples.
  const exp = jwtExp(access);
  const res = exp && exp * 1000 <= Date.now() ? { status: 401 } : await fetchCodexUsage(access, account);
  const live = res.status === 200 ? codexUsage(res.json?.rate_limit || res.json?.rateLimit || res.json) : null;
  if (live) return { ...live, source: "online" };
  const local = readCodexLocal();
  if (local) return local;
  if (res.status === 401 || res.status === 403) {
    return { error: "Codex 登录已过期，请在 Codex 里重新登录" };
  }
  if (!res.status) return { error: "Codex 用量接口连不上" + (res.error ? "（" + res.error + "）" : "") };
  return { error: "Codex 用量接口 " + res.status };
}

function pollUsage(emit, running, readers = { Claude: readClaude, Codex: readCodex, Cursor: readCursor }) {
  return Promise.all(Object.entries(readers).map(async ([name, read]) => {
    if (running.has(name)) return;
    running.add(name);
    let row;
    try { row = await read(); }
    catch { row = { error: "Unavailable" }; }
    finally { running.delete(name); }
    emit(name, row || { error: "Unavailable" });
  }));
}

module.exports = { pollUsage, browserRequest, parseCodexSamples, codexUsage };
