const { app, BrowserWindow, session, ipcMain, Tray, Menu, nativeImage, shell, dialog, screen } = require("electron");
app.commandLine.appendSwitch("enable-experimental-web-platform-features");
const path = require("path");
app.setName("KB3C Studio");
const requestedProfile = app.commandLine.getSwitchValue("user-data-dir");
app.setPath("userData", requestedProfile && path.isAbsolute(requestedProfile)
  ? requestedProfile : path.join(app.getPath("appData"), "kb3c-studio"));
if (process.platform === "win32") app.setAppUserModelId("ai.kb3c.studio");

const { Worker } = require("worker_threads");
const { browserRequest } = require("./usage");
const USAGE_INTERVAL = 60000;

const VENDOR_PAGE = 0xff00;
const BLE_PREFIX = "KB3C";
let mainWindow = null;
let tray = null;
let quitting = false;

const APP_ICON = nativeImage.createFromPath(path.join(__dirname, "assets", "doio-icon.png"));

function showMain() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (process.platform === "darwin" && app.dock) app.dock.show();
  mainWindow.show();
  mainWindow.focus();
}

function buildTray() {
  if (tray) return;
  tray = new Tray(APP_ICON);
  tray.setToolTip(app.getName());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "打开", click: showMain },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        quitting = true;
        app.quit();
      }
    }
  ]));
  tray.on("click", showMain);
}

function isOurVendor(device) {
  return (device.vendorId === 0x4c4a || device.vendorId === 0x4a4c) && device.productId === 0x4155;
}

function hasVendorPage(device) {
  const cols = device.collections || [];
  if (cols.length) return cols.some((c) => c.usagePage === VENDOR_PAGE);
  if (device.usagePage) return device.usagePage === VENDOR_PAGE;
  return true;
}

