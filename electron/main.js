// Menuli desktop shell. Loads the exact same web app from ../web.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage, protocol, net, session, desktopCapturer, dialog, nativeTheme, screen, clipboard } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

// Serve ../web over app://menuli/ so ES modules, IndexedDB and Firebase
// behave exactly like they do on the website.
const WEB_ROOT = path.join(__dirname, "..", "web");
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const APP_ID = "com.menuli.chat";
let startMax = false; // started in the tray: go full size the first time it opens
let win, tray, unread = 0, quitting = false;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => showWindow());
app.setAppUserModelId(APP_ID); // needed for Windows toast notifications

const icon = nativeImage.createFromPath(path.join(__dirname, "icon.png"));

// the window opens where and how big it was left
const MIN_W = 500, MIN_H = 520;
const PLACE = () => path.join(app.getPath("userData"), "window.json");
function lastPlace() {
  const area = screen.getPrimaryDisplay().workArea, fresh = { width: Math.max(MIN_W, Math.min(1120, Math.round(area.width * .86))), height: Math.max(MIN_H, Math.min(760, Math.round(area.height * .88))) }; // clearly smaller than the screen, so "restore down" does something
  try {
    const p = JSON.parse(fs.readFileSync(PLACE(), "utf8")), b = { x: p.x, y: p.y, width: p.width, height: p.height };
    if (!Object.values(b).every(Number.isInteger)) return fresh;
    const a = screen.getDisplayMatching(b).workArea; // that screen may be gone: at least a grabbable piece must be visible
    if (b.y < a.y - 10 || b.y > a.y + a.height - 60 || b.x > a.x + a.width - 100 || b.x + b.width < a.x + 100) return { ...fresh, max: !!p.max };
    if (b.width >= a.width && b.height >= a.height - 10) return { ...fresh, max: true };
    return { ...b, width: Math.max(MIN_W, b.width), max: !!p.max };
  } catch { return fresh; }
}
function savePlace() { if (!win || win.isDestroyed() || win.isMinimized()) return; // minimized says nothing about its real size
  try { fs.writeFileSync(PLACE(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch {} }

// the minimise, maximise and close buttons: no background, light or dark signs
const controls = (light) => ({ color: "#00000000", symbolColor: light ? "#e9eaf0" : "#23252d", height: 40 });
function createWindow() {
  const { max, ...place } = lastPlace();
  win = new BrowserWindow({
    ...place, minWidth: MIN_W, minHeight: MIN_H,
    title: "Menuli", icon, backgroundColor: "#0c0d12",
    autoHideMenuBar: true, show: false,
    titleBarStyle: "hidden", titleBarOverlay: controls(true), // the app runs to the top edge; Windows draws only its own buttons
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.loadURL("app://menuli/index.html");
  // started with Windows: stay in the tray instead of popping up
  if (!process.argv.includes("--hidden")) win.once("ready-to-show", () => { if (max) win.maximize(); win.show(); });
  else startMax = max;

  // Open links in the real browser, not inside the app. Only web and mail links:
  // file:, ms-msdt: and other schemes could start programs on the computer.
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); openOutside(url); } });

  // the mouse's back and forward buttons
  win.on("app-command", (e, cmd) => { const d = { "browser-backward": -1, "browser-forward": 1 }[cmd]; if (d) { e.preventDefault(); win.webContents.send("nav", d); } });
  // right-click: Electron shows nothing by itself
  win.webContents.on("context-menu", (_e, p) => {
    const items = [], wc = win.webContents, line = () => items.length && items.push({ type: "separator" });
    if (p.misspelledWord) { for (const w of p.dictionarySuggestions.slice(0, 5)) items.push({ label: w, click: () => wc.replaceMisspelling(w) }); items.push({ label: "Add to dictionary", click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }); }
    if (/^https?:/.test(p.linkURL)) { line(); items.push({ label: "Open link", click: () => openOutside(p.linkURL) }, { label: "Copy link", click: () => clipboard.writeText(p.linkURL) }); }
    if (p.isEditable) { line(); items.push({ role: "cut", enabled: p.editFlags.canCut }, { role: "copy", enabled: p.editFlags.canCopy }, { role: "paste", enabled: p.editFlags.canPaste }, { type: "separator" }, { role: "selectAll" }); }
    else if (p.selectionText.trim()) { line(); items.push({ role: "copy" }); }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  // Closing the window hides it to the tray so notifications keep coming
  win.on("close", (e) => { savePlace(); if (!quitting) { e.preventDefault(); win.hide(); } });
  win.on("focus", () => { unread = 0; updateTray(); win.flashFrame(false); });
}

function openOutside(url) {
  let u; try { u = new URL(url); } catch { return; }
  if (["https:", "http:", "mailto:"].includes(u.protocol)) shell.openExternal(u.href);
}

function showWindow() {
  if (!win) return;
  if (startMax) { startMax = false; win.maximize(); }
  if (win.isMinimized()) win.restore(); // before show(), which would drop "maximized"
  win.show(); win.focus();
}

function updateTray() {
  if (!tray) return;
  tray.setToolTip(unread ? `Menuli — ${unread} new` : "Menuli");
  if (win) win.setOverlayIcon(unread ? badge() : null, unread ? `${unread} new` : "");
}
function badge() {
  // tiny pink dot as the taskbar overlay
  const s = 16, buf = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = (y * s + x) * 4, d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 7) { buf[i] = 0x7e; buf[i + 1] = 0x6f; buf[i + 2] = 0xff; buf[i + 3] = 255; } // BGRA
  }
  return nativeImage.createFromBitmap(buf, { width: s, height: s });
}

// Self-update: the installed app checks the "windows-latest" release (latest.yml)
// at start and every 6 hours, downloads a newer build in the background, then
// asks to restart. If the answer is "Later", it installs the next time Menuli quits.
// The portable .exe can't replace itself, so it skips this.
let updateReady = false, checkNow = null, installNow = null;
// what Settings shows: s is idle, checking, none, loading (p percent), ready, error or off (this copy can't update)
let up = { v: app.getVersion(), s: "off" };
function setUp(u) { if (updateReady && u.s !== "ready") return; up = { v: up.v, next: up.next, ...u }; if (win && !win.isDestroyed()) win.webContents.send("update", up); }
ipcMain.handle("update-state", () => up);
ipcMain.on("update-check", () => checkNow?.());
ipcMain.on("update-restart", () => { if (updateReady) installNow?.(); });
function setupUpdates() {
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return;
  let autoUpdater;
  try { ({ autoUpdater } = require("electron-updater")); } catch (e) { console.warn(e); return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("error", (e) => { console.warn("update:", e?.message || e); setUp({ s: "error" }); });
  autoUpdater.on("checking-for-update", () => setUp({ s: "checking" }));
  autoUpdater.on("update-not-available", () => setUp({ s: "none" }));
  autoUpdater.on("update-available", (i) => setUp({ s: "loading", next: i.version, p: 0 }));
  autoUpdater.on("download-progress", (d) => setUp({ s: "loading", p: d.percent }));
  autoUpdater.on("update-downloaded", async (info) => {
    if (updateReady) return;
    updateReady = true; setUp({ s: "ready", next: info.version });
    installNow = () => { quitting = true; autoUpdater.quitAndInstall(true, true); };
    tray?.setContextMenu(trayMenu(installNow));
    const opts = {
      type: "info", buttons: ["Restart now", "Later"], defaultId: 0, cancelId: 1,
      title: "Menuli update", message: `A new version of Menuli (${info.version}) is ready.`,
      detail: "Restart to install it. Your chats stay. If you pick Later, it installs the next time Menuli closes.",
    };
    const { response } = win && win.isVisible() ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
    if (response === 0) installNow();
  });
  const check = () => { if (!updateReady && up.s !== "checking" && up.s !== "loading") autoUpdater.checkForUpdates().then((r) => r?.downloadPromise).catch((e) => { console.warn("update:", e?.message || e); setUp({ s: "error" }); }); };
  setUp({ s: "idle" }); checkNow = check;
  setTimeout(check, 10_000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

function trayMenu(installUpdate) {
  return Menu.buildFromTemplate([
    { label: "Open Menuli", click: showWindow },
    ...(installUpdate ? [{ label: "Restart to update", click: installUpdate }] : []),
    { label: "Start with Windows", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, args: ["--hidden"] }) },
    { type: "separator" },
    { label: "Quit", click: () => { quitting = true; app.quit(); } },
  ]);
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "tray.png")).resize({ width: 16, height: 16 }));
  tray.setContextMenu(trayMenu());
  tray.on("click", showWindow);
  updateTray();
}

