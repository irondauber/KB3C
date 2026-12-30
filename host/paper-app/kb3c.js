(function () {
  var UI_LAYERS = ["Claude", "Codex", "Cursor", "Custom1", "Custom2", "Custom3", "Custom4"];
  var HOST_ORDER = ["Claude", "Cursor", "Codex", "Custom1", "Custom2", "Custom3", "Custom4"];
  var AUTO = { Claude: true, Codex: true, Cursor: true };
  var KEY_SLOTS = ["K1", "K2", "K3", "down", "up"];
  var MACRO_SLOTS = ["K1", "K2", "K3"];
  var HID_REPORT_LEN = 63;
  var MACRO_N = Math.floor((HID_REPORT_LEN - 6) / 3);
  var HID_TIMEOUT_MS = 800;
  var BLE_SERVICE = 0xae30;
  var BLE_WRITE = 0xae01;
  var BLE_PREFIX = "KB3C";
  var TABS = ["single", "combo", "macro", "other"];
  var LIGHT_FX = ["solid", "breathe", "marquee", "rainbow"];
  var LIGHT_EVENTS = ["idle", "busy", "done"];
  var TASK_LAYERS = ["Claude", "Codex", "Cursor"];
  var EVENT_DEFAULTS = {
    idle: { effect: "solid", r: 0, g: 255, b: 0, brightness: 4, speed: 25 },
    busy: { effect: "solid", r: 255, g: 200, b: 0, brightness: 4, speed: 25 },
    done: { effect: "solid", r: 0, g: 0, b: 255, brightness: 4, speed: 25 }
  };
  var SELECT_SLOT = { "select-up": "up", "select-down": "down", "select-1": "K1", "select-2": "K2", "select-3": "K3" };
  var CODE_NAME = {
    0x1E: "1", 0x1F: "2", 0x20: "3", 0x21: "4", 0x22: "5", 0x23: "6", 0x24: "7", 0x25: "8", 0x26: "9", 0x27: "0",
    0x04: "A", 0x05: "B", 0x06: "C", 0x07: "D", 0x08: "E", 0x09: "F", 0x0A: "G", 0x0B: "H", 0x0C: "I", 0x0D: "J",
    0x0E: "K", 0x0F: "L", 0x10: "M", 0x11: "N", 0x12: "O", 0x13: "P", 0x14: "Q", 0x15: "R", 0x16: "S", 0x17: "T",
    0x18: "U", 0x19: "V", 0x1A: "W", 0x1B: "X", 0x1C: "Y", 0x1D: "Z",
    0x28: "Enter", 0x29: "Esc", 0x2A: "Bksp", 0x2B: "Tab", 0x2C: "Space",
    0x2D: "-", 0x2E: "=", 0x2F: "[", 0x30: "]", 0x31: "\\", 0x33: ";", 0x34: "'", 0x35: "`",
    0x36: ",", 0x37: ".", 0x38: "/", 0x39: "Caps",
    0x3A: "F1", 0x3B: "F2", 0x3C: "F3", 0x3D: "F4", 0x3E: "F5", 0x3F: "F6",
    0x40: "F7", 0x41: "F8", 0x42: "F9", 0x43: "F10", 0x44: "F11", 0x45: "F12",
    0x49: "Ins", 0x4A: "Home", 0x4B: "PgUp", 0x4C: "Del", 0x4D: "End", 0x4E: "PgDn"
  };
  var CODE_I18N = {
    zh: { 0x4F: "右", 0x50: "左", 0x51: "下", 0x52: "上", 0xF0: "静音", 0xF1: "音量-", 0xF2: "音量+", 0xF3: "播放", 0xF4: "上一曲", 0xF5: "下一曲", 0xF6: "停止", 0xF7: "语音", 0xF8: "滚轮上", 0xF9: "滚轮下" },
    en: { 0x4F: "Right", 0x50: "Left", 0x51: "Down", 0x52: "Up", 0xF0: "Mute", 0xF1: "Vol-", 0xF2: "Vol+", 0xF3: "Play", 0xF4: "Prev", 0xF5: "Next", 0xF6: "Stop", 0xF7: "Voice", 0xF8: "Wheel up", 0xF9: "Wheel down" }
  };
  var TEXT = {
    zh: {
      usage: "刷新用量", used: "读取中", link: "连接键盘", unlink: "断开连接", searching: "连接中…", boot: "开机启动", lang: "语言", home: "主页",
      yes: "是", no: "否", ok: "确定",
      tabSingle: "单键", tabCombo: "组合键", tabMacro: "宏编程", tabLight: "灯光", tabScreen: "灯光与屏幕",
      powerTitle: "节能设置", screenTitle: "屏幕预览",
      powerSleep: "分钟后休眠", powerOff: "分钟后关机",
      sleepAria: "休眠分钟", offAria: "关机分钟",
      upload: "选择图片", sendImage: "上传",
      hintScreen: "选择 128 × 95 像素的 PNG 图片。通过 USB 连接后可上传到键盘。",
      modeRegular: "常规灯效", modeEvent: "事件灯效", modeOff: "关闭",
      evIdle: "无任务", evBusy: "任务中", evDone: "任务结束",
      fxSolid: "单色常亮", fxBreathe: "单色呼吸", fxMarquee: "单色跑马", fxRainbow: "幻彩",
      bright: "亮度", time: "时间", gap: "间隔", add: "增加", del: "删除", clear: "清空", media: "媒体", mouse: "鼠标",
      unset: "未设置", empty: "空", none: "无",
      hintSingle: "先选择设备上的按键或拨轮，再选择目标键。",
      hintCombo: "选好按键或拨轮后，依次选择修饰键和目标键。",
      hintMacro: "点左侧 K1、K2、K3，再在宏框里增删按键。",
      hintMacroDial: "拨轮不能设宏。",
      hintPick: "先点左边的 K1、K2、K3 或拨轮。",
      hintNoMod: "单键不用修饰键，请切到组合键。",
      macroFull: "每个宏最多 19 步。",
      lightFollow: "为 {name} 的空闲、运行和完成状态分别设置灯效。",
      lightCustom: "事件灯效跟随 Claude、Codex、Cursor。这一层显示你正在看的这一组。",
      finding: "正在查找 KB3C。", linkedMsg: "键盘已连接。", unplugged: "键盘连接已断开。",
      noLink: "未找到键盘。请检查连接方式，并退出占用设备的原版客户端。",
      usageNeedApp: "用量要在 KB3C 客户端里刷新。", reading: "正在读取用量。",
      keysWritten: "本层键位和宏已写入并核对。", keysFail: "写入未核实。草稿已保留，请检查 USB 后重试。",
      keysRead: "已读取键盘的七层键位和宏。", keysReadFail: "未完整读取键盘，保留了本机配置。",
      readingKeys: "正在读取键盘的七层配置…", writing: "写入并核对中…",
      writeLayer: "写入本层", needUsb: "写入需 USB", draftHint: "草稿已存到本机。写入本层后才会更改键盘。",
      applyHint: "通过 USB 发送本层修改的键位和宏，并核对读数。",
      restored: "已撤销本层草稿。", saveFail: "本机保存失败，请检查磁盘空间。",
      macroIncomplete: "宏里还有空步骤，请补全或删除后再写入。",
      lightFail: "灯效发送失败，请检查连接。", lightSaved: "灯效已保存在本机，点击应用后发送。", lightSent: "已向键盘发送本层灯效。",
      factoryNeed: "请先连接键盘，再恢复出厂设置。", factoryFail: "恢复指令发送失败，请检查连接。",
      factoryDone: "已发送恢复出厂设置指令。",
      factoryAsk: "恢复出厂设置会清空键位、灯光、屏幕图和休眠时间，并回到第一层。",
      pngOnly: "只接受 PNG。", pngSize: "图片必须是 128×95 像素。",
      imageSaved: "屏幕图已保存在本机。", imageSent: "屏幕图已发到键盘。", imageFail: "屏幕图没有写到键盘。",
      imageLocal: "图片在本机。插上 USB 并连接键盘后再发。",
      powerLocal: "已保存到本机。连接键盘后，请再次点击应用。",
      powerWritten: "已向键盘发送休眠和关机时间。",
      powerFail: "节能设置发送失败，请检查连接。",
      screenAuto: "这一层不能换屏幕图，请先转到自定义层。",
      stepN: "第{n}键 {name}", slotDial: "正在设置拨轮。",
      slotUp: "正在设置拨轮下转", slotDown: "正在设置拨轮上转",
      slotK1: "正在编辑按键 K1", slotK2: "正在编辑按键 K2", slotK3: "正在编辑按键 K3",
      tabOtherLight: "灯光", tabOtherScreen: "屏幕",
      deviceHint: "每个配置层可单独设置灯效。休眠和关机时间适用于整个设备。",
      homeHint: "选择配置层，再点击设备旁的按键进行设置。",
      verCheck: "关于 KB3C Studio", verCurrent: "KB3C Studio ", verCancel: "知道了"
    },
    en: {
      usage: "Refresh", used: "Reading", link: "Connect", unlink: "Disconnect", searching: "Connecting…", boot: "Startup", lang: "Language", home: "Home",
      yes: "Yes", no: "No", ok: "OK",
      tabSingle: "Key", tabCombo: "Combo", tabMacro: "Macro", tabLight: "Light", tabScreen: "Light & screen",
      powerTitle: "Power saving", screenTitle: "Screen preview",
      powerSleep: "min to sleep", powerOff: "min to shut down",
      sleepAria: "Sleep minutes", offAria: "Shutdown minutes",
      upload: "Choose image", sendImage: "Upload",
      hintScreen: "Choose a 128 × 95 PNG. Connect via USB to upload it.",
      modeRegular: "Regular", modeEvent: "Event", modeOff: "Off",
      evIdle: "Idle", evBusy: "Busy", evDone: "Done",
      fxSolid: "Solid", fxBreathe: "Breathe", fxMarquee: "Marquee", fxRainbow: "Rainbow",
      bright: "Bright", time: "Time", gap: "Gap", add: "Add", del: "Delete", clear: "Clear", media: "Media", mouse: "Mouse",
      unset: "Unset", empty: "Empty", none: "None",
      hintSingle: "Choose K1, K2, K3 or the dial, then a key.",
      hintCombo: "Choose a key or the dial, then modifiers, then a key.",
      hintMacro: "Choose K1, K2 or K3, then add or remove macro steps.",
      hintMacroDial: "The dial cannot hold a macro.",
      hintPick: "Choose K1, K2, K3 or the dial first.",
      hintNoMod: "Single keys do not use modifiers.",
      macroFull: "A macro holds at most 19 keys.",
      lightFollow: "Choose separate lighting for each {name} task state.",
      lightCustom: "Event lights follow Claude, Codex and Cursor. This layer shows the group you are viewing.",
      finding: "Looking for KB3C.", linkedMsg: "Keyboard connected.", unplugged: "Keyboard disconnected.",
      noLink: "Keyboard not found. Check the connection and quit the original client.",
      usageNeedApp: "Refresh usage from the KB3C app.", reading: "Reading usage.",
      keysWritten: "Profile written and verified.", keysFail: "Could not verify. Draft kept. Check USB and retry.",
      keysRead: "Read all seven profiles and macros.", keysReadFail: "Incomplete read. Local settings kept.",
      readingKeys: "Reading profiles…", writing: "Verifying…",
      writeLayer: "Write profile", needUsb: "USB required", draftHint: "Local draft. Write this profile via USB to apply it.",
      applyHint: "Send and verify the edited keys and macros for this profile via USB.",
      restored: "Profile draft reverted.", saveFail: "Could not save locally. Check free disk space.",
      macroIncomplete: "Complete or remove empty macro steps before writing.",
      lightFail: "Lighting not sent. Check the connection.", lightSaved: "Lighting saved locally. Click Apply to send it.", lightSent: "Lighting sent to the keyboard.",
      factoryNeed: "Connect the keyboard before restoring factory settings.",
      factoryFail: "Could not send reset. Check the connection.",
      factoryDone: "Factory reset command sent.",
      factoryAsk: "Factory reset clears keys, lights, the screen image and sleep time, and returns to the first layer.",
      pngOnly: "PNG only.", pngSize: "The image must be 128×95.",
      imageSaved: "Screen image saved on this computer.", imageSent: "Screen image sent to the keyboard.",
      imageFail: "The screen image was not written.",       imageLocal: "Saved locally. Connect USB to send it.",
      powerLocal: "Saved locally. Click Apply again after connecting.",
      powerWritten: "Sleep and shutdown times sent.",
      powerFail: "Timers not sent. Check the connection.",
      screenAuto: "This layer cannot take a screen image. Switch to a custom layer.",
      stepN: "Step {n} {name}", slotDial: "Editing the dial.",
      slotUp: "Setting dial up", slotDown: "Setting dial down",
      slotK1: "Setting Key1", slotK2: "Setting Key2", slotK3: "Setting Key3",
      tabOtherLight: "Light", tabOtherScreen: "Screen",
      deviceHint: "Lighting follows the profile. Sleep and shutdown timers apply to the device.",
      homeHint: "Select a profile, then a key beside the device.",
      verCheck: "About KB3C Studio", verCurrent: "KB3C Studio ", verCancel: "OK"
    }
  };

  var lang = localStorage.getItem("aikbd-lang") === "en" ? "en" : "zh";
  var view = "Claude";
  var editTab = "single";
  var keySlot = "";
  var keyMod = 0;
  var macroPick = 0;
  var hidDev = null;
  var bleDev = null;
  var bleChar = null;
  var hidChain = Promise.resolve();
  var readings = {}, usageErrors = {}, usageBusy = false;
  var keymap = {}, baseKeys = {};
  var keyReadBusy = false, keyWriteBusy = false, imageBusy = false;
  var connecting = false, resetBusy = false;
  var lights = {};
  var screens = {};
  var taskPhase = { Claude: 0, Codex: 0, Cursor: 0 };
  var sentLightSig = {};

  var applyingLight = "", powerBusy = false;
  var eventLights = {};
  var statusKey = "";
  var started = false;
  var autostart = localStorage.getItem("aikbd-autostart") === "1";

  function t(key, vars) {
    var s = (TEXT[lang] && TEXT[lang][key]) || key;
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] == null ? "" : vars[k]; });
  }
  function codeName(code) {
    var table = CODE_I18N[lang] || CODE_I18N.zh;
    if (code >= 0x4f && code <= 0x52) return ["→", "←", "↓", "↑"][code - 0x4f];
    if (table[code]) return table[code];
    return CODE_NAME[code] || "";
  }
  function setStatus(key) {
    statusKey = key || "";
    var el = document.getElementById("statusHint");
    if (el && key) el.textContent = t(key);
  }
  var SLOT_STATUS = { up: "slotUp", down: "slotDown", K1: "slotK1", K2: "slotK2", K3: "slotK3" };
  function showSlotStatus(slot) {
    if (SLOT_STATUS[slot]) setStatus(SLOT_STATUS[slot]);
  }
  function clearSlotStatus() {
    var on = false;
    Object.keys(SLOT_STATUS).forEach(function (slot) {
      if (statusKey === SLOT_STATUS[slot]) on = true;
    });
    if (!on) return;
    statusKey = "";
    var el = document.getElementById("statusHint");
    if (el) el.textContent = t("homeHint");
  }
  function slotBtn(kind) {
    return document.querySelector('.mini-slot[data-kind="' + kind + '"]');
  }
  function setSlot(kind, on) {
    var el = slotBtn(kind);
    if (!el) return;
    el.classList.toggle("is-on", !!on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function blankKeys() {
    return {
      K1: { mod: 0, code: 0 },
      K2: { mod: 0, code: 0x28 },
      K3: { mod: 0, code: 0x2A },
      down: { mod: 0, code: 0xF2 },
      up: { mod: 0, code: 0xF1 }
    };
  }
  function loadKeymap(baseline) {
    var out = {};
    UI_LAYERS.forEach(function (name) { out[name] = blankKeys(); });
    try {
      var saved = JSON.parse(localStorage.getItem("aikbd-keys") || "{}");
      if (baseline) saved = saved._baseline || saved;
      UI_LAYERS.forEach(function (name) {
        var row = saved[name];
        if (!row) return;
        KEY_SLOTS.forEach(function (slot) {
          if (!row[slot]) return;
          out[name][slot] = {
            mod: row[slot].mod & 255,
            code: row[slot].code & 255,
            steps: Array.isArray(row[slot].steps) ? row[slot].steps.map(function (step) {
              return { mod: step.mod & 255, code: step.code & 255, delay: step.delay || 100 };
            }) : undefined
          };
        });
      });
    } catch (err) {}
    return out;
  }
  function copyRow(row) { return JSON.parse(JSON.stringify(row)); }

  function normalizeDelay(ms) {
    return Math.max(30, Math.min(2500, Math.round((Number(ms) || 100) / 10) * 10));
  }
  function bindingSignature(binding) {
    var steps = binding.steps || [];
    var macro = steps.length < 2 ? [] : steps.map(function (s) {
      return [s.mod & 15, s.code & 255, normalizeDelay(s.delay)];
    });
    return JSON.stringify([binding.mod, binding.code, macro]);
  }
  function changedSlots(name) {
    return KEY_SLOTS.filter(function (slot) {
      return bindingSignature(keymap[name][slot]) !== bindingSignature(baseKeys[name][slot]);
    });
  }
  function saveKeymap() {
    // Store drafts and their last known keyboard snapshot in the same operation.
    try {
      localStorage.setItem("aikbd-keys", JSON.stringify(Object.assign({ _baseline: baseKeys }, keymap)));
    } catch { setStatus("saveFail"); }
    paintDrafts();
  }
  function mergeLayer(name, deviceRow) {
    var changed = changedSlots(name);
    baseKeys[name] = copyRow(deviceRow);
    KEY_SLOTS.forEach(function (slot) {
      if (!changed.includes(slot)) keymap[name][slot] = copyRow(deviceRow[slot]);
    });
  }
  function restoreLayer() {
    if (keyReadBusy || keyWriteBusy || resetBusy) return;
    keymap[view] = copyRow(baseKeys[view]);
    macroPick = 0;
    keyMod = keySlot ? keymap[view][keySlot].mod & 15 : 0;
    saveKeymap();
    paintKeys();
    setStatus("restored");
  }
  function paintDrafts() {
    var area = document.getElementById("draftActions");
    if (!area) return;
    var busy = keyReadBusy || keyWriteBusy || resetBusy;
    var usb = !!(hidDev && hidDev.opened);
    var dirty = changedSlots(view);
    area.hidden = !dirty.length || editTab === "other";
    document.getElementById("stage").classList.toggle("has-drafts", !area.hidden);
    var apply = document.getElementById("applyKeys");
    apply.disabled = busy || !usb;
    apply.textContent = t(keyWriteBusy ? "writing" : usb ? "writeLayer" : "needUsb");
    apply.title = t("applyHint");
    document.getElementById("restoreKeys").disabled = busy;
    document.querySelectorAll(".app[data-layer]").forEach(function (el) {
      var pending = changedSlots(el.dataset.layer).length > 0;
      el.classList.toggle("has-draft", pending);
      el.title = pending ? t("draftHint") : "";
    });
    document.querySelectorAll(".select-box[data-slot]").forEach(function (el) {
      el.classList.toggle("has-draft", dirty.includes(el.dataset.slot));
    });
    document.querySelector(".reset-btn").disabled = busy || imageBusy || powerBusy || !!applyingLight;
    var upload = document.querySelector("[data-act='sendImage']");
    if (upload) upload.disabled = !usb || !screens[view] || imageBusy || resetBusy;
    var light = document.getElementById("sendLight");
    if (light) light.disabled = !linked() || resetBusy || !!applyingLight;
    paintPowerButton();
  }
  function lightLeaf(src) {
    var out = { effect: "solid", r: 0, g: 255, b: 0, brightness: 4, speed: 25 };
    if (src && LIGHT_FX.indexOf(src.effect) >= 0) out.effect = src.effect;
    if (src) {
      if (typeof src.r === "number") out.r = Math.max(0, Math.min(255, Math.round(src.r)));
      if (typeof src.g === "number") out.g = Math.max(0, Math.min(255, Math.round(src.g)));
      if (typeof src.b === "number") out.b = Math.max(0, Math.min(255, Math.round(src.b)));
      if (typeof src.brightness === "number") out.brightness = Math.max(0, Math.min(100, Math.round(src.brightness)));
      if (typeof src.speed === "number") out.speed = Math.max(0, Math.min(50, Math.round(src.speed)));
    }
    return out;
  }
  function blankLight(src) {
    var base = lightLeaf(src && src.regular ? src.regular : src);
    var events = {};
    LIGHT_EVENTS.forEach(function (ev) {
      events[ev] = lightLeaf((src && src.events && src.events[ev]) || EVENT_DEFAULTS[ev]);
    });
    var mode = "regular";
    if (src && (src.mode === "event" || src.mode === "off")) mode = src.mode;
    var event = src && LIGHT_EVENTS.indexOf(src.event) >= 0 ? src.event : "idle";
    return { mode: mode, event: event, regular: base, events: events };
  }
  function loadLights() {
    var out = {};
    try {
      var saved = JSON.parse(localStorage.getItem("aikbd-light") || "{}");
      UI_LAYERS.forEach(function (name) { out[name] = blankLight(saved[name]); });
    } catch (err) {
      UI_LAYERS.forEach(function (name) { out[name] = blankLight(); });
    }
    return out;
  }
  function saveLights() {
    localStorage.setItem("aikbd-light", JSON.stringify(lights));
  }
  function loadReadings() {
    try {
      var data = JSON.parse(localStorage.getItem("aikbd-usage") || "{}");
      return data && typeof data === "object" ? data : {};
    } catch (err) {
      return {};
    }
  }
  function loadScreens() {
    try {
      var data = JSON.parse(localStorage.getItem("aikbd-screen") || "{}");
      return data && typeof data === "object" ? data : {};
    } catch (err) {
      return {};
    }
  }
  function validMinutes(value) {
    if (value === "" || value == null) return false;
    var n = Number(value);
    return Number.isInteger(n) && n >= 0 && n <= 999;
  }
  function loadPower() {
    try {
      var data = JSON.parse(localStorage.getItem("aikbd-power") || "{}");
      if (validMinutes(data.sleep) && validMinutes(data.off)) return data;
    } catch { /* no previously saved timer pair */ }
    return { sleep: "", off: "" };
  }
  keymap = loadKeymap();
  baseKeys = loadKeymap(true);
  lights = loadLights();
  try {
    var savedEvents = JSON.parse(localStorage.getItem("kb3c-applied-events") || "{}");
    TASK_LAYERS.forEach(function (name) {
      if (savedEvents[name] && savedEvents[name].mode === "event") eventLights[name] = blankLight(savedEvents[name]);
    });
  } catch { /* no active events */ }
  screens = loadScreens();
  readings = loadReadings();

  function withTimeout(promise, ms, label) {
    var timer = 0;
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(new Error(label || "timeout")); }, ms);
      })
    ]).finally(function () { clearTimeout(timer); });
  }
  function runHid(task) {
    var next = hidChain.then(task, task);
    hidChain = next.then(function () {}, function () {});
    return next;
  }
  function featureReportId(dev) {
    var cols = dev.collections || [];
    for (var i = 0; i < cols.length; i++) {
      if (cols[i].usagePage !== 0xff00) continue;
      var reports = cols[i].featureReports || [];
      if (reports.length) {
        var id = reports[0].reportId | 0;
        return id > 0 ? id : 1;
      }
    }
    return 1;
  }
  function isOurHid(dev) {
    var vid = dev && dev.vendorId;
    if ((vid !== 0x4c4a && vid !== 0x4a4c) || dev.productId !== 0x4155) return false;
    return (dev.collections || []).some(function (c) { return c.usagePage === 0xff00; });
  }
  function linked() {
    return (hidDev && hidDev.opened) || !!bleChar;
  }
  function markLink(on) {
    setSlot("link", on);
    var off = slotBtn("link") && slotBtn("link").querySelector(".when-off");
    var onEl = slotBtn("link") && slotBtn("link").querySelector(".when-on");
    var btn = slotBtn("link");
    if (btn) {
      btn.disabled = connecting;
      btn.setAttribute("aria-label", t(on ? "unlink" : "link"));
    }
    if (off) off.textContent = t(connecting ? "searching" : "link");
    if (onEl) onEl.textContent = t("unlink");
  }
  function xorRange(buf, n) {
    var sum = 0;
    for (var i = 0; i < n; i++) sum ^= buf[i];
    return sum & 255;
  }
  function packKeys(name, keys = keymap[name]) {
    var b = new Uint8Array(HID_REPORT_LEN);
    b[0] = 0xBC;
    b[1] = 1;
    b[2] = UI_LAYERS.indexOf(name);
    KEY_SLOTS.forEach(function (slot, i) {
      b[3 + i * 2] = keys[slot].mod & 255;
      b[4 + i * 2] = keys[slot].code & 255;
    });
    b[13] = xorRange(b, 13);
    return b;
  }
  function macroReal(steps) {
    return (steps || []).filter(function (step) { return step && step.code; }).slice(0, MACRO_N);
  }
  function packMacro(name, slot, keys = keymap[name]) {
    var b = new Uint8Array(HID_REPORT_LEN);
    var steps = macroReal(keys[slot] && keys[slot].steps);
    var n = steps.length >= 2 ? steps.length : 0;
    b[0] = 0xC1;
    b[1] = 1;
    b[2] = UI_LAYERS.indexOf(name);
    b[3] = MACRO_SLOTS.indexOf(slot);
    b[4] = n;
    steps.forEach(function (step, i) {
      if (!n || i >= n) return;
      var gap = normalizeDelay(step.delay) / 10;
      b[5 + i * 3] = step.mod & 15;
      b[6 + i * 3] = step.code & 255;
      b[7 + i * 3] = gap;
    });
    var end = 5 + n * 3;
    b[end] = xorRange(b, end);
    return b;
  }
  function packMacroRead(name, slot) {
    var b = new Uint8Array(HID_REPORT_LEN);
    b[0] = 0xC1;
    b[1] = 0;
    b[2] = UI_LAYERS.indexOf(name);
    b[3] = MACRO_SLOTS.indexOf(slot);
    b[4] = xorRange(b, 4);
    return b;
  }
  function parseMacro(buf, name, slot) {
    if (!buf || buf.length < 6 || buf[0] !== 0xC1 || buf[1] !== 1 ||
        buf[2] !== UI_LAYERS.indexOf(name) || buf[3] !== MACRO_SLOTS.indexOf(slot)) return null;
    var n = buf[4] || 0;
    if (n === 1 || n > MACRO_N || buf.length < 6 + 3 * n) return null;
    var end = 5 + n * 3;
    if (xorRange(buf, end) !== buf[end]) return null;
    var steps = [];
    for (var i = 0; i < n; i++) {
      var gap = buf[7 + i * 3] || 10;
      steps.push({
        mod: buf[5 + i * 3] & 15,
        code: buf[6 + i * 3] & 255,
        delay: normalizeDelay(gap * 10)
      });
    }
    return steps;
  }
  function phaseEvent(name) {
    var phase = taskPhase[name] | 0;
    if (phase === 1) return "busy";
    if (phase === 2) return "done";
    return "idle";
  }
  function deviceLeaf(name, meta) {
    if (!meta || meta.mode === "off") return null;
    if (meta.mode !== "event") return meta.regular;
    var ev = TASK_LAYERS.indexOf(name) >= 0 ? phaseEvent(name) : (meta.event || "idle");
    return meta.events[ev] || meta.events.idle;
  }
  function packLight(name, meta = lights[name] || blankLight()) {
    var b = new Uint8Array(HID_REPORT_LEN);
    var off = meta.mode === "off";
    var lit = off ? null : deviceLeaf(name, meta);
    var fx = { solid: 1, breathe: 2, rainbow: 3, marquee: 4 };
    b[0] = 0xBD;
    b[1] = 1;
    b[2] = UI_LAYERS.indexOf(name);
    b[3] = off ? 0 : (fx[lit.effect] || 1);
    b[4] = off ? 0 : (lit.r & 255);
    b[5] = off ? 0 : (lit.g & 255);
    b[6] = off ? 0 : (lit.b & 255);
    b[7] = off ? 0 : lit.brightness;
    b[8] = off ? 0 : lit.speed;
    b[9] = xorRange(b, 9);
    return b;
  }
  function packPower(mins) {
    var pkt = new Uint8Array(HID_REPORT_LEN);
    pkt[0] = 0xBE;
    pkt[1] = 1;
    pkt[2] = mins.sleep & 255;
    pkt[3] = (mins.sleep >> 8) & 255;
    pkt[4] = mins.off & 255;
    pkt[5] = (mins.off >> 8) & 255;
    pkt[6] = xorRange(pkt, 6);
    return pkt;
  }
  function packFactory() {
    var pkt = new Uint8Array(HID_REPORT_LEN);
    pkt[0] = 0xBF;
    pkt[1] = 1;
    pkt[2] = pkt[0] ^ pkt[1];
    return pkt;
  }
  // The wire order is Claude, Cursor, Codex. UI and firmware layer order differ.
  // Stock firmware has no BLE quota handler. Only opt in on compatible hardware.
  var enhancedBle = false;
  var syncState = {}, bleNotify = null, notifyWait = null;
  var syncSequence = 0, connectionId = 0, reconnectTimer = 0;
  var queuedRows = new Map();
  var syncBusy = false;
  var SYNC_STATES = {
    offline: ["未连接", "Offline"], wait: ["等待读数", "Waiting"],
    sending: ["发送中", "Sending"], ok: ["设备已确认", "Confirmed"],
    sleep: ["休眠待显示", "Asleep"], hidden: ["待显示", "Stored"],
    lost: ["未收到回执", "No reply"],
    desktop: ["仅电脑端", "Desktop only"], unsupported: ["请用 USB", "Use USB"],
    stale: ["旧数据", "Stale"], failed: ["读取失败", "Read failed"],
    legacy: ["已发未确认", "Unverified"], missing: ["暂无数据", "No data"], login: ["请登录", "Sign in"]
  };

  function isRecent(row) {
    return !!row && !row.invalid && Number.isFinite(row.tokens) && row.at > Date.now() - 150000 && row.at <= Date.now();
  }
  function usageStatus(name) {
    var row = readings[name];
    if (row && Number.isFinite(row.tokens)) {
      if (!isRecent(row)) return "stale";
      if (!linked() || (bleChar && !hidDev && !enhancedBle)) return "desktop";
      return syncState[name] || "wait";
    }
    if (usageErrors[name]) return usageErrors[name];
    return usageBusy ? "wait" : "missing";
  }
  function periodLabel(seconds) {
    if (!seconds || !Number.isFinite(seconds)) return lang === "zh" ? "当前周期" : "Current";
    if (seconds % 86400 === 0) return seconds / 86400 + (lang === "zh" ? " 天" : " days");
    if (seconds % 3600 === 0) return seconds / 3600 + (lang === "zh" ? " 小时" : " hours");
    return Math.round(seconds / 60) + (lang === "zh" ? " 分钟" : " min");
  }
  function usageDetail(name) {
    var zh = lang === "zh", row = readings[name];
    var reason = {
      login: zh ? "请在对应应用中登录后刷新。" : "Sign in to the app and refresh.",
      missing: zh ? "未发现本机数据。" : "No local source found.",
      failed: zh ? "未能获取用量，请检查服务连接或登录状态。" : "Check your connection or sign-in and refresh."
    }[usageErrors[name]];
    if (!row) return reason || (zh ? "正在等待读数…" : "Waiting for a sample…");
    var source = row.source === "local" ? (zh ? "本地样本" : "Local sample") : (zh ? "在线查询" : "Online");
    var time = row.at ? new Date(row.at).toLocaleString(zh ? "zh-CN" : "en-GB", { hour12: false }) : "—";
    return [source, time, reason].filter(Boolean).join(" · ");
  }
  function paintUsageDetails() {
    var sheet = document.getElementById("usageSheet");
    if (!sheet || !sheet.open) return;
    var zh = lang === "zh";
    var rows = document.getElementById("usageRows");
    rows.replaceChildren();
    function add(parent, tag, className, content) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      if (content != null) node.textContent = content;
      parent.appendChild(node);
      return node;
    }
    TASK_LAYERS.forEach(function (name) {
      var row = readings[name], state = usageStatus(name);
      var card = add(rows, "section", "usage-row");
      card.dataset.state = state;
      var head = add(card, "div", "usage-summary");
      var icon = add(head, "img");
      icon.src = "assets/icon-" + name.toLowerCase() + ".png";
      icon.alt = "";
      add(head, "b", "", name);
      add(head, "small", "", SYNC_STATES[state][zh ? 0 : 1]);
      if (row && Number.isFinite(row.tokens)) {
        var periods = Array.isArray(row.periods) && row.periods.length > 1 ? row.periods : [row];
        periods.forEach(function (p) {
          var item = add(card, "div", "period");
          add(item, "div", "", periodLabel(p.seconds));
          var track = add(item, "div", "track");
          add(track, "i").style.width = p.tokens + "%";
          add(item, "span", p.tokens <= 10 ? "low" : "", p.tokens + "%");
          add(item, "small", "", p.reset ? (zh ? "重置 " : "Resets ") + p.reset : (zh ? "重置时间未知" : "Reset unknown"));
        });
      }
      add(card, "small", "detail", usageDetail(name));
    });
    var messages = hidDev && hidDev.opened
      ? ["USB 已连接。未确认表示已发送，设备未提供额度回执。", "USB connected. Unverified means sent without a receipt."]
      : bleChar && enhancedBle
        ? ["确认表示设备已接收读数，实际显示取决于当前页面。", "A receipt confirms storage, not physical display."]
        : bleChar
          ? ["原厂蓝牙模式仅在电脑显示额度。同步到键盘请使用 USB。", "Stock Bluetooth shows usage here. Use USB for keyboard quota."]
          : ["当前为本机预览。Codex 主读数采用最长周期。", "Desktop preview. Codex shows the longest period by default."];
    document.getElementById("usageTransport").textContent = messages[zh ? 0 : 1];
    var refresh = document.getElementById("refreshDetails");
    refresh.disabled = usageBusy;
    refresh.textContent = t(usageBusy ? "used" : "usage");
  }
  function paintSync() {
    paintTask();
    var bar = document.getElementById("syncBar");
    if (!bar) return;
    var usb = hidDev && hidDev.opened;
    var link = document.getElementById("transport");
    link.classList.toggle("online", !!linked());
    link.textContent = usb ? "USB" : bleChar ? "Bluetooth LE" : (lang === "zh" ? "本机预览" : "Desktop preview");
    document.getElementById("layerName").textContent = view.replace("Custom", lang === "zh" ? "自定义 " : "Custom ");
    document.getElementById("layerNo").textContent = UI_LAYERS.indexOf(view) + 1;
    TASK_LAYERS.forEach(function (name) {
      var el = bar.querySelector('[data-sync="' + name + '"]');
      var row = readings[name], state = usageStatus(name);
      var has = row && Number.isFinite(row.tokens);
      el.dataset.state = state;
      var stamp = row && row.at ? new Date(row.at).toTimeString().slice(0, 5) : "—";
      el.previousElementSibling.textContent = has ? row.tokens + "%" : "—";
      el.textContent = SYNC_STATES[state][lang === "zh" ? 0 : 1] + (row && row.at ? " · " + stamp : "");
      var detail = {
        lost: ["请检查连接与固件版本，设备没有返回匹配的读数。", "No matching receipt. Check connection and firmware."],
        hidden: ["键盘已接收。当前显示其他层或语音波形。", "Received while another layer or voice mode is active."],
        desktop: ["额度仅在电脑端显示。", "Quota is shown on this computer only."],
        unsupported: ["蓝牙通知不可用，请检查固件或通过 USB 连接。", "BLE notifications unavailable. Check firmware or use USB."],
        legacy: ["已发送，但当前固件未返回额度确认。", "Sent without a quota receipt from the firmware."]
      }[state];
      el.title = [detail && detail[lang === "zh" ? 0 : 1], usageDetail(name),
        row && periodLabel(row.seconds), row && row.reset && (lang === "zh" ? "重置 " : "Reset ") + row.reset
      ].filter(Boolean).join(" · ");
    });
    paintUsageDetails();
  }
  function syncLinkChanged() {
    connectionId++;
    queuedRows.clear();
    syncState = {};
    if (notifyWait) notifyWait.finish(null);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    paintSync();
    paintScreenLink();
    paintDrafts();
  }
  function quotaDate(row) {
    var value = String(row.reset || "").split("-").map(Number);
    if (value.length !== 3 || !value.every(Number.isInteger)) return null;
    var y = value[0], m = value[1], d = value[2];
    if (y < 2000 || y > 2255 || m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return null;
    return value;
  }
  function quotaPacket(name, row, seq, usb) {
    var slot = HOST_ORDER.indexOf(name);
    var p = new Uint8Array(usb ? HID_REPORT_LEN : 10);
    p.set([0xB5, usb ? 1 : 2, seq]);
    var parts = quotaDate(row);
    var at = usb ? 10 + 3 * slot : 5;
    if (usb) {
      p.fill(255, 3, 10);
      p[3 + slot] = row.tokens;
    } else {
      p[3] = slot;
      p[4] = row.tokens;
    }
    if (parts) p.set([parts[0] - 2000, parts[1], parts[2]], at);
    var last = usb ? 31 : 9;
    p[last] = xorRange(p, last);
    return p;
  }
  function receiptState(data, expected) {
    if (!data) return "";
    var p = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (p[0] === 1) p = p.subarray(1);
    if (p.length < 10 || p[0] !== 0xB6 || p[1] !== 2 || xorRange(p, 10)) return "";
    for (var i = 2; i <= 7; i++) if (p[i] !== expected[i]) return "";
    return ["", "ok", "sleep", "hidden"][p[8]] || "";
  }
  function onReceipt(event) {
    if (event.target !== bleNotify || !notifyWait) return;
    var result = receiptState(event.target.value, notifyWait.expected);
    if (result) notifyWait.finish(result);
  }
  async function sendReading(name, row, epoch) {
    var seq = syncSequence = syncSequence % 255 + 1;
    var expected = quotaPacket(name, row, seq, false);
    var dev = hidDev && hidDev.opened ? hidDev : null;
    if (!dev && !enhancedBle) return "desktop";
    if (!dev && !bleNotify) return "unsupported";
    for (var attempt = 0; attempt < 2 && epoch === connectionId; attempt++) {
      try {
        var state = await runHid(async function () {
          if (epoch !== connectionId || row !== readings[name]) return "";
          if (dev) {
            var id = featureReportId(dev);
            await withTimeout(dev.sendFeatureReport(id, quotaPacket(name, row, seq, true)), HID_TIMEOUT_MS);
            var data = await withTimeout(dev.receiveFeatureReport(id), HID_TIMEOUT_MS);
            var result = receiptState(data, expected);
            if (result) return result;
            var bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
            var tag = bytes[bytes[0] === 1 ? 1 : 0];
            return tag === 0xBC || tag === 0xC1 ? "legacy" : "";
          }
          var reply = new Promise(function (resolve) {
            notifyWait = { expected: expected, finish: resolve };
          });
          try {
            await withTimeout(writeBle(bleChar, expected), 900);
            return await withTimeout(reply, 750);
          } finally {
            notifyWait = null;
          }
        });
        if (state) return state;
      } catch (err) { /* retry once with the same sequence */ }
    }
    return "lost";
  }
  async function pushUsageNow(names) {
    if (!linked()) return;
    if (!hidDev && bleChar && !enhancedBle) {
      (names || TASK_LAYERS).forEach(function (name) {
        if (isRecent(readings[name])) syncState[name] = "desktop";
      });
      if (started) paintSync();
      return;
    }
    (names || TASK_LAYERS).forEach(function (name) {
      if (isRecent(readings[name])) queuedRows.set(name, readings[name]);
    });
    if (syncBusy) return;
    syncBusy = true;
    try {
      while (queuedRows.size) {
        var name = queuedRows.keys().next().value;
        var row = queuedRows.get(name), epoch = connectionId;
        queuedRows.delete(name);
        if (row !== readings[name] || !isRecent(row)) continue;
        syncState[name] = "sending";
        paintSync();
        var result = await sendReading(name, row, epoch);
        if (epoch === connectionId && readings[name] === row) syncState[name] = result;
        paintSync();
      }
    } finally {
      syncBusy = false;
    }
  }
  async function writeBle(ch, bytes) {
    if (ch.writeValueWithoutResponse && ch.properties.writeWithoutResponse) {
      return ch.writeValueWithoutResponse(bytes);
    }
    return ch.writeValue(bytes);
  }
  async function sendPkt(pkt, timeout) {
    if (hidDev && hidDev.opened) {
      var usb = usbSession();
      return runHid(async function () {
        await usb.send(pkt, timeout);
        return true;
      });
    }
    if (bleChar) {
      // BLE firmware supports light, power and reset here. Never truncate other operations.
      var len = { 0xBD: 10, 0xBE: 7, 0xBF: 3 }[pkt[0]];
      if (!len) return false;
      var ch = bleChar;
      return runHid(async function () {
        if (ch !== bleChar) return false;
        try {
          await withTimeout(writeBle(ch, pkt.slice(0, len)), 1200);
          return true;
        } catch (err) {
          return false;
        }
      });
    }
    return false;
  }
  // Keep all packets of a layer transaction on the same physical connection.
  function usbSession() {
    var dev = hidDev, epoch = connectionId;
    function check() {
      if (!dev || dev !== hidDev || !dev.opened || connectionId !== epoch) throw new Error("usb-disconnected");
    }
    async function send(packet, timeout) {
      check();
      await withTimeout(dev.sendFeatureReport(featureReportId(dev), packet), timeout || HID_TIMEOUT_MS);
      check();
    }
    async function ask(packet) {
      await send(packet);
      check();
      var data = await withTimeout(dev.receiveFeatureReport(featureReportId(dev)), HID_TIMEOUT_MS);
      check();
      var bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      return bytes[0] === 1 ? bytes.subarray(1) : bytes;
    }
    return { send, ask, check };
  }

  async function readLayer(usb, name) {
    var layer = UI_LAYERS.indexOf(name);
    var request = new Uint8Array(HID_REPORT_LEN);
    request.set([0xBC, 0, layer]);
    request[13] = xorRange(request, 13);
    var data = await usb.ask(request);
    if (data.length < 14 || data[0] !== 0xBC || data[1] !== 1 || data[2] !== layer ||
        xorRange(data, 13) !== data[13]) throw new Error("keys-invalid");
    var row = {};
    KEY_SLOTS.forEach(function (slot, i) {
      row[slot] = { mod: data[3 + i * 2], code: data[4 + i * 2] };
    });
    for (const slot of MACRO_SLOTS) {
      var steps = parseMacro(await usb.ask(packMacroRead(name, slot)), name, slot);
      if (!steps) throw new Error("macro-invalid");
      if (steps.length) row[slot].steps = steps;
    }
    return row;
  }

  async function pushKeys(name) {
    if (keyReadBusy || keyWriteBusy || resetBusy || !hidDev || !hidDev.opened) return false;
    var changes = changedSlots(name);
    if (!changes.length) return false;
    var draft = copyRow(keymap[name]);
    if (changes.some(function (slot) {
      var steps = draft[slot].steps || [];
      return steps.length > MACRO_N || (steps.length > 1 && steps.some(function (s) { return !s.code; }));
    })) {
      setStatus("macroIncomplete");
      return false;
    }
    var usb = usbSession();
    keyWriteBusy = true;
    paintDrafts();
    setStatus("writing");
    try {
      var confirmed = await runHid(async function () {
        // The device accepts a whole row for keys but separate packets for macros.
        // Refresh first so a change made by another editor is never blindly replaced.
        var target = await readLayer(usb, name);
        changes.forEach(function (slot) { target[slot] = draft[slot]; });
        await usb.send(packKeys(name, target));
        for (const slot of changes) {
          if (MACRO_SLOTS.includes(slot)) await usb.send(packMacro(name, slot, target));
        }
        var actual = await readLayer(usb, name);
        if (KEY_SLOTS.some(function (slot) {
          return bindingSignature(target[slot]) !== bindingSignature(actual[slot]);
        })) throw new Error("verify-keys");
        return actual;
      });
      usb.check();
      // Inputs are still responsive while USB is busy. Keep later edits pending.
      KEY_SLOTS.forEach(function (slot) {
        if (bindingSignature(keymap[name][slot]) === bindingSignature(draft[slot])) {
          keymap[name][slot] = copyRow(confirmed[slot]);
        }
      });
      baseKeys[name] = confirmed;
      saveKeymap();
      if (view === name) {
        if (started) paintKeys();
        setStatus(changedSlots(name).length ? "draftHint" : "keysWritten");
      }
      return true;
    } catch {
      setStatus("keysFail");
      return false;
    } finally {
      keyWriteBusy = false;
      paintDrafts();
    }
  }

  async function pushLight(name, meta) {
    var packet = packLight(name, meta);
    var sig = packet.slice(0, 10).join(",");
    if (sentLightSig[name] === sig) return true;
    sentLightSig[name] = sig;
    var epoch = connectionId;
    var ok = await sendPkt(packet).catch(function () { return false; });
    if (!ok && epoch === connectionId && sentLightSig[name] === sig) {
      delete sentLightSig[name];
      if (linked()) setStatus("lightFail");
    }
    return ok;
  }
  async function commitLight(name) {
    if (!linked() || applyingLight || resetBusy) return false;
    applyingLight = name;
    var applied = copyRow(lights[name]), epoch = connectionId;
    paintDrafts();
    try {
      delete sentLightSig[name];
      if (!await pushLight(name, applied) || connectionId !== epoch) return false;
      if (AUTO[name] && applied.mode === "event") eventLights[name] = applied;
      else delete eventLights[name];
      localStorage.setItem("kb3c-applied-events", JSON.stringify(eventLights));
      if (view === name) setStatus(JSON.stringify(applied) === JSON.stringify(lights[name]) ? "lightSent" : "lightSaved");
      return true;
    } catch {
      setStatus("saveFail");
      return false;
    } finally {
      applyingLight = "";
      paintDrafts();
      if (linked() && epoch === connectionId && eventLights[name]) pushLight(name, eventLights[name]);
    }
  }
  async function pushPower(mins) {
    return sendPkt(packPower(mins));
  }
  function paintPowerButton() {
    var apply = document.querySelector(".power-apply");
    if (!apply) return;
    var sleep = document.querySelector("[data-power='sleep']");
    var off = document.querySelector("[data-power='off']");
    apply.disabled = powerBusy || resetBusy || !validMinutes(sleep.value) || !validMinutes(off.value);
    apply.textContent = linked() ? (lang === "zh" ? "应用" : "Apply") : (lang === "zh" ? "保存" : "Save");
  }
  async function commitPower() {
    var sleepEl = document.querySelector("[data-power='sleep']");
    var offEl = document.querySelector("[data-power='off']");
    if (!sleepEl || !offEl || powerBusy || resetBusy ||
        !validMinutes(sleepEl.value) || !validMinutes(offEl.value)) return;
    var mins = { sleep: Number(sleepEl.value), off: Number(offEl.value) };
    try { localStorage.setItem("aikbd-power", JSON.stringify(mins)); }
    catch { setStatus("saveFail"); return; }
    delete sleepEl.dataset.edited;
    delete offEl.dataset.edited;
    if (!linked()) { setStatus("powerLocal"); return; }
    powerBusy = true;
    paintDrafts();
    var epoch = connectionId;
    var ok = await pushPower(mins).catch(function () { return false; });
    powerBusy = false;
    paintDrafts();
    setStatus(ok && epoch === connectionId ? "powerWritten" : "powerFail");
  }
  async function pullAllKeys() {
    if (keyReadBusy || keyWriteBusy || !hidDev || !hidDev.opened) return false;
    var usb = usbSession(), next = {};
    keyReadBusy = true;
    paintDrafts();
    setStatus("readingKeys");
    try {
      for (const name of UI_LAYERS) {
        next[name] = await runHid(() => readLayer(usb, name));
      }
      usb.check();
      UI_LAYERS.forEach(function (name) { mergeLayer(name, next[name]); });
      if (keySlot) keyMod = keymap[view][keySlot].mod & 15;
      saveKeymap();
      if (started) paint();
      setStatus(changedSlots(view).length ? "draftHint" : "keysRead");
      return true;
    } catch {
      setStatus(linked() ? "keysReadFail" : "unplugged");
      return false;
    } finally {
      keyReadBusy = false;
      paintDrafts();
    }
  }
  async function openDev(dev) {
    if (!dev) return;
    if (!dev.opened) await withTimeout(dev.open(), 2000, "open-timeout");
    hidDev = dev;
    syncLinkChanged();
    sentLightSig = {};
    markLink(true);
    setStatus("linkedMsg");
    if (await pullAllKeys() && dev === hidDev) {
      await pushUsageNow();
      if (dev === hidDev) resumeEventLights();
    }
  }
  function resumeEventLights() {
    TASK_LAYERS.forEach(function (name) {
      if (linked() && eventLights[name]) pushLight(name, eventLights[name]);
    });
  }
  async function connectUsb() {
    if (!navigator.hid) return false;
    var current = (await navigator.hid.getDevices()).find(isOurHid);
    if (!current) {
      var list = await navigator.hid.requestDevice({
        filters: [0x4c4a, 0x4a4c].map(function (vendorId) {
          return { vendorId, productId: 0x4155, usagePage: 0xff00, usage: 1 };
        })
      });
      current = list.find(isOurHid);
    }
    if (!current) return false;
    await openDev(current);
    return true;
  }
  async function connectBle() {
    if (!navigator.bluetooth) return false;
    // Discovery starts from the click. Wait for the selected transport only.
    var dev = await withTimeout(navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: BLE_PREFIX }], optionalServices: [BLE_SERVICE]
    }), 20000, "ble-timeout");
    return attachBle(dev);
  }
  async function attachBle(dev) {
    var binding = connectionId;
    var server, service, ch;
    try {
      server = await withTimeout(dev.gatt.connect(), 8000, "ble-connect");
      service = await withTimeout(server.getPrimaryService(BLE_SERVICE), 4000);
      ch = await withTimeout(service.getCharacteristic(BLE_WRITE), 4000);
    } catch (err) {
      if (dev !== bleDev && dev.gatt.connected) dev.gatt.disconnect();
      throw err;
    }
    var notify = null;
    if (enhancedBle) try {
      notify = await withTimeout(service.getCharacteristic(0xae02), 2500);
      await withTimeout(notify.startNotifications(), 2500);
      notify.addEventListener("characteristicvaluechanged", onReceipt);
    } catch (err) { notify = null; }
    if (binding !== connectionId || !dev.gatt.connected) {
      if (notify) notify.removeEventListener("characteristicvaluechanged", onReceipt);
      if (dev !== bleDev && dev.gatt.connected) dev.gatt.disconnect();
      return false;
    }
    bleNotify = notify;
    bleChar = ch;
    sentLightSig = {};
    bleDev = dev;
    syncLinkChanged();
    dev.addEventListener("gattserverdisconnected", function () {
      if (notify) notify.removeEventListener("characteristicvaluechanged", onReceipt);
      if (bleDev !== dev) return;
      bleDev = null;
      bleChar = null;
      bleNotify = null;
      if (!hidDev || !hidDev.opened) {
        markLink(false);
        setStatus("unplugged");
        syncLinkChanged();
        var epoch = connectionId, tries = 0;
        function retry() {
          if (epoch !== connectionId || linked()) return;
          attachBle(dev).catch(function () {
            if (++tries < 4 && epoch === connectionId) reconnectTimer = setTimeout(retry, tries * 3000);
          });
        }
        reconnectTimer = setTimeout(retry, 1500);
      }
    }, { once: true });
    markLink(true);
    setStatus("linkedMsg");
    await pushUsageNow();
    resumeEventLights();
    return true;
  }
  async function connectKnown(kind, enhanced) {
    if (connecting || linked() || keyReadBusy || keyWriteBusy || imageBusy) return;
    syncLinkChanged(); // cancel any retry from an earlier connection
    enhancedBle = kind === "ble" && !!enhanced;
    connecting = true;
    markLink(false);
    setStatus("finding");
    try {
      var ok = await (kind === "usb" ? connectUsb() : connectBle());
      if (!ok) setStatus("noLink");
    } catch {
      setStatus("noLink");
    } finally {
      connecting = false;
      markLink(linked());
    }
  }
  async function disconnect() {
    var usb = hidDev;
    hidDev = null;
    var dev = bleDev;
    bleDev = null;
    bleChar = null;
    bleNotify = null;
    syncLinkChanged();
    try { if (dev && dev.gatt.connected) dev.gatt.disconnect(); } catch (err) {}
    if (usb && usb.opened) usb.close().catch(function () {});
    markLink(false);
    setStatus("unplugged");
  }

  function keyLabel(mod, code) {
    if (!code) return "";
    var parts = [];
    if (mod & 0x08) parts.push("Win");
    if (mod & 0x04) parts.push("Alt");
    if (mod & 0x01) parts.push("Ctrl");
    if (mod & 0x02) parts.push("Shift");
    parts.push(codeName(code));
    return parts.join("+");
  }
  function slotText(slot) {
    var row = keymap[view];
    var k = row && row[slot];
    if (!k) return "";
    var steps = Array.isArray(k.steps) ? k.steps.filter(function (s) { return s && s.code; }) : [];
    if (steps.length > 1) return steps.map(function (s) { return keyLabel(s.mod, s.code); }).join(" → ");
    if (!k.code) return slot === "K1" ? codeName(0xF7) : t("none");
    return keyLabel(k.mod, k.code);
  }
  function paintSelectValues() {
    document.querySelectorAll(".select-box").forEach(function (box) {
      var slot = SELECT_SLOT[box.dataset.name];
      var em = box.querySelector(".pick-label em");
      if (!slot || !em) return;
      em.textContent = slotText(slot);
      box.title = em.textContent;
    });
  }
  function macroSteps(slot) {
    var k = keymap[view][slot];
    if (!k) return [];
    if (!Array.isArray(k.steps) || !k.steps.length) k.steps = [{ mod: k.mod || 0, code: k.code || 0, delay: 100 }];
    return k.steps;
  }
  function syncFirst(slot) {
    var k = keymap[view][slot];
    var first = k.steps && k.steps[0];
    if (!first) return;
    k.mod = first.mod & 255;
    k.code = first.code & 255;
  }
  function currentMeta() {
    if (!lights[view]) lights[view] = blankLight();
    return lights[view];
  }
  function activeLeaf(meta) {
    if (meta.mode === "event") return meta.events[meta.event] || meta.events.idle;
    return meta.regular;
  }
  function hsvToRgb(h, s, v) {
    var i = Math.floor(h * 6);
    var f = h * 6 - i;
    var p = v * (1 - s);
    var q = v * (1 - f * s);
    var tt = v * (1 - (1 - f) * s);
    var r = 0, g = 0, b = 0;
    switch (i % 6) {
      case 0: r = v; g = tt; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = tt; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = tt; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  function pageEl() {
    return document.querySelector(".shade-page.is-on");
  }
  function paint() {
    paintSync();
    paintLang();
    paintKeys();
    paintLight();
    paintScreen();
    paintChoices();
  }
  function screenReading(row) {
    if (!row || !Number.isFinite(row.tokens)) return { n: -1, state: "empty", footer: "NO DATA" };
    var n = Math.max(0, Math.min(100, Math.round(row.tokens)));
    var state = !isRecent(row) ? "stale" : (n <= 10 ? "low" : "fresh");
    var date = quotaDate(row);
    return { n: n, state: state, footer: date ? date.map(function (part) {
      return String(part).padStart(2, "0");
    }).join("-") : "REMAINING" };
  }
  function paintScreenLink() {
    var mark = document.querySelector(".lcd-link");
    if (mark) mark.dataset.link = (hidDev && hidDev.opened) ? "usb" : (bleChar ? "ble" : "idle");
  }
  function paintScreen() {
    var page = document.querySelector(".shade-page[data-page='3']");
    if (!page) return;
    var custom = !AUTO[view];
    var img = page.querySelector("[data-role='screen-preview']");
    var mins = loadPower();
    page.querySelectorAll("[data-power]").forEach(function (el) {
      if (document.activeElement === el || el.dataset.edited) return;
      el.value = String(el.dataset.power === "sleep" ? mins.sleep : mins.off);
    });
    paintPowerButton();
    var lcd = page.querySelector(".lcd");
    var data = screenReading(readings[view]);
    var pct = data.n < 0 ? "—" : data.n + "%";
    var fill = Math.max(0, data.n) + "%";
    var label = view.replace("Custom", "Custom ");
    var preview = document.getElementById("devicePreview");
    if (preview) {
      preview.querySelector("span").textContent = label;
      preview.querySelector("b").textContent = pct;
      preview.querySelector("b").hidden = custom;
      preview.querySelector("i").hidden = custom;
      preview.style.setProperty("--quota", fill);
      preview.dataset.reading = data.state;
      var art = preview.querySelector("img");
      art.hidden = !custom || !screens[view];
      if (!art.hidden) art.src = screens[view];
    }
    page.classList.toggle("is-auto", !custom);
    paintScreenLink();
    lcd.dataset.reading = data.state;
    lcd.setAttribute("aria-label", (lang === "zh" ? "屏幕预览 " : "Screen preview ") + label +
      (custom ? "" : " · " + pct + " · " + data.footer) +
      (data.state === "stale" ? (lang === "zh" ? " · 数据已过期" : " · Stale data") : ""));
    lcd.querySelector(".lcd-name").textContent = label;
    lcd.querySelector(".lcd-quota").hidden = custom;
    lcd.querySelector("[data-role='lcd-fill']").style.width = fill;
    lcd.querySelector(".lcd-digits").textContent = data.n < 0 ? "—" : String(data.n);
    lcd.querySelector(".lcd-footer").classList.toggle("is-label", !data.footer.includes("-"));
    lcd.querySelector("[data-role='lcd-date']").textContent = data.footer;
    if (custom && screens[view]) {
      img.hidden = false;
      img.src = screens[view];
    } else {
      img.hidden = true;
      img.removeAttribute("src");
    }
  }
  function paintLang() {
    document.querySelectorAll("[data-zh]").forEach(function (el) { el.textContent = el.dataset[lang]; });
    var tabs = document.querySelectorAll(".tab-pick .pick-label");
    ["tabSingle", "tabCombo", "tabMacro", "tabScreen"].forEach(function (key, i) {
      if (!tabs[i]) return;
      tabs[i].textContent = t(key);
      if (tabs[i].parentElement) tabs[i].parentElement.setAttribute("aria-label", t(key));
    });
    var usage = slotBtn("usage");
    if (usage) {
      var u0 = usage.querySelector(".when-off");
      var u1 = usage.querySelector(".when-on");
      usage.setAttribute("aria-label", t("usage"));
      if (u0) u0.textContent = t("usage");
      if (u1) u1.textContent = t("used");
    }
    var boot = slotBtn("boot");
    if (boot) {
      var b0 = boot.querySelector(".when-off");
      if (b0) b0.textContent = t("boot");
      var yn = boot.querySelectorAll("[data-choice]");
      if (yn[0]) yn[0].textContent = t("yes");
      if (yn[1]) yn[1].textContent = t("no");
    }
    var langBtn = slotBtn("lang");
    if (langBtn) {
      var l0 = langBtn.querySelector(".when-off");
      if (l0) l0.textContent = t("lang");
    }
    markLink(linked());
    var home = document.querySelector(".home-btn");
    if (home) home.setAttribute("aria-label", t("home"));
    document.querySelectorAll(".shade-page[data-page='0'] .hint").forEach(function (el) { el.textContent = t("hintSingle"); });
    document.querySelectorAll(".shade-page[data-page='1'] .hint").forEach(function (el) { el.textContent = t("hintCombo"); });
    document.querySelectorAll(".shade-page[data-page='2'] .hint").forEach(function (el) { el.textContent = t("hintMacro"); });
    var powerTitle = document.querySelector("[data-role='power-title']");
    if (powerTitle) powerTitle.textContent = t("powerTitle");
    var screenTitle = document.querySelector("[data-role='screen-title']");
    if (screenTitle) screenTitle.textContent = t("screenTitle");
    var powerSleep = document.querySelector("[data-role='power-sleep']");
    if (powerSleep) powerSleep.textContent = t("powerSleep");
    var powerOff = document.querySelector("[data-role='power-off']");
    if (powerOff) powerOff.textContent = t("powerOff");
    var sleepIn = document.querySelector("[data-power='sleep']");
    if (sleepIn) sleepIn.setAttribute("aria-label", t("sleepAria"));
    var offIn = document.querySelector("[data-power='off']");
    if (offIn) offIn.setAttribute("aria-label", t("offAria"));
    var screenHint = document.querySelector("[data-role='screen-hint']");
    if (screenHint) screenHint.textContent = AUTO[view]
      ? (lang === "zh" ? "下方日期是重置日。时钟和虚线表示数据已过期。" : "The date shows when your quota resets. A clock and dashed bar mark stale data.")
      : t("hintScreen");
    var voiceHint = document.querySelector("[data-role='voice-hint']");
    if (voiceHint) voiceHint.textContent = lang === "zh"
      ? "此处为本机预览。实机实时波形需要新版固件，原厂固件保留原动画。"
      : "Desktop preview only. A live waveform on the keyboard requires updated firmware.";
    document.querySelectorAll("[data-act='upload']").forEach(function (el) { el.textContent = t("upload"); });
    document.querySelectorAll("[data-code]").forEach(function (el) {
      var name = codeName(Number(el.dataset.code));
      if (name) el.textContent = name;
    });
    var tags = document.querySelectorAll(".shade-page .tag");
    tags.forEach(function (el) {
      if (el.textContent === "媒体" || el.textContent === "Media") el.textContent = t("media");
      if (el.textContent === "鼠标" || el.textContent === "Mouse") el.textContent = t("mouse");
      if (el.textContent === "间隔" || el.textContent === "Gap") el.textContent = t("gap");
    });
    document.querySelectorAll("[data-act='add']").forEach(function (el) { el.textContent = t("add"); });
    document.querySelectorAll("[data-act='del']").forEach(function (el) { el.textContent = t("del"); });
    document.querySelectorAll("[data-act='clear']").forEach(function (el) { el.textContent = t("clear"); });
    document.querySelectorAll("[data-mode='regular']").forEach(function (el) { el.textContent = t("modeRegular"); });
    document.querySelectorAll("[data-mode='event']").forEach(function (el) { el.textContent = t("modeEvent"); });
    document.querySelectorAll("[data-mode='off']").forEach(function (el) { el.textContent = t("modeOff"); });
    document.querySelectorAll("[data-event='idle']").forEach(function (el) { el.textContent = t("evIdle"); });
    document.querySelectorAll("[data-event='busy']").forEach(function (el) { el.textContent = t("evBusy"); });
    document.querySelectorAll("[data-event='done']").forEach(function (el) { el.textContent = t("evDone"); });
    document.querySelectorAll("[data-fx='solid']").forEach(function (el) { el.textContent = t("fxSolid"); });
    document.querySelectorAll("[data-fx='breathe']").forEach(function (el) { el.textContent = t("fxBreathe"); });
    document.querySelectorAll("[data-fx='marquee']").forEach(function (el) { el.textContent = t("fxMarquee"); });
    document.querySelectorAll("[data-fx='rainbow']").forEach(function (el) { el.textContent = t("fxRainbow"); });
    document.querySelectorAll("[data-slide='bright'] span").forEach(function (el) { el.textContent = t("bright"); });
    document.querySelectorAll("[data-slide='speed'] span").forEach(function (el) { el.textContent = t("time"); });
    document.querySelectorAll("[data-other='light']").forEach(function (el) { el.textContent = t("tabOtherLight"); });
    document.querySelectorAll("[data-other='screen']").forEach(function (el) { el.textContent = t("tabOtherScreen"); });
    var heading = document.querySelector(".panel-title");
    if (heading && editTab === "other") heading.textContent = lang === "zh" ? "设备设置" : "Device";
    if (statusKey) setStatus(statusKey);
    else {
      var hint = document.getElementById("statusHint");
      if (hint) hint.textContent = t("homeHint");
    }
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.querySelectorAll(".sheet-close").forEach(function (b) { b.setAttribute("aria-label", lang === "zh" ? "关闭" : "Close"); });
    document.body.classList.toggle("lang-en", lang === "en");
    var reset = document.querySelector(".reset-btn");
    if (reset) reset.setAttribute("aria-label", lang === "en" ? "Reset" : "恢复出厂设置");
    var verBtn = document.getElementById("appVer");
    if (verBtn) verBtn.setAttribute("aria-label", t("verCheck"));
    var verAsk = document.getElementById("verAsk");
    if (verAsk && !verAsk.hidden) paintVersionDialog();
    var ask = document.getElementById("ask");
    if (ask && ask.dataset.mode) fillAsk(ask.dataset.mode);
  }
  function paintChoices() {
    document.querySelectorAll('.mini-slot[data-kind="boot"] [data-choice]').forEach(function (el) {
      el.classList.toggle("is-choice", (el.dataset.choice === "1") === autostart);
    });
    document.querySelectorAll('.mini-slot[data-kind="lang"] [data-choice]').forEach(function (el) {
      el.classList.toggle("is-choice", el.dataset.choice === lang);
    });
  }
  function paintKeys() {
    paintDrafts();
    paintSelectValues();
    var page = pageEl();
    if (!page || editTab === "light" || editTab === "screen" || editTab === "other") return;
    var cur = keySlot && keymap[view] && keymap[view][keySlot];
    var step = editTab === "macro" && cur && cur.steps ? cur.steps[macroPick] : null;
    page.querySelectorAll("[data-mod]").forEach(function (el) {
      var bit = Number(el.dataset.mod);
      el.classList.toggle("picked", editTab !== "single" && !!(keyMod & bit));
    });
    page.querySelectorAll("[data-code]").forEach(function (el) {
      var code = Number(el.dataset.code);
      var match = false;
      if (editTab === "macro" && step) match = step.code === code && (step.mod & 15) === (keyMod & 15);
      else if (cur) match = cur.code === code && (editTab === "single" ? !(cur.mod & 15) : (cur.mod & 15) === (keyMod & 15));
      el.classList.toggle("picked", match);
    });
    var delay = page.querySelector("[data-delay]");
    if (delay && step && document.activeElement !== delay) delay.value = String(step.delay || 100);
    paintMacro();
  }
  function paintMacro() {
    var page = document.querySelector(".shade-page[data-page='2']");
    if (!page) return;
    var box = page.querySelector(".macro-flow");
    var slotBtn = page.querySelector("[data-role='macro-slot']");
    if (!box) return;
    box.textContent = "";
    var ready = editTab === "macro" && keySlot && keySlot !== "up" && keySlot !== "down" && keymap[view] && keymap[view][keySlot];
    if (!ready) {
      if (slotBtn) slotBtn.textContent = t("stepN", { n: 1, name: t("unset") });
      return;
    }
    var steps = macroSteps(keySlot);
    if (macroPick >= steps.length) macroPick = steps.length - 1;
    if (macroPick < 0) macroPick = 0;
    var row = null;
    steps.forEach(function (s, i) {
      if (i % 3 === 0) {
        row = document.createElement("div");
        row.className = "macro-row";
        box.appendChild(row);
      }
      var node = document.createElement("div");
      node.className = "macro-node";
      var b = document.createElement("button");
      b.type = "button";
      b.className = "keycap" + (i === macroPick ? " on" : "");
      b.dataset.act = "pick";
      b.dataset.step = String(i);
      var name = s.code ? keyLabel(s.mod, s.code) : t("unset");
      b.textContent = t("stepN", { n: i + 1, name: name });
      b.title = b.textContent;
      node.appendChild(b);
      row.appendChild(node);
      if (i < steps.length - 1 && i % 3 !== 2) {
        var bridge = document.createElement("span");
        bridge.className = "macro-bridge";
        var left = document.createElement("i");
        var label = document.createElement("span");
        label.textContent = (s.delay || 100) + "ms";
        var right = document.createElement("i");
        bridge.appendChild(left);
        bridge.appendChild(label);
        bridge.appendChild(right);
        row.appendChild(bridge);
      }
    });
    var selected = box.querySelector(".keycap.on");
    if (selected) box.scrollTop = selected.parentNode.parentNode.offsetTop;
    var cur = steps[macroPick];
    if (slotBtn) {
      var curName = cur && cur.code ? keyLabel(cur.mod, cur.code) : t("unset");
      slotBtn.textContent = t("stepN", { n: macroPick + 1, name: curName });
    }
  }
  function paintLight() {
    var page = document.querySelector('.shade-page[data-page="3"]');
    if (!page) return;
    var meta = currentMeta();
    var lit = activeLeaf(meta);
    var editOn = meta.mode !== "off";
    page.querySelectorAll("[data-mode]").forEach(function (el) {
      el.classList.toggle("on", el.dataset.mode === meta.mode);
    });
    page.querySelectorAll("[data-event]").forEach(function (el) {
      el.classList.toggle("on", meta.mode === "event" && el.dataset.event === meta.event);
      el.classList.toggle("dim", meta.mode !== "event");
    });
    page.querySelectorAll("[data-fx]").forEach(function (el) {
      el.classList.toggle("on", editOn && el.dataset.fx === lit.effect);
      el.classList.toggle("dim", !editOn);
    });
    var swatch = page.querySelector(".swatch");
    if (swatch) {
      var k = lit.brightness / 100;
      swatch.style.background = meta.mode === "off" ? "#3a3a3c" : "rgb(" + Math.round(lit.r * k) + "," + Math.round(lit.g * k) + "," + Math.round(lit.b * k) + ")";
    }
    ["r", "g", "b"].forEach(function (ch) {
      var input = page.querySelector('[data-ch="' + ch + '"]');
      if (input && document.activeElement !== input) input.value = String(lit[ch]);
      if (input) input.disabled = !editOn;
    });
    var bright = page.querySelector('[data-slide="bright"]');
    var speed = page.querySelector('[data-slide="speed"]');
    if (bright) {
      var knob = bright.querySelector(".bar i");
      if (knob) { knob.style.left = lit.brightness + "%"; knob.style.right = "auto"; }
      var em = bright.querySelector("em");
      if (em) em.textContent = lit.brightness + "%";
      bright.classList.toggle("dim", !editOn);
    }
    if (speed) {
      var on = editOn && lit.effect !== "solid";
      var knob2 = speed.querySelector(".bar i");
      if (knob2) { knob2.style.left = (lit.speed / 50 * 100) + "%"; knob2.style.right = "auto"; }
      var em2 = speed.querySelector("em");
      if (em2) em2.textContent = (lit.speed / 10).toFixed(1) + "s";
      speed.classList.toggle("dim", !on);
    }
    var note = page.querySelector(".light .hint");
    if (note) {
      note.textContent = TASK_LAYERS.indexOf(view) >= 0 ? t("lightFollow", { name: view }) : t("lightCustom");
    }
  }
  function assignKey(mod, code) {
    if (editTab === "light" || editTab === "screen" || editTab === "other") return;
    if (!keySlot) {
      setStatus("hintPick");
      return;
    }
    if (editTab === "macro" && (keySlot === "up" || keySlot === "down")) {
      setStatus("hintMacroDial");
      return;
    }
    var wheel = code === 0xF8 || code === 0xF9;
    var useMod = editTab === "single" || (code >= 0xF0 && !wheel) ? 0 : (mod & 255);
    var k = keymap[view][keySlot];
    var same = function (storedMod, storedCode) {
      if (!code || storedCode !== (code & 255)) return false;
      if (editTab === "single") return !(storedMod & 15);
      return (storedMod & 15) === (useMod & 15);
    };
    if (editTab === "macro") {
      var steps = macroSteps(keySlot);
      var step = steps[macroPick] || steps[0];
      if (same(step.mod, step.code)) {
        step.mod = 0;
        step.code = 0;
        keyMod = 0;
      } else {
        step.mod = useMod;
        step.code = code & 255;
        keyMod = useMod & 15;
      }
      syncFirst(keySlot);
    } else if (same(k.mod, k.code)) {
      k.mod = 0;
      k.code = 0;
      delete k.steps;
      keyMod = 0;
    } else {
      k.mod = useMod;
      k.code = code & 255;
      delete k.steps;
      keyMod = useMod & 15;
    }
    saveKeymap();
    paintKeys();
    setStatus(changedSlots(view).length ? "draftHint" : "restored");
  }
  function writeLeaf(patch) {
    var meta = currentMeta();
    if (meta.mode === "off") return;
    Object.assign(activeLeaf(meta), patch);
    saveLights();
    paintLight();
    setStatus("lightSaved");
  }
  function readTab() {
    var on = 0;
    document.querySelectorAll(".tab-pick").forEach(function (el, i) {
      if (el.classList.contains("is-on")) on = i;
    });
    editTab = TABS[on] || "single";
  }
  function onShadeClick(e) {
    var page = e.target.closest(".shade-page");
    if (!page) return;
    var mod = e.target.closest("[data-mod]");
    if (mod) {
      if (editTab !== "combo" && editTab !== "macro") {
        setStatus("hintNoMod");
        return;
      }
      keyMod ^= Number(mod.dataset.mod);
      if (editTab === "macro" && keySlot && keySlot !== "up" && keySlot !== "down") {
        var steps = macroSteps(keySlot);
        if (steps[macroPick]) steps[macroPick].mod = keyMod & 15;
        syncFirst(keySlot);
        saveKeymap();
        setStatus("draftHint");
      }
      paintKeys();
      return;
    }
    var cap = e.target.closest("[data-code]");
    if (cap) {
      assignKey(keyMod, Number(cap.dataset.code));
      return;
    }
    var act = e.target.closest("[data-act]");
    if (act && act.dataset.act === "sendImage") {
      uploadScreen(view);
      return;
    }
    if (act && act.dataset.act === "upload") {
      pickImage();
      return;
    }
    if (act) {
      onMacroAct(act.dataset.act, act);
      return;
    }
    var mode = e.target.closest("[data-mode]");
    if (mode) {
      currentMeta().mode = mode.dataset.mode;
      saveLights();
      paintLight();
      setStatus("lightSaved");
      return;
    }
    var ev = e.target.closest("[data-event]");
    if (ev && currentMeta().mode === "event") {
      currentMeta().event = ev.dataset.event;
      saveLights();
      paintLight();
      setStatus("lightSaved");
      return;
    }
    var fx = e.target.closest("[data-fx]");
    if (fx && currentMeta().mode !== "off") {
      writeLeaf({ effect: fx.dataset.fx });
      return;
    }
    var palette = e.target.closest(".palette");
    if (palette && currentMeta().mode !== "off") {
      var rect = palette.getBoundingClientRect();
      var x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      var y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      var rgb = hsvToRgb(x, 1, 1 - y);
      writeLeaf({ r: rgb[0], g: rgb[1], b: rgb[2] });
    }
  }
  function onMacroAct(act, el) {
    if (editTab !== "macro" || !keySlot || keySlot === "up" || keySlot === "down") {
      if (act === "clear") assignKey(0, 0);
      else if (act !== "clear") setStatus(keySlot === "up" || keySlot === "down" ? "hintMacroDial" : "hintPick");
      return;
    }
    var steps = macroSteps(keySlot);
    if (act === "add") {
      if (steps.length >= MACRO_N) {
        setStatus("macroFull");
        return;
      }
      steps.splice(macroPick + 1, 0, { mod: 0, code: 0, delay: 100 });
      macroPick += 1;
    } else if (act === "del") {
      if (steps.length < 2) return;
      steps.splice(macroPick, 1);
      if (macroPick >= steps.length) macroPick = steps.length - 1;
      syncFirst(keySlot);
    } else if (act === "pick") {
      var i = Number(el && el.dataset.step);
      if (i >= 0 && i < steps.length) {
        macroPick = i;
        keyMod = steps[i].mod & 15;
      }
    } else if (act === "clear") {
      assignKey(0, 0);
      return;
    }
    if (act !== "pick") {
      saveKeymap();
      setStatus("draftHint");
    }
    paintKeys();
  }
  function onSlide(bar, clientX) {
    var slide = bar.closest("[data-slide]");
    if (!slide || slide.classList.contains("dim")) return;
    var rect = bar.getBoundingClientRect();
    var pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    if (slide.dataset.slide === "bright") writeLeaf({ brightness: Math.round(pct * 100) });
    else writeLeaf({ speed: Math.round(pct * 50) });
  }
  function applyUsage(usage) {
    if (!usage) return;
    var fresh = [];
    TASK_LAYERS.forEach(function (name) {
      var row = usage[name];
      if (!row) return;
      if (row.at && readings[name] && row.at < readings[name].at) {
        row = { error: "older sample" };
      }
      if (Number.isFinite(row.tokens) && row.tokens >= 0 && row.tokens <= 100) {
        var periods = Array.isArray(row.periods) ? row.periods.filter(function (p) {
          return p && Number.isFinite(p.tokens) && p.tokens >= 0 && p.tokens <= 100;
        }).map(function (p) {
          return { tokens: Math.round(p.tokens), reset: p.reset, seconds: p.seconds };
        }) : [];
        readings[name] = { tokens: Math.round(row.tokens), reset: row.reset, at: row.at || Date.now(),
          source: row.source || "online", seconds: row.seconds, periods: periods };
        delete usageErrors[name];
        syncState[name] = "wait";
        fresh.push(name);
      } else {
        if (readings[name]) readings[name] = Object.assign({}, readings[name], { invalid: true });
        queuedRows.delete(name);
        var reason = String(row.error || "");
        usageErrors[name] = /没找到/.test(reason) ? "missing" : /登录/.test(reason) ? "login" : "failed";
        syncState[name] = readings[name] ? "stale" : usageErrors[name];
      }
    });
    try { localStorage.setItem("aikbd-usage", JSON.stringify(readings)); } catch (err) {}
    if (fresh.length) {
      pushUsageNow(fresh);
    }
    if (usage[view]) paintScreen();
    paintSync();
  }
  function paintTask() {
    var el = document.getElementById("taskStatus");
    if (!el) return;
    var phase = phaseEvent(view);
    el.hidden = !AUTO[view] || phase === "idle";
    el.dataset.task = phase;
    el.textContent = t(phase === "busy" ? "evBusy" : "evDone");
  }
  function applyTask(task) {
    if (!task) return;
    TASK_LAYERS.forEach(function (name) {
      var v = task[name] | 0;
      taskPhase[name] = (v === 1 || v === 2) ? v : 0;
    });
    paintTask();
    TASK_LAYERS.forEach(function (name) {
      if (!resetBusy && linked() && applyingLight !== name && eventLights[name]) pushLight(name, eventLights[name]);
    });
  }
  function fillAsk(mode) {
    var ask = document.getElementById("ask");
    var askText = document.getElementById("askText");
    var askYes = document.getElementById("askYes");
    var askNo = document.getElementById("askNo");
    if (!ask || !askText || !askYes || !askNo) return;
    var confirm = mode !== "need" && mode !== "fail";
    ask.dataset.mode = confirm ? "confirm" : mode;
    askText.textContent = t(mode === "need" ? "factoryNeed" : mode === "fail" ? "factoryFail" : "factoryAsk");
    askYes.hidden = !confirm;
    askYes.textContent = t("yes");
    askNo.textContent = confirm ? t("no") : t("ok");
  }
  function paintVersionDialog() {
    var shown = document.getElementById("appVer");
    document.getElementById("verCurrent").textContent = t("verCurrent") + shown.textContent;
    document.getElementById("verNext").textContent = lang === "zh"
      ? "独立测试版，设置与原厂客户端分开保存。原厂蓝牙连接下，剩余额度仅在电脑端显示。"
      : "Standalone preview with separate settings. With factory firmware, Bluetooth usage is shown only on this computer.";
    document.getElementById("verNo").textContent = t("verCancel");
  }
  function checkClientVersion() {
    paintVersionDialog();
    document.getElementById("verAsk").hidden = false;
  }
  function openSite() {
    var url = lang === "en" ? "https://doiokb.com/index.php?lang=en" : "https://doiokb.com/";
    if (window.kb3c && window.kb3c.openExternal) window.kb3c.openExternal(url);
    else window.open(url, "_blank", "noopener");
  }
  function setLang(next) {
    lang = next === "en" ? "en" : "zh";
    localStorage.setItem("aikbd-lang", lang);
    paint();
  }
  function setAutostart(on) {
    autostart = !!on;
    localStorage.setItem("aikbd-autostart", autostart ? "1" : "0");
    paintChoices();
    if (window.kb3c && window.kb3c.openAtLogin) window.kb3c.openAtLogin(autostart);
  }
  function pickImage() {
    if (AUTO[view]) return;
    var input = document.getElementById("kb3cImage");
    if (input) input.click();
  }
  async function onImageFile(file) {
    if (!file) return;
    if (AUTO[view]) {
      setStatus("screenAuto");
      return;
    }
    if (file.type !== "image/png") {
      setStatus("pngOnly");
      return;
    }
    var url = await new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.readAsDataURL(file);
    });
    var ok = await new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img.naturalWidth === 128 && img.naturalHeight === 95); };
      img.onerror = function () { resolve(false); };
      img.src = url;
    });
    if (!ok) {
      setStatus("pngSize");
      return;
    }
    screens[view] = url;
    try { localStorage.setItem("aikbd-screen", JSON.stringify(screens)); } catch (err) {}
    paintScreen();
    setStatus(hidDev && hidDev.opened ? "imageSaved" : "imageLocal");
    paintDrafts();
  }
  async function uploadScreen(name) {
    if (imageBusy || resetBusy || !screens[name] || !hidDev || !hidDev.opened) return;
    imageBusy = true;
    paintDrafts();
    try { await sendScreen(name); }
    catch { setStatus("imageFail"); }
    finally { imageBusy = false; paintDrafts(); }
  }
  async function sendScreen(name) {
    if (AUTO[name] || !screens[name] || !hidDev || !hidDev.opened) return false;
    var epoch = connectionId;
    var raw = await new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement("canvas");
        canvas.width = 128;
        canvas.height = 95;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, 128, 95);
        var rgba = ctx.getImageData(0, 0, 128, 95).data;
        var bytes = new Uint8Array(128 * 95 * 2);
        for (var i = 0, p = 0; i < rgba.length; i += 4, p += 2) {
          var v = ((rgba[i] >> 3) << 11) | ((rgba[i + 1] >> 2) << 5) | (rgba[i + 2] >> 3);
          bytes[p] = v & 255;
          bytes[p + 1] = v >> 8;
        }
        resolve(bytes);
      };
      img.onerror = function () { reject(new Error("bad")); };
      img.src = screens[name];
    });
    var layer = UI_LAYERS.indexOf(name);
    var total = Math.ceil(raw.length / 55);
    for (var i = 0; i < total; i++) {
      var pkt = new Uint8Array(HID_REPORT_LEN);
      var off = i * 55;
      var n = Math.min(55, raw.length - off);
      pkt[0] = 0xB9;
      pkt[1] = 1;
      pkt[2] = i & 255;
      pkt[3] = (i >> 8) & 255;
      pkt[4] = total & 255;
      pkt[5] = (total >> 8) & 255;
      pkt[6] = layer & 255;
      pkt[7] = xorRange(pkt, 7);
      pkt.set(raw.subarray(off, off + n), 8);
      if (epoch !== connectionId) throw new Error("image-interrupted");
      var sent = await sendPkt(pkt, 1500);
      if (!sent) {
        setStatus("imageFail");
        return false;
      }
    }
    setStatus("imageSent");
    return true;
  }

  window.KB3C = {
    fillAsk: fillAsk,
    onSlot: function (slot, e) {
      var choice = e.target.closest && e.target.closest("[data-choice]");
      var kind = slot.dataset.kind;
      if (kind === "glass") {
        var solid = document.body.classList.toggle("solid");
        slot.setAttribute("aria-pressed", String(!solid));
        localStorage.setItem("kb3c-material", solid ? "solid" : "glass");
        return true;
      }
      if (kind === "boot" || kind === "lang") {
        if (!slot.classList.contains("is-on")) {
          setSlot(kind, true);
          paintChoices();
          return true;
        }
        if (choice && kind === "boot") setAutostart(choice.dataset.choice === "1");
        else if (choice && kind === "lang") setLang(choice.dataset.choice);
        setSlot(kind, false);
        return true;
      }
      if (kind === "link") {
        if (linked()) disconnect();
        else {
          document.getElementById("enhancedBle").checked = false;
          document.getElementById("connectionSheet").showModal();
        }
        return true;
      }
      if (kind === "usage") {
        setStatus("reading");
        if (window.kb3c && window.kb3c.refreshUsage) window.kb3c.refreshUsage();
        else setStatus("usageNeedApp");
        return true;
      }
      return false;
    },
    onSelect: function (pick) {
      var slot = SELECT_SLOT[pick.dataset.name];
      var dial = slot === "up" || slot === "down";
      if (!pick.classList.contains("is-on")) {
        if (slot && slot === keySlot) keySlot = "";
        if (!keySlot) clearSlotStatus();
        paintKeys();
        return;
      }
      if (slot) {
        keySlot = slot;
        macroPick = 0;
        if (keymap[view][keySlot]) keyMod = keymap[view][keySlot].mod & 15;
        if (dial && editTab === "macro") {
          editTab = "single";
          if (window.paperSelectTab) window.paperSelectTab(0);
        }
        showSlotStatus(slot);
      }
      paint();
    },
    onLayer: function (name) {
      if (UI_LAYERS.indexOf(name) < 0) return;
      view = name;
      macroPick = 0;
      if (keySlot && keymap[view] && keymap[view][keySlot]) keyMod = keymap[view][keySlot].mod & 15;
      if (started) {
        if (editTab === "other") setStatus("deviceHint");
        else if (changedSlots(view).length) setStatus("draftHint");
        else setStatus(SLOT_STATUS[keySlot] || "homeHint");
        paint();
      }
    },
    onTab: function () {
      readTab();
      if (editTab === "single") keyMod = 0;
      if (editTab === "macro") macroPick = 0;
      if (editTab === "other") setStatus("deviceHint");
      else if (keySlot) showSlotStatus(keySlot);
      if (started) paint();
    },
    onFactoryYes: async function () {
      var ask = document.getElementById("ask");
      if (!linked()) {
        fillAsk("need");
        return;
      }
      if (keyReadBusy || keyWriteBusy || imageBusy || resetBusy || powerBusy || applyingLight) return;
      resetBusy = true;
      var epoch = connectionId;
      var ok = await sendPkt(packFactory()).catch(function () { return false; });
      resetBusy = false;
      if (epoch !== connectionId) return;
      if (!ok) {
        fillAsk("fail");
        return;
      }
      UI_LAYERS.forEach(function (name) {
        keymap[name] = blankKeys();
        baseKeys[name] = blankKeys();
        lights[name] = blankLight();
      });
      saveKeymap();
      saveLights();
      eventLights = {};
      localStorage.removeItem("kb3c-applied-events");
      screens = {};
      try { localStorage.setItem("aikbd-screen", "{}"); } catch (err) {}
      document.querySelectorAll("[data-power]").forEach(function (el) { delete el.dataset.edited; });
      localStorage.removeItem("aikbd-power");
      keySlot = "";
      keyMod = 0;
      macroPick = 0;
      view = "Claude";
      ask.hidden = true;
      fillAsk("confirm");
      if (window.sheetSpin) window.sheetSpin(0);
      paint();
      if (hidDev && hidDev.opened) {
        await new Promise(function (resolve) { setTimeout(resolve, 500); });
        if (epoch !== connectionId || !await pullAllKeys()) return;
      }
      setStatus("factoryDone");
    },
    start: function () {
      if (started) return;
      started = true;
      document.getElementById("applyKeys").addEventListener("click", function () { pushKeys(view); });
      document.getElementById("restoreKeys").addEventListener("click", restoreLayer);
      document.getElementById("sendLight").addEventListener("click", function () { commitLight(view); });
      document.getElementById("showUsage").addEventListener("click", function () {
        document.getElementById("usageSheet").showModal();
        paintUsageDetails();
      });
      document.getElementById("refreshDetails").addEventListener("click", function () { slotBtn("usage").click(); });
      var connectionSheet = document.getElementById("connectionSheet");
      connectionSheet.querySelectorAll("[data-connect]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          connectionSheet.close();
          connectKnown(btn.dataset.connect, document.getElementById("enhancedBle").checked);
        });
      });
      var home = document.querySelector(".home-btn");
      if (home) home.addEventListener("click", openSite);
      var verBtn = document.getElementById("appVer");
      if (verBtn) verBtn.addEventListener("click", function () { checkClientVersion(); });
      var verNo = document.getElementById("verNo");
      var verAsk = document.getElementById("verAsk");
      if (verNo && verAsk) verNo.addEventListener("click", function () { verAsk.hidden = true; });
      readTab();
      var stage = document.getElementById("stage");
      if (stage && stage.dataset.layer) view = stage.dataset.layer;
      var pages = document.querySelector(".shade-pages");
      if (pages) {
        pages.addEventListener("click", onShadeClick);
        pages.addEventListener("change", function (e) {
          var delay = e.target.closest && e.target.closest("[data-delay]");
          if (delay) {
            if (editTab !== "macro" || !keySlot || keySlot === "up" || keySlot === "down") return;
            var steps = macroSteps(keySlot);
            var step = steps[macroPick];
            if (!step) return;
            var n = normalizeDelay(delay.value);
            step.delay = n;
            delay.value = String(n);
            saveKeymap();
            paintKeys();
            setStatus("draftHint");
            return;
          }
          var rgb = e.target.closest && e.target.closest("[data-ch]");
          if (rgb) {
            var meta = currentMeta();
            var leaf = activeLeaf(meta);
            var patch = { r: leaf.r, g: leaf.g, b: leaf.b };
            patch[rgb.dataset.ch] = Math.max(0, Math.min(255, Math.round(Number(rgb.value) || 0)));
            writeLeaf(patch);
            return;
          }
        });
        pages.addEventListener("input", function (e) {
          if (!e.target.matches("[data-power]")) return;
          e.target.dataset.edited = "1";
          paintPowerButton();
        });
        pages.querySelector(".power-apply").addEventListener("click", commitPower);
        pages.addEventListener("pointerdown", function (e) {
          var bar = e.target.closest && e.target.closest(".bar");
          if (!bar) return;
          onSlide(bar, e.clientX);
          function move(ev) { onSlide(bar, ev.clientX); }
          function up() {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
          }
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        });
      }
      var input = document.createElement("input");
      input.id = "kb3cImage";
      input.type = "file";
      input.accept = "image/png";
      input.style.position = "fixed";
      input.style.left = "-2000px";
      input.style.top = "0";
      input.style.width = "1px";
      input.style.height = "1px";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.addEventListener("change", function () {
        var file = input.files && input.files[0];
        input.value = "";
        if (file) onImageFile(file);
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.repeat || ev.isComposing || !keySlot || editTab === "other" || ev.key === "Tab" ||
            document.querySelector("dialog[open], .ask:not([hidden])")) return;
        if (ev.target.closest("button") && (ev.key === "Enter" || ev.key === " ")) return;
        var tag = ev.target && ev.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        var code = 0;
        if (ev.code && CODE_NAME) {
          var map = {
            Backquote: 0x35, Digit1: 0x1E, Digit2: 0x1F, Digit3: 0x20, Digit4: 0x21, Digit5: 0x22,
            Digit6: 0x23, Digit7: 0x24, Digit8: 0x25, Digit9: 0x26, Digit0: 0x27,
            Minus: 0x2D, Equal: 0x2E, Backspace: 0x2A, Tab: 0x2B, BracketLeft: 0x2F, BracketRight: 0x30,
            Backslash: 0x31, Semicolon: 0x33, Quote: 0x34, Enter: 0x28, Comma: 0x36, Period: 0x37,
            Slash: 0x38, Space: 0x2C, Escape: 0x29, CapsLock: 0x39,
            Insert: 0x49, Home: 0x4A, PageUp: 0x4B, Delete: 0x4C, End: 0x4D, PageDown: 0x4E,
            ArrowRight: 0x4F, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52
          };
          if (/^Key[A-Z]$/.test(ev.code)) code = 0x04 + ev.code.charCodeAt(3) - 65;
          else if (/^F([1-9]|1[0-2])$/.test(ev.code)) code = 0x39 + Number(ev.code.slice(1));
          else code = map[ev.code] || 0;
        }
        if (!code) return;
        ev.preventDefault();
        var mod = 0;
        if (ev.ctrlKey) mod |= 0x01;
        if (ev.shiftKey) mod |= 0x02;
        if (ev.altKey) mod |= 0x04;
        if (ev.metaKey) mod |= 0x08;
        assignKey(mod, code);
      });
      if (navigator.hid) {
        navigator.hid.addEventListener("disconnect", function (ev) {
          if (ev.device === hidDev) {
            hidDev = null;
            syncLinkChanged();
            sentLightSig = {};
            markLink(!!bleChar);
            setStatus(bleChar ? "linkedMsg" : "unplugged");
            if (bleChar) pushUsageNow();
          }
        });
      }
      if (window.kb3c) {
        if (window.kb3c.onUsage) window.kb3c.onUsage(applyUsage);
        if (window.kb3c.onTask) window.kb3c.onTask(applyTask);
        if (window.kb3c.onUsageBusy) window.kb3c.onUsageBusy(function (busy) {
          usageBusy = busy;
          setSlot("usage", busy);
          paintSync();
          slotBtn("usage").disabled = busy;
          if (!busy && statusKey === "reading") setStatus(editTab === "other" ? "deviceHint" : "homeHint");
        });
        if (window.kb3c.version) {
          window.kb3c.version().then(function (ver) {
            var el = document.getElementById("appVer");
            if (el && ver) el.textContent = String(ver);
          }).catch(function () {});
        }
        if (window.kb3c.openAtLogin) {
          window.kb3c.openAtLogin().then(function (on) {
            if (typeof on !== "boolean") return;
            autostart = on;
            localStorage.setItem("aikbd-autostart", on ? "1" : "0");
            paintChoices();
          }).catch(function () {});
        }
      }
      setInterval(function () {
        paintSync();
        if (AUTO[view] && readings[view] && !isRecent(readings[view])) paintScreen();
      }, 15000);
      var solid = localStorage.getItem("kb3c-material") === "solid";
      document.body.classList.toggle("solid", solid);
      slotBtn("glass").setAttribute("aria-pressed", String(!solid));
      paint();
    }
  };
})();