function isKeyboard(device) {
  return isOurVendor(device) && hasVendorPage(device);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 1024,
    minHeight: 608,
    useContentSize: true,
    show: false,
    backgroundColor: "#141416",
    autoHideMenuBar: true,
    title: app.getName(),
    icon: APP_ICON,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", event => event.preventDefault());
  win.webContents.session.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const list = details.deviceList || [];
    const found = list.find(isKeyboard);
    callback(found ? found.deviceId : "");
  });

  let discoveryTimeout;
  win.webContents.on("select-bluetooth-device", (event, deviceList, callback) => {
    event.preventDefault();
    const found = (deviceList || []).find(d => (d.deviceName || "").startsWith(BLE_PREFIX));
    if (found) {
      clearTimeout(discoveryTimeout);
      discoveryTimeout = null;
      callback(found.deviceId);
    } else if (!discoveryTimeout) {
      discoveryTimeout = setTimeout(() => {
        discoveryTimeout = null;
        if (!win.isDestroyed()) callback("");
      }, 15000);
    }
  });
  win.once("closed", () => clearTimeout(discoveryTimeout));
  win.webContents.session.setBluetoothPairingHandler((details, callback) => {
    if (!["confirm", "confirmPin"].includes(details.pairingKind)) return callback({ confirmed: false });
    const pin = details.pin ? " · " + details.pin : "";
    dialog.showMessageBox(win, {
      type: "question", message: "确认与 KB3C 配对？" + pin,
      detail: "请确认键盘是你正在连接的设备。", buttons: ["取消", "配对"], defaultId: 0, cancelId: 0
    }).then(({ response }) => callback({ confirmed: response === 1 }), () => callback({ confirmed: false }));
  });

  function lockStageAspect() {
    if (win.isDestroyed() || win.isMaximized()) return;
    const [ww, wh] = win.getSize();
    const [cw, ch] = win.getContentSize();
    const frame = {
      width: Math.max(0, ww - cw),
      height: Math.max(0, wh - ch)
    };
    if (frame.width === 0 && frame.height === 0) return;
    win.setAspectRatio(1280 / 760, frame);
    const area = screen.getDisplayMatching(win.getBounds()).workAreaSize;
    const scale = Math.max(.8, Math.min(1, (area.width - frame.width) / 1280, (area.height - frame.height) / 760));
    win.setContentSize(Math.floor(1280 * scale), Math.floor(760 * scale));
    win.center();
  }

  win.once("ready-to-show", () => {
    lockStageAspect();
    if (app.commandLine.hasSwitch("start-minimized")) win.hide();
    else win.show();
  });
  win.loadFile(path.join(__dirname, "index.html"));

  const workers = new Map();
  let taskBusy = false;
  let previousTask = "";
  let usageBusy = false;
  function poll(kind) {
    if (win.isDestroyed() || (kind === "task" && taskBusy)) return;
    let worker = workers.get(kind);
    if (!worker) {
      worker = new Worker(path.join(__dirname, "poll-worker.js"), { workerData: kind });
      workers.set(kind, worker);
      worker.on("message", async (msg) => {
        if (win.isDestroyed() || workers.get(kind) !== worker) return;
        if (msg.http && kind === "usage") {
          // Retain Electron's proxy/network behavior. Only the local worker uses this channel.
          const { id, url, opts } = msg.http;
          let result;
          try { result = await browserRequest(url, opts); }
          catch { result = { status: 0, error: "Request failed" }; }
          if (workers.get(kind) === worker) worker.postMessage({ id, result });
          return;
        }
        if (kind === "task") {
          taskBusy = false;
          const signature = JSON.stringify(msg.value);
          if (previousTask === signature) return;
          previousTask = signature;
        }
        if (msg.done && kind === "usage") {
          usageBusy = false;
          win.webContents.send("usage-busy", false);
        }
        if (msg.value) win.webContents.send(kind, msg.value);
      });
      const stopped = () => {
        if (workers.get(kind) !== worker) return;
        workers.delete(kind);
        if (kind === "task") taskBusy = false;
        else if (!win.isDestroyed()) {
          usageBusy = false;
          win.webContents.send("usage-busy", false);
          const error = { error: "Unavailable" };
          win.webContents.send("usage", { Claude: error, Cursor: error, Codex: error });
        }
      };
      worker.on("error", stopped);
      worker.on("exit", stopped);
    }
    if (kind === "task") taskBusy = true;
    else {
      if (!usageBusy) win.webContents.send("usage-busy", true);
      usageBusy = true;
    }
    worker.postMessage("poll");
  }
  win.__pushUsage = () => poll("usage");
  let usageTimer, taskTimer;
  win.webContents.on("did-finish-load", () => {
    clearInterval(usageTimer);
    clearInterval(taskTimer);
    previousTask = "";
    if (usageBusy) win.webContents.send("usage-busy", true);
    else win.__pushUsage();
    poll("task");
    usageTimer = setInterval(win.__pushUsage, USAGE_INTERVAL);
    taskTimer = setInterval(() => poll("task"), 800);
  });
  win.once("closed", () => {
    clearInterval(usageTimer);
    clearInterval(taskTimer);
    for (const worker of workers.values()) worker.terminate();
    workers.clear();
  });

  win.on("close", (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
    if (process.platform === "darwin" && app.dock) app.dock.hide();
  });
  return win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on("second-instance", () => showMain());

if (gotLock) app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === "hid" || permission === "bluetooth");
  });
  ses.setPermissionCheckHandler((_wc, permission) => permission === "hid" || permission === "bluetooth");
  ses.setDevicePermissionHandler((details) => details.deviceType === "hid" || details.deviceType === "bluetooth");
  ipcMain.handle("open-at-login", (_event, enabled) => {
    try {
      if (typeof enabled === "boolean") app.setLoginItemSettings({ openAtLogin: enabled });
      return !!app.getLoginItemSettings().openAtLogin;
    } catch (err) {
      return !!enabled;
    }
  });
  ipcMain.handle("open-external", (_event, url) => {
    if (url === "https://doiokb.com/" || url === "https://doiokb.com/index.php?lang=en") {
      return shell.openExternal(url);
    }
    return false;
  });
  ipcMain.handle("app-version", () => require("./package.json").version);
  ipcMain.handle("usage-refresh", async () => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.__pushUsage) return mainWindow.__pushUsage();
    return null;
  });
  buildTray();
  mainWindow = createWindow();
});

app.on("activate", () => showMain());
app.on("before-quit", () => {
  quitting = true;
});
app.on("window-all-closed", () => {});
