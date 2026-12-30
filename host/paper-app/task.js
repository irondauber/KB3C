const fs = require("fs");
const path = require("path");

const IDLE = 0;
const BUSY = 1;
const DONE = 2;

/* 停写几秒还不算结束。Codex 要看到这一轮 task_complete 才亮蓝色。 */
const BUSY_WINDOW_MS = 12000;
const DONE_HOLD_MS = 15000;
const OPEN_TURN_MAX_MS = 3 * 60 * 1000;
const phase = { Claude: IDLE, Codex: IDLE, Cursor: IDLE };
const doneAt = { Claude: 0, Codex: 0, Cursor: 0 };

function home() {
  return process.env.USERPROFILE || process.env.HOME || "";
}

function exists(p) {
  try { return !!(p && fs.existsSync(p)); } catch (err) { return false; }
}

function keepNewest(out, item) {
  out.push(item);
  if (out.length <= 24) return;
  out.sort((a, b) => b.mtime - a.mtime);
  out.length = 16;
}

function newestUnder(dir, pred, depth, out) {
  if (!dir || depth > 6) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const name = entry.name;
    const full = path.join(dir, name);
    if (entry.isDirectory()) {
      if (!/^(?:node_modules|\.git|cache|code cache|gpucache|cache_storage|extensions|service worker)$/i.test(name)) {
        newestUnder(full, pred, depth + 1, out);
      }
    } else if (entry.isFile() && pred(name)) {
      try {
        const st = fs.statSync(full);
        if (pred(name, st)) keepNewest(out, { full, mtime: st.mtimeMs });
      } catch { /* session rotated */ }
    }
  }
}

function anyRecent(dirs, pred, winMs) {
  const found = [];
  (dirs || []).forEach((dir) => {
    if (!exists(dir)) return;
    newestUnder(dir, pred, 0, found);
  });
  found.sort((a, b) => b.mtime - a.mtime);
  return found.slice(0, 12).some((f) => Date.now() - f.mtime < winMs);
}

function cursorRoots() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  return [
    path.join(h, ".cursor", "projects"),
    path.join(appData, "Cursor"),
    path.join(local, "Cursor")
  ];
}

function detectCursorBusy() {
  return anyRecent(cursorRoots(), (name, st) => {
    return (name.endsWith(".jsonl") && (!st || st.size > 32)) || name === "store.db" || name.endsWith(".vscdb-wal");
  }, BUSY_WINDOW_MS);
}

function claudeRoots() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  return [
    path.join(h, ".claude"),
    path.join(appData, "Claude"),
    path.join(local, "AnthropicClaude"),
    path.join(local, "Claude")
  ];
}

function detectClaudeBusy() {
  return anyRecent(claudeRoots(), (name, st) => {
    if (st && st.size > 80 * 1024 * 1024) return false;
    return name.endsWith(".json") || name.endsWith(".jsonl") || name.endsWith(".log") ||
      name.includes("plan-usage") || name.includes("session");
  }, BUSY_WINDOW_MS);
}

