// Offline protocol tests. No device discovery, account access or network calls.
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const { pollUsage, codexUsage, parseCodexSamples } = require("./usage");

function harness(storage = new Map()) {
  const code = fs.readFileSync(__dirname + "/kb3c.js", "utf8");
  const ctx = {
    window: {}, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) },
    setTimeout, clearTimeout, Date, DataView, Uint8Array
  };
  const api = code.slice(0, code.lastIndexOf("})();")) + [
    "window.test = { screenReading, quotaPacket, receiptState, onReceipt, applyUsage, pushUsageNow,",
    "  sendReading, readings, applyTask, syncLinkChanged, keymap, baseKeys, saveKeymap,",
    "  commitLight, lights, resumeEventLights, loadPower, validMinutes, packPower, pushPower,",
    "  changedSlots, pushKeys, pullAllKeys, restoreLayer, normalizeDelay, openDev, sendPkt, usageStatus,",
    "  packKeys, packMacro, parseMacro, status: () => statusKey, select(name) { view = name; },",
    "  state: () => syncState, set(dev, ch, notify) { hidDev = dev; bleChar = ch; bleNotify = notify; syncLinkChanged(); },",
    "  enhanced(on) { enhancedBle = on; }, eventMode() { lights.Codex.mode = 'event'; eventLights.Codex = copyRow(lights.Codex); }, flush: () => hidChain };",
    "})();"
  ].join("\n");
  vm.runInNewContext(api, ctx);
  return ctx.window.test;
}
function xor(p, n) { return p.slice(0, n).reduce((a,b) => a ^ b, 0); }
function receipt(p, state = 1) {
  const b = p.slice();
  b[0] = 0xb6;
  b[8] = state;
  b[9] = xor(b, 9);
  return new DataView(b.buffer);
}
const sample = (tokens) => ({ tokens, reset: "2027-01-08" });

test("Screen state and reset date agree with the data sent to the keyboard", () => {
  const api = harness();
  const at = Date.now() - 20;
  const preview = (tokens, extra) => api.screenReading({ tokens, at, ...extra });
  assert.equal(api.screenReading(null).state, "empty");
  assert.equal(preview(NaN).footer, "NO DATA");
  assert.equal(preview(0).n, 0);
  assert.equal(preview(0).state, "low");
  assert.equal(preview(10).state, "low");
  assert.equal(preview(11).state, "fresh");
  assert.equal(preview(100).footer, "REMAINING");
  assert.equal(preview(4, { invalid: true }).state, "stale");
  assert.equal(preview(72, { at: at - 150000 }).state, "stale");
  for (const [reset, footer, fields] of [
    ["2027-1-8", "2027-01-08", [27, 1, 8]],
    ["2028-02-29", "2028-02-29", [28, 2, 29]],
    ["2027-02-29", "REMAINING", [0, 0, 0]],
    ["2027-09-31", "REMAINING", [0, 0, 0]],
    ["", "REMAINING", [0, 0, 0]]
  ]) {
    assert.equal(preview(73, { reset }).footer, footer);
    const row = { tokens: 73, reset };
    assert.deepEqual([...api.quotaPacket("Codex", row, 1, false).slice(5, 8)], fields);
    assert.deepEqual([...api.quotaPacket("Codex", row, 1, true).slice(16, 19)], fields);
  }
});

test("BLE quota and USB v1 use the same host slots, reject bad ACKs", () => {
  const api = harness();
  for (const [i, name] of ["Claude", "Cursor", "Codex"].entries()) {
    const p = api.quotaPacket(name, sample(73), 21, false);
    assert.deepEqual([...p.slice(0, 9)], [181, 2, 21, i, 73, 27, 1, 8, 0]);
    assert.equal(xor(p, 10), 0);
    const u = api.quotaPacket(name, sample(73), 21, true);
    assert.equal(u.length, 63);
    assert.equal(u[3+i], 73);
    assert.equal(u[3+(i+1)%3], 255);
    assert.equal(xor(u, 32), 0);
    for (let j = 0; j < 10; j++) {
      const a = receipt(p);
      a.setUint8(j, a.getUint8(j) ^ 1);
      assert.equal(api.receiptState(a,p), "");
    }
    assert.equal(api.receiptState(receipt(p, 2), p), "sleep");
    assert.equal(api.receiptState(receipt(p, 3), p), "hidden");
    assert.equal(api.receiptState(receipt(api.quotaPacket(name, sample(61), 21, false)), p), "");
    assert.equal(api.receiptState(receipt(api.quotaPacket(name, sample(73), 20, false)), p), "");
  }
});

