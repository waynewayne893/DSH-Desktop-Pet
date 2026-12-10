// M2-T1 Electron spike — verifies D2 selection capabilities on this machine.
// Opens a real transparent/frameless/always-on-top window for ~3s, then self-quits.
// Results -> artifacts/m2/spike-result.json (+ spike-capture.png render evidence).
import { app, BrowserWindow, Tray, Menu, screen, nativeImage } from 'electron';
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'); // repo root
const OUT = join(ROOT, 'artifacts', 'm2');
mkdirSync(OUT, { recursive: true });

const result = { checks: {}, metrics: {}, electron: process.versions.electron, node: process.versions.node };
const t0 = Date.now();

// capturePage on transparent windows throws UnknownVizError with GPU compositing on this box;
// the pet engine can run software-rendered (pet sprite is 2D) — decision: disable HW accel.
app.disableHardwareAcceleration();

// --- minimal solid-color RGBA PNG (no deps) for the Tray icon ---
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii'); const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function solidPng(w, h, [r, g, b, a]) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < w; x++) {
      const i = y * stride + 1 + x * 4;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

result.checks.singleInstanceLock = app.requestSingleInstanceLock();
if (!result.checks.singleInstanceLock) {
  console.log(JSON.stringify({ aborted: 'another instance holds the lock' }));
  app.quit();
} else {
  app.whenReady().then(async () => {
    try {
      result.metrics.readyMs = Date.now() - t0;
      const displays = screen.getAllDisplays();
      result.checks.displayCount = displays.length;
      result.checks.primaryScaleFactor = screen.getPrimaryDisplay().scaleFactor;
      result.checks.primaryWorkArea = screen.getPrimaryDisplay().workArea;

      const win = new BrowserWindow({
        width: 200, height: 240, x: 120, y: 120,
        transparent: true, frame: false, resizable: false, hasShadow: false,
        alwaysOnTop: true, skipTaskbar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      });
      win.setAlwaysOnTop(true, 'screen-saver');
      result.checks.alwaysOnTopAfterSet = win.isAlwaysOnTop();

      const html = '<!doctype html><html><body style="margin:0;background:transparent">' +
        '<div style="position:absolute;left:20px;top:20px;width:160px;height:200px;border-radius:16px;' +
        'background:rgba(255,60,90,0.85);font:700 20px sans-serif;color:#fff;display:flex;align-items:center;' +
        'justify-content:center">PET</div></body></html>';
      await win.loadURL('data:text/html;charset=utf8,' + encodeURIComponent(html));

      // transparency evidence: corner pixel alpha must be 0, sprite pixel must be opaque.
      // Isolated: capturePage can fail (GPU/viz) without invalidating the other checks.
      let img = null;
      try {
        img = await win.webContents.capturePage();
        const size = img.getSize();
        const buf = img.toBitmap();
        const px = (x, y) => { const i = (y * size.width + x) * 4; return { a: buf[i + 3] }; };
        result.checks.cornerAlpha = px(2, 2).a;
        result.checks.spriteAlpha = px(100, 120).a;
        // sprite uses rgba(...,0.85) -> expect 255*0.85≈217; corner must be fully transparent
        result.checks.transparent = result.checks.cornerAlpha === 0 && result.checks.spriteAlpha >= 200;
      } catch (err) {
        result.checks.capturePageError = String(err && err.message || err);
      }

      // click-through: Electron 45 removed isIgnoreMouseEvents() — verify by calling
      // set + unset with forward:true (throw = fail; no-throw = capability present).
      try {
        win.setIgnoreMouseEvents(true, { forward: true });
        win.setIgnoreMouseEvents(false);
        result.checks.clickThroughToggle = 'ok (set/unset without throw)';
      } catch (err) {
        result.checks.clickThroughToggle = 'FAIL: ' + String(err && err.message || err);
      }

      const icon = nativeImage.createFromBuffer(solidPng(16, 16, [255, 60, 90, 255]), { scaleFactor: 1.0 });
      result.checks.trayIconNonEmpty = !icon.isEmpty();
      const tray = new Tray(icon);
      tray.setToolTip('dsh-desktop-pet spike');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'quit(spike)', click: () => app.quit() }]));
      result.checks.trayCreated = true;

      win.show();
      await new Promise((r) => setTimeout(r, 800));

      const mem = process.memoryUsage();
      result.metrics.rssMB = +(mem.rss / 1048576).toFixed(1);
      result.metrics.heapUsedMB = +(mem.heapUsed / 1048576).toFixed(1);
      result.metrics.totalMs = Date.now() - t0;
      result.metrics.appMetrics = app.getAppMetrics().map((m) => ({
        type: m.type, cpuPct: +((m.cpu?.percentCPUUsage ?? 0)).toFixed(2), memoryMB: +(m.memory?.workingSetSize / 1024).toFixed(1),
      }));

      if (img) writeFileSync(join(OUT, 'spike-capture.png'), img.toPNG());
      writeFileSync(join(OUT, 'spike-result.json'), JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result, null, 2));
    } catch (err) {
      result.error = String(err && err.stack || err);
      writeFileSync(join(OUT, 'spike-result.json'), JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result, null, 2));
    } finally {
      app.quit();
    }
  });
}