function recentCodexSessions() {
  const h = home();
  const appData = process.env.APPDATA || path.join(h, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA || path.join(h, "AppData", "Local");
  const roots = [
    process.env.CODEX_HOME || path.join(h, ".codex"),
    path.join(local, "OpenAI", "Codex"),
    path.join(appData, "Codex"),
    path.join(local, "Codex")
  ];
  const found = [];
  for (const root of roots) {
    newestUnder(path.join(root, "sessions"), (name, st) =>
      /^rollout.*\.jsonl$/i.test(name) && (!st || st.size >= 2), 0, found);
  }
  return found.sort((a, b) => b.mtime - a.mtime);
}

function eventAt(ev) {
  const p = ev && ev.payload;
  const raw = ev && (ev.timestamp || ev.ts || (p && (p.timestamp || p.completed_at || p.started_at)));
  if (typeof raw === "number" && raw > 1e12) return raw;
  if (typeof raw === "number" && raw > 1e9) return raw * 1000;
  if (typeof raw === "string") {
    const t = Date.parse(raw.replace(/(\.\d{3})\d+/, "$1"));
    if (!Number.isNaN(t)) return t;
  }
  return 0;
}

function parseLifecycle(line) {
  const s = String(line || "").trim();
  if (!s || (s.indexOf("task_") < 0 && s.indexOf("turn_") < 0)) return null;
  let ev;
  try { ev = JSON.parse(s); } catch (err) { return null; }
  const t = (ev && ev.payload && ev.payload.type) || (ev && ev.type) || "";
  if (t === "task_started" || t === "turn_started") return { state: "open", at: eventAt(ev) };
  if (t === "task_complete" || t === "turn_complete" || t === "turn_aborted") return { state: "closed", at: eventAt(ev) };
  return null;
}

/* 从文件尾往前找最近一条完整的开始或结束。后面的长记录不能把这一轮的开头挡住。 */
function lastCodexTurn(full) {
  let fd = 0;
  try {
    fd = fs.openSync(full, "r");
    let pos = fs.fstatSync(fd).size;
    let leftover = Buffer.alloc(0);
    let scanned = 0;
    while (pos > 0 && scanned < 4 * 1024 * 1024) {
      const n = Math.min(65536, pos);
      pos -= n;
      scanned += n;
      const buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, pos);
      const data = Buffer.concat([buf, leftover]);
      const lines = [];
      let end = data.length;
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i] === 0x0a) {
          lines.push(data.slice(i + 1, end));
          end = i;
        }
      }
      leftover = data.slice(0, end);
      for (let i = 0; i < lines.length; i++) {
        const turn = parseLifecycle(lines[i].toString("utf8"));
        if (turn) return turn;
      }
    }
    if (leftover.length) {
      const turn = parseLifecycle(leftover.toString("utf8"));
      if (turn) return turn;
    }
  } catch (err) {
  } finally {
    if (fd) {
      try { fs.closeSync(fd); } catch (err) {}
    }
  }
  return { state: "", at: 0 };
}

// Reuse the last parsed event until the session changes. Large transcripts are
// tail-read, never discarded based on their total size.
let scanAfter = 0;
let recent = [];
let last = null;

function detectCodex() {
  if (Date.now() >= scanAfter) {
    recent = recentCodexSessions();
    scanAfter = Date.now() + 3200;
  }
  let newest = null;
  for (const file of recent) {
    try {
      const st = fs.statSync(file.full);
      if (!newest || st.mtimeMs > newest.mtime) newest = { full: file.full, size: st.size, mtime: st.mtimeMs };
    } catch { /* moved or archived */ }
  }
  if (!newest) return "idle";
  const same = last && last.full === newest.full;
  if (!same || last.size !== newest.size || last.mtime !== newest.mtime) {
    const grew = same && newest.size > last.size + 32;
    last = { ...newest, turn: lastCodexTurn(newest.full), grew: grew ? Date.now() : (same ? last.grew : 0) };
  }
  const { turn, grew } = last;
  const now = Date.now();
  if (turn.state === "open") {
    const started = turn.at && now - turn.at < OPEN_TURN_MAX_MS;
    const writing = grew && now - grew < OPEN_TURN_MAX_MS;
    if (started || writing) return "busy";
    return "idle";
  }
  if (turn.state === "closed") {
    if (turn.at && now - turn.at < DONE_HOLD_MS) return "done";
    return "idle";
  }
  return "idle";
}

function followCodex() {
  return stepPhase("Codex", detectCodex());
}

function stepPhase(name, kind) {
  if (kind === "busy") {
    phase[name] = BUSY;
    doneAt[name] = 0;
    return BUSY;
  }
  if (kind === "done") {
    if (phase[name] !== DONE) doneAt[name] = Date.now();
    phase[name] = DONE;
    if (Date.now() - doneAt[name] < DONE_HOLD_MS) return DONE;
    phase[name] = IDLE;
    return IDLE;
  }
  if (phase[name] === DONE && Date.now() - doneAt[name] < DONE_HOLD_MS) return DONE;
  phase[name] = IDLE;
  return IDLE;
}

function followWrite(name, busy) {
  if (busy) return stepPhase(name, "busy");
  if ((phase[name] | 0) === BUSY) return stepPhase(name, "done");
  return stepPhase(name, "idle");
}

let otherScan = 0;
let otherStates = { Claude: IDLE, Cursor: IDLE };
function pollTasks() {
  if (Date.now() >= otherScan) {
    otherStates = {
      Claude: followWrite("Claude", detectClaudeBusy()),
      Cursor: followWrite("Cursor", detectCursorBusy())
    };
    otherScan = Date.now() + 3200;
  }
  return { ...otherStates, Codex: followCodex() };
}

module.exports = { pollTasks, recentCodexSessions, IDLE, BUSY, DONE };