test("BLE 73 to 61, reconnect without polling, no stale replay, light dedup", async () => {
  const api = harness(), log = [], notify = {};
  const ch = { properties: {}, async writeValue(p) {
    log.push(p);
    if (p[0] === 181) {
      notify.value = receipt(p);
      api.onReceipt({ target: notify });
    }
  }};
  api.enhanced(true);
  api.set(null, ch, notify);
  for (const pct of [73, 61]) {
    api.readings.Codex = { ...sample(pct), at: Date.now() };
    await api.pushUsageNow();
    assert.equal(api.state().Codex, "ok");
  }
  api.set(null, null, null);
  api.set(null, ch, notify);
  await api.pushUsageNow();
  api.applyUsage({ Codex: { error: "offline" } });
  await api.pushUsageNow();
  assert.equal(api.state().Codex, "stale");
  assert.equal(log.length, 3);
  api.readings.Codex.invalid = false;
  api.readings.Codex.at -= 180000;
  await api.pushUsageNow();
  assert.deepEqual(log.map(p=>p[4]), [73,61,61]);
  api.eventMode();
  api.applyTask({ Codex: 1 });
  await api.flush();
  api.applyTask({ Codex: 1 });
  await api.flush();
  assert.equal(log.filter(p=>p[0] === 189).length, 1);
  assert.equal(log.filter(p=>p[0] === 190).length, 0);
});

test("USB confirms the matching readback only, accepts legacy key report as unverified", async () => {
  const api = harness();
  let packet, legacy = false;
  const dev = { opened: true, async sendFeatureReport(id,p) { packet = p; },
    async receiveFeatureReport() {
      const r = api.quotaPacket("Codex", sample(packet[5]), packet[2], false);
      const b = new Uint8Array(64);
      b[0] = 1;
      b.set(new Uint8Array(receipt(r).buffer),1);
      if (legacy) b[1] = 0xbc;
      return new DataView(b.buffer);
    }
  };
  api.set(dev,null,null);
  api.readings.Codex = { ...sample(61), at: Date.now() };
  await api.pushUsageNow();
  assert.equal(api.state().Codex,"ok");
  legacy = true;
  await api.pushUsageNow();
  assert.equal(api.state().Codex,"legacy");
});

test("no ACK retries once, unsupported notifications never report success", async () => {
  const api = harness(), log = [];
  const ch = { properties: {}, async writeValue(p) { log.push(p[2]); } };
  api.enhanced(true);
  api.set(null,ch,{});
  api.readings.Codex = { ...sample(0), at: Date.now() };
  await api.pushUsageNow();
  assert.equal(api.state().Codex,"lost");
  assert.equal(log.length,2);
  assert.equal(log[0],log[1]);
  api.set(null,ch,null);
  await api.pushUsageNow();
  assert.equal(api.state().Codex,"unsupported");
});

test("a slow reader doesn't delay other results or overlap itself", async () => {
  const running = new Set(), got = [];
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const emit = (name,row) => got.push([name,row.tokens]);
  const first = pollUsage(emit, running, { Claude: () => slow, Codex: () => sample(61) });
  await pollUsage(emit, running, { Claude: () => sample(99) });
  assert.deepEqual(got,[["Codex",61]]);
  release(sample(73));
  await first;
  assert.deepEqual(got[1], ["Claude",73]);
});

test("stock Bluetooth displays quota locally and keeps event lighting available", async () => {
  const api = harness(), sent = [];
  const ch = { properties: {}, async writeValue(p) { sent.push(p[0]); } };
  api.set(null, ch, {});
  api.readings.Codex = { ...sample(47), at: Date.now() };
  await api.pushUsageNow();
  assert.equal(api.state().Codex, "desktop");
  assert.deepEqual(sent, []);
  api.eventMode();
  api.applyTask({ Codex: 1 });
  await api.flush();
  assert.deepEqual(sent, [0xbd]);
});

