// Builds a clean static publish directory (`dist/`) containing ONLY public frontend assets
// Prevents Python backend, SQL migrations, and internal reports from being served publicly.
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const OUT = 'dist';
const ASSETS = ['index.html', 'app.js', 'style.css', 'robots.txt', 'sitemap.xml', 'assets', 'css', 'js'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const item of ASSETS) {
  if (!fs.existsSync(item)) continue;
  fs.cpSync(item, path.join(OUT, item), { recursive: true });
}

const distIndexPath = path.join(OUT, 'index.html');
if (fs.existsSync(distIndexPath) && pkg?.version) {
  let html = fs.readFileSync(distIndexPath, 'utf8');
  const metaTag = `<meta name="app-version" content="${pkg.version}">`;
  html = /<meta name="app-version" content="[^"]*">/.test(html)
    ? html.replace(/<meta name="app-version" content="[^"]*">/, metaTag)
    : html.replace(/<meta name="theme-color"[^>]*>/, m => `${m}\n  ${metaTag}`);
  fs.writeFileSync(distIndexPath, html);
}

console.log(`Clean frontend bundle copied to dist/ (v${pkg?.version || '0.0.0'})`);
