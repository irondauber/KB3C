// Filesystem scans and synchronous SQLite calls must not block the Electron event loop.
const { parentPort, workerData } = require("worker_threads");

if (workerData === "task") {
  const { pollTasks } = require("./task");
  parentPort.on("message", () => {
    try { parentPort.postMessage({ value: pollTasks() }); }
    catch { parentPort.postMessage({ value: null }); }
  });
} else {
  const { pollUsage } = require("./usage");
  const running = new Set();
  parentPort.on("message", (msg) => {
    if (msg !== "poll") return;
    pollUsage((name, row) => parentPort.postMessage({ value: { [name]: row } }), running)
      .finally(() => { if (!running.size) parentPort.postMessage({ done: true }); });
  });
}