// Simulate the stock firmware's whole-row key reports and per-slot macro reports.
function testKeyboard() {
  const source = harness();
  source.keymap.Codex.K3.code = 0x29; // An intentional Esc, not a factory default.
  source.keymap.Codex.K2.steps = [{ code: 40, mod: 0, delay: 30 }, { code: 6, mod: 2, delay: 80 }];
  const profiles = Object.keys(source.keymap);
  const rows = profiles.map(name => source.packKeys(name));
  const macros = profiles.map(name => ["K1", "K2", "K3"].map(slot => source.packMacro(name, slot)));
  const writes = [];
  let request;
  const dev = {
    opened: true,
    async sendFeatureReport(id, p) {
      assert.equal(id, 1);
      if (p[1] === 0) { request = p; return; }
      writes.push(p);
      if (p[0] === 0xbc) rows[p[2]] = p.slice();
      if (p[0] === 0xc1) macros[p[2]][p[3]] = p.slice();
      if (dev.onWrite) dev.onWrite(p);
    },
    async receiveFeatureReport() {
      const [code,,layer,slot] = request;
      const p = code === 0xbc ? rows[layer] : macros[layer][slot];
      const bytes = p.slice();
      if (dev.onRead) dev.onRead(bytes);
      return new DataView(Uint8Array.from([1, ...bytes]).buffer);
    }
  };
  return { dev, rows, macros, writes };
}

test("offline draft survives restart, USB import preserves Esc and other macros, explicit write verifies only edits", async () => {
  const storage = new Map();
  let api = harness(storage);
  api.keymap.Codex.K1 = { code: 7, mod: 1 };
  api.keymap.Custom3.up = { code: 9, mod: 0 };
  api.saveKeymap();
  api = harness(storage);
  const { dev, writes, rows, macros } = testKeyboard();
  await api.openDev(dev);
  assert.deepEqual(writes, []);
  assert.deepEqual([...api.changedSlots("Codex")], ["K1"]);
  assert.equal(api.keymap.Codex.K3.code, 0x29);
  assert.equal(api.keymap.Codex.K2.steps.length, 2);
  const existing = macros[1][1].slice();
  rows[1][12] = 45; // Another program changed the dial after connection.
  rows[1][13] = xor(rows[1],13);
  assert.equal(await api.pushKeys("Codex"), true);
  assert.deepEqual(writes.map(p => [...p.slice(0,4)]), [[188,1,1,1],[193,1,1,0]]);
  assert.equal(rows[1][4], 7);
  assert.equal(rows[1][12], 45);
  assert.deepEqual(macros[1][1], existing);
  assert.equal(api.changedSlots("Codex").length, 0);
  assert.equal(api.changedSlots("Custom3").length, 1);
  api = harness(storage);
  api.select("Custom3");
  api.restoreLayer();
  assert.equal(api.changedSlots("Custom3").length, 0);
  assert.equal(api.keymap.Codex.K1.code, 7);
});

test("bad macro slot, truncated data or bad checksum prevent any write", async () => {
  const api = harness(), { dev, writes } = testKeyboard();
  api.set(dev, null, null);
  api.keymap.Codex.K3.code = 22;
  dev.onRead = bytes => {
    if (bytes[0] === 0xc1) {
      bytes[3] = 1;
      bytes[5] = xor(bytes, 5);
    }
  };
  assert.equal(await api.pullAllKeys(), false);
  assert.equal(await api.pushKeys("Codex"), false);
  assert.equal(api.parseMacro(Uint8Array.of(193,1,1,0,2), "Codex", "K1"), null);
  dev.onRead = bytes => { bytes[13] ^= 1; };
  assert.equal(await api.pushKeys("Codex"), false);
  assert.deepEqual(writes, []);
  assert.deepEqual([...api.changedSlots("Codex")], ["K3"]);
});

test("an unplug or mismatched readback keeps the pending edits", async () => {
  for (const unplug of [true,false]) {
    const api = harness(), { dev, writes } = testKeyboard();
    api.set(dev, null, null);
    api.keymap.Codex.K1.code = 10;
    dev.onWrite = () => {
      if (unplug) api.set(null, null, null);
      else dev.onRead = bytes => {
        if (bytes[0] === 0xbc) { bytes[4] = 9; bytes[13] = xor(bytes, 13); }
      };
    };
    assert.equal(await api.pushKeys("Codex"), false);
    assert.equal(writes.length, unplug ? 1 : 2);
    assert.deepEqual([...api.changedSlots("Codex")], ["K1"]);
    assert.equal(api.keymap.Codex.K1.code, 10);
  }
});