ipcMain.on("theme", (_e, dark) => { nativeTheme.themeSource = dark ? "dark" : "light"; });
ipcMain.on("controls", (_e, light) => { try { win?.setTitleBarOverlay(controls(!!light)); } catch {} }); // not on every system
ipcMain.on("emoji", () => { if (app.isEmojiPanelSupported()) app.showEmojiPanel(); });
// what's on screen or in the notification centre, per chat. Windows only lets us remove a notification
// through the object that showed it, so they are kept until their chat is opened (it keeps 20 itself)
const notes = new Map(); // chat → [Notification]
ipcMain.on("seen", (_e, chat) => { const list = notes.get(String(chat)) || []; notes.delete(String(chat)); for (const n of list) { try { n.close(); } catch {} } });
ipcMain.on("notify", (_e, { title, body, chat }) => {
  if (win && win.isVisible() && win.isFocused()) return;
  unread++; updateTray();
  if (win) win.flashFrame(true);
  if (Notification.isSupported()) {
    const n = new Notification({ title: String(title).slice(0, 80), body: String(body || "").slice(0, 200), icon, silent: false });
    const id = String(chat || "main");
    n.on("click", () => { win.webContents.send("open-chat", id); showWindow(); }); notes.set(id, [...(notes.get(id) || []), n].slice(-30));
    n.show();
  }
});

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(WEB_ROOT, rel));
    const inside = path.relative(WEB_ROOT, file);
    if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // Electron allows every permission by default; the app only needs these, and only for its own pages
  const ALLOWED = new Set(["media", "notifications", "display-capture", "clipboard-sanitized-write", "fullscreen"]);
  const ours = (u) => { try { return new URL(u).protocol === "app:"; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(perm === "fullscreen" || (ALLOWED.has(perm) && ours(details?.requestingUrl || wc.getURL()))));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => perm === "fullscreen" || (ALLOWED.has(perm) && ours(origin || wc?.getURL() || "")));
  // Screen sharing in calls: Electron has no built-in picker, so the page shows one
  let pickN = 0;
  session.defaultSession.setDisplayMediaRequestHandler(async (_req, cb) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 320, height: 180 } });
      const list = sources.filter((s) => s.name && !s.thumbnail.isEmpty()).map((s) => ({ id: s.id, name: s.id.startsWith("screen") ? (sources.filter((x) => x.id.startsWith("screen")).length > 1 ? s.name : "Whole screen") : s.name, thumb: s.thumbnail.toDataURL() }));
      if (!list.length || !win) return cb({});
      const req = ++pickN;
      const id = await new Promise((res) => {
        const on = (_e, r, v) => { if (r !== req) return; ipcMain.removeListener("picked-screen", on); res(v); };
        ipcMain.on("picked-screen", on);
        win.webContents.send("pick-screen", req, list);
      });
      const src = sources.find((s) => s.id === id);
      cb(src ? { video: src } : {});
    } catch (e) { console.warn(e); cb({}); }
  });
  createWindow();
  createTray();
  setupUpdates();
});
app.on("before-quit", () => { quitting = true; });
app.on("activate", showWindow);
