const { app, BrowserWindow, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');

const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');
const APP_ICON = fs.existsSync(ICON_PATH) ? ICON_PATH : undefined;

const LIVE_URL = 'https://maktab-reyting.onrender.com/';
const VERSION_JSON_URL = 'https://maktab-reyting.onrender.com/version.json';
const RELEASES_API = 'https://api.github.com/repos/omadify/Maktab/releases/latest';

function isNewerVersion(latestTag, currentVer) {
  const a = String(latestTag || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const b = String(currentVer || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

async function fetchLatestExeRelease() {
  try {
    const res = await fetch(VERSION_JSON_URL, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Norin-IM-Desktop' }
    });
    if (res.ok) {
      const data = await res.json();
      const tag = data?.tag || (data?.version ? `v${data.version}` : '');
      const downloadUrl = data?.exeUrl || data?.releaseUrl;
      if (tag && downloadUrl) return { tag, downloadUrl };
    }
  } catch {}

  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Norin-IM-Desktop' }
    });
    if (!res.ok) return null;
    const rel = await res.json();
    const tag = rel?.tag_name || '';
    const exeAsset = (rel.assets || []).find(a => /\.exe$/i.test(a.name));
    const downloadUrl = exeAsset?.browser_download_url || rel.html_url;
    return tag && downloadUrl ? { tag, downloadUrl } : null;
  } catch {
    return null;
  }
}

async function checkForDesktopUpdate(win) {
  try {
    const latest = await fetchLatestExeRelease();
    if (!latest || !isNewerVersion(latest.tag, app.getVersion())) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Yangi versiya mavjud',
      message: `Norin IM ilovasining yangi versiyasi (${latest.tag}) chiqdi!`,
      detail: 'Yangilash tugmasini bossangiz, yangi o‘rnatish fayli (.exe) yuklab olinadi.',
      buttons: ['Yuklab olish', 'Keyinroq'],
      defaultId: 0,
      cancelId: 1
    });
    if (response === 0) shell.openExternal(latest.downloadUrl);
  } catch {}
}

const LIVE_ORIGIN = new URL(LIVE_URL).origin;
const SPLASH_HTML = `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Norin IM</title><style>body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;user-select:none}h2{margin:0;font-size:20px;font-weight:700;letter-spacing:-0.02em}p{margin:0;font-size:12.5px;color:#94a3b8}.sp{width:24px;height:24px;border:3px solid rgba(59,130,246,.25);border-top-color:#3b82f6;border-radius:50%;animation:s .8s linear infinite;margin-top:6px}@keyframes s{to{transform:rotate(360deg)}}</style></head><body><h2>Norin IM</h2><p>Platforma yuklanmoqda…</p><div class="sp"></div></body></html>`;
const OFFLINE_HTML = `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Norin IM — Oflayn</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;padding:24px}.card{max-width:420px;background:#1e293b;border:1px solid #334155;border-radius:18px;padding:28px;text-align:center}h2{margin:0 0 10px;font-size:20px}p{margin:0 0 20px;color:#94a3b8;font-size:14px;line-height:1.5}button{background:#2563eb;color:#fff;border:0;border-radius:10px;padding:11px 22px;font-size:14px;font-weight:600;cursor:pointer}button:hover{background:#1d4ed8}</style></head><body><div class="card"><h2>Internet aloqasi yo‘q</h2><p>Norin IM platformasiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.</p><button onclick="location.href='${LIVE_URL}'">Qayta urinish</button></div></body></html>`;

function createWindow() {
  const splashWin = new BrowserWindow({
    width: 360,
    height: 240,
    frame: false,
    resizable: false,
    transparent: false,
    alwaysOnTop: true,
    backgroundColor: '#0f172a',
    ...(APP_ICON ? { icon: APP_ICON } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  splashWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(SPLASH_HTML));

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 390,
    minHeight: 640,
    show: false,
    backgroundColor: '#0f172a',
    ...(APP_ICON ? { icon: APP_ICON } : {}),
    title: 'Norin IM — Pedagog Reyting',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const revealMain = () => {
    if (!win.isDestroyed() && !win.isVisible()) win.show();
    if (splashWin && !splashWin.isDestroyed()) splashWin.close();
  };

  setTimeout(revealMain, 8000);

  win.on('closed', () => {
    if (splashWin && !splashWin.isDestroyed()) splashWin.close();
  });

  win.webContents.on('did-fail-load', (_event, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OFFLINE_HTML));
    revealMain();
  });

  win.loadURL(LIVE_URL);

  win.webContents.once('did-finish-load', () => {
    revealMain();
    setTimeout(() => checkForDesktopUpdate(win), 4000);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('data:text/html')) return;
    try {
      if (new URL(url).origin === LIVE_ORIGIN) return;
    } catch {}
    event.preventDefault();
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