test("edits made during an in-flight write stay pending and macro timing matches the firmware", async () => {
  const api = harness(), { dev, macros } = testKeyboard();
  api.set(dev, null, null);
  api.keymap.Codex.K1 = { mod: 1, code: 6, steps: [{ mod: 1, code: 6, delay: 10 }, { mod: 0, code: 0, delay: 70 }] };
  assert.equal(await api.pushKeys("Codex"), false);
  assert.equal(api.status(), "macroIncomplete");
  api.keymap.Codex.K1.steps[1].code = 8;
  dev.onWrite = () => { api.keymap.Codex.K1 = { mod: 0, code: 25 }; };
  assert.equal(await api.pushKeys("Codex"), true);
  assert.equal(macros[1][0][7], 3);
  assert.equal(api.keymap.Codex.K1.code, 25);
  assert.equal(api.baseKeys.Codex.K1.steps[0].delay, 30);
  assert.deepEqual([...api.changedSlots("Codex")], ["K1"]);
});

test("Codex shows short and long windows, retains sample time and never takes prompt percentages", () => {
  const limits = {
    primary: { used_percent: 3, window_minutes: 300, reset_after_seconds: 3600 },
    secondary: { used_percent: 76, window_minutes: 10080, resets_at: 1893456000 }
  };
  const api = harness();
  const time = Date.now() - 180000;
  const message = JSON.stringify({ type: "response_item", payload: { rate_limits: limits } });
  assert.equal(parseCodexSamples(message), null);
  const line = JSON.stringify({ timestamp: new Date(time).toISOString(), type: "event_msg",
    payload: { type: "token_count", rate_limits: limits } });
  const row = parseCodexSamples([line, message, '{"rate_limits":'].join("\n"));
  assert.equal(row.tokens, 24);
  assert.deepEqual(row.periods.map(p => p.tokens), [97,24]);
  assert.equal(row.at, time);
  api.applyUsage({ Codex: row });
  assert.equal(api.usageStatus("Codex"), "stale");
  api.applyUsage({ Codex: codexUsage(limits) });
  assert.equal(api.usageStatus("Codex"), "desktop");
  assert.equal(api.readings.Codex.periods[0].seconds, 18000);
  api.applyUsage({ Codex: { error: "offline" } });
  assert.equal(api.usageStatus("Codex"), "stale");
  assert.equal(api.readings.Codex.tokens, 24);
  assert.equal(codexUsage({ primary: { used_percent: 100 } }).tokens, 0);
  assert.equal(codexUsage({ primary: { used_percent: 100 } }).reset, null);
});

test("light drafts stay local until applied and only approved event lighting resumes", async () => {
  const storage = new Map(), log = [];
  const ch = { properties: {}, async writeValue(p) { log.push(p); } };
  let api = harness(storage);
  api.set(null,ch,null);
  api.lights.Codex.mode = "event";
  api.applyTask({ Codex: 1 });
  api.resumeEventLights();
  await api.flush();
  assert.equal(log.length, 0);
  assert.equal(await api.commitLight("Codex"), true);
  assert.equal(log.length, 1);
  api.lights.Codex.events.busy.r = 7;
  api.applyTask({ Codex: 1 });
  await api.flush();
  assert.equal(log.length, 1);
  api = harness(storage);
  api.set(null,ch,null);
  api.resumeEventLights();
  await api.flush();
  assert.equal(log.length, 2);
  assert.equal(log[1].length,10);
  assert.equal(log[1][0],0xbd);
  assert.equal(xor(log[1],10),0);
});

test("unknown power values stay blank, zero is explicit, USB and BLE keep original timer limits", async () => {
  const api = harness(), log = [];
  assert.equal(api.loadPower().sleep,"");
  for (const v of ["", null, -1, "1.2", 1000]) assert.equal(api.validMinutes(v),false);
  for (const v of [0,"0",20,"999"]) assert.equal(api.validMinutes(v),true);
  const ch = { properties: {}, async writeValue(p) { log.push(p); } };
  api.set(null,ch,null);
  assert.equal(log.length,0);
  await api.pushPower({sleep:0,off:999});
  assert.deepEqual([...log[0].slice(0,6)],[0xbe,1,0,0,231,3]);
  assert.equal(log[0].length,7);
  assert.equal(xor(log[0],7),0);
  api.set({opened:true,async sendFeatureReport(id,p){log.push(p)}},null,null);
  await api.pushPower({sleep:0,off:999});
  assert.equal(log[1].length,63);
  assert.deepEqual([...log[1].slice(0,7)],[...log[0]]);
});
