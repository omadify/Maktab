const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');

const LIVE_URL = 'https://maktab-reyting.onrender.com/';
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

async function checkForDesktopUpdate(win) {
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Norin-IM-Desktop' }
    });
    if (!res.ok) return;
    const rel = await res.json();
    const tag = rel?.tag_name || '';
    if (!isNewerVersion(tag, app.getVersion())) return;
    const exeAsset = (rel.assets || []).find(a => /\.exe$/i.test(a.name));
    const downloadUrl = exeAsset?.browser_download_url || rel.html_url;
    if (!downloadUrl) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Yangi versiya mavjud',
      message: `Norin IM ilovasining yangi versiyasi (${tag}) chiqdi!`,
      detail: 'Yangilash tugmasini bossangiz, yangi o‘rnatish fayli (.exe) yuklab olinadi.',
      buttons: ['Yuklab olish', 'Keyinroq'],
      defaultId: 0,
      cancelId: 1
    });
    if (response === 0) shell.openExternal(downloadUrl);
  } catch {}
}

const LIVE_ORIGIN = new URL(LIVE_URL).origin;
const OFFLINE_HTML = `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Norin IM — Oflayn</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;padding:24px}.card{max-width:420px;background:#1e293b;border:1px solid #334155;border-radius:18px;padding:28px;text-align:center}h2{margin:0 0 10px;font-size:20px}p{margin:0 0 20px;color:#94a3b8;font-size:14px;line-height:1.5}button{background:#2563eb;color:#fff;border:0;border-radius:10px;padding:11px 22px;font-size:14px;font-weight:600;cursor:pointer}button:hover{background:#1d4ed8}</style></head><body><div class="card"><h2>Internet aloqasi yo‘q</h2><p>Norin IM platformasiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.</p><button onclick="location.href='${LIVE_URL}'">Qayta urinish</button></div></body></html>`;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 390,
    minHeight: 640,
    title: 'Norin IM — Pedagog Reyting',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.on('did-fail-load', (_event, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OFFLINE_HTML));
  });

  win.loadURL(LIVE_URL);

  win.webContents.once('did-finish-load', () => {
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
