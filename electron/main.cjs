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

  let fellBackToLocal = false;
  win.webContents.on('did-fail-load', () => {
    if (!fellBackToLocal) {
      fellBackToLocal = true;
      win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    }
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
    if (!url.startsWith('file://') && !url.startsWith(LIVE_URL)) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        shell.openExternal(url);
      }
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
