// Builds a clean static publish directory (`dist/`) containing ONLY public frontend assets
// Prevents Python backend, SQL migrations, and internal reports from being served publicly.
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const ver = pkg?.version || '2.1.2';
const OUT = 'dist';
const ASSETS = ['index.html', 'offline.html', 'app.js', 'style.css', 'robots.txt', 'sitemap.xml', 'assets', 'css', 'js'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const item of ASSETS) {
  if (!fs.existsSync(item)) continue;
  fs.cpSync(item, path.join(OUT, item), { recursive: true });
}

const distIndexPath = path.join(OUT, 'index.html');
if (fs.existsSync(distIndexPath) && ver) {
  let html = fs.readFileSync(distIndexPath, 'utf8');
  const metaTag = `<meta name="app-version" content="${ver}">`;
  html = /<meta name="app-version" content="[^"]*">/.test(html)
    ? html.replace(/<meta name="app-version" content="[^"]*">/, metaTag)
    : html.replace(/<meta name="theme-color"[^>]*>/, m => `${m}\n  ${metaTag}`);
  fs.writeFileSync(distIndexPath, html);
}

const tag = `v${ver}`;
const releaseBase = `https://github.com/omadify/Maktab/releases/download/${tag}`;
fs.writeFileSync(
  path.join(OUT, 'version.json'),
  JSON.stringify(
    {
      version: ver,
      tag,
      exeUrl: `${releaseBase}/Norin.IM.Setup.${ver}.exe`,
      apkUrl: `${releaseBase}/Norin-IM-${tag}.apk`,
      releaseUrl: `https://github.com/omadify/Maktab/releases/tag/${tag}`
    },
    null,
    2
  ) + '\n'
);

if (fs.existsSync('capacitor.config.json')) {
  const cap = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
  const desiredUa = `NorinIM-APK/${ver}`;
  if (cap?.android?.appendUserAgent !== desiredUa) {
    cap.android = { ...(cap.android || {}), appendUserAgent: desiredUa };
    fs.writeFileSync('capacitor.config.json', JSON.stringify(cap, null, 2) + '\n');
  }
}

console.log(`Clean frontend bundle copied to dist/ (${tag})`);
