// Generates Windows (.ico, .png) and Android Capacitor (icon-*, splash*) assets from assets/piima-logo.svg
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SVG_PATH = 'assets/piima-logo.svg';
const svgText = fs.readFileSync(SVG_PATH, 'utf8');
const match = svgText.match(/data:image\/png;base64,([A-Za-z0-9+/=\r\n]+)/i);
if (!match) {
  throw new Error(`Embedded base64 PNG not found in ${SVG_PATH}`);
}
const srcBuf = Buffer.from(match[1].replace(/\s+/g, ''), 'base64');

fs.mkdirSync('build', { recursive: true });
fs.mkdirSync('resources', { recursive: true });

async function centeredOnCanvas(canvasSize, logoSize, bg) {
  const logoBuf = await sharp(srcBuf)
    .resize(logoSize, logoSize, { fit: 'contain', background: bg })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: canvasSize,
      height: canvasSize,
      channels: 4,
      background: bg
    }
  })
    .composite([{ input: logoBuf, gravity: 'center' }])
    .png()
    .toBuffer();
}

function encodePngIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const entries = [];
  let offset = 6 + frames.length * 16;

  for (const { size, data } of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map(f => f.data)]);
}

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const DARK_SLATE = { r: 15, g: 23, b: 42, alpha: 1 };

// 1. Windows build/icon.png & build/icon.ico
const winPng = await centeredOnCanvas(512, 432, WHITE);
fs.writeFileSync(path.join('build', 'icon.png'), winPng);

const icoSizes = [256, 128, 64, 48, 32, 16];
const icoFrames = [];
for (const size of icoSizes) {
  const logoSize = Math.max(12, Math.round(size * 0.84));
  const data = await centeredOnCanvas(size, logoSize, WHITE);
  icoFrames.push({ size, data });
}
fs.writeFileSync(path.join('build', 'icon.ico'), encodePngIco(icoFrames));

// 2. Capacitor Android icon resources
fs.writeFileSync(
  path.join('resources', 'icon-only.png'),
  await centeredOnCanvas(1024, 760, WHITE)
);
fs.writeFileSync(
  path.join('resources', 'icon-foreground.png'),
  await centeredOnCanvas(1024, 620, TRANSPARENT)
);
fs.writeFileSync(
  path.join('resources', 'icon-background.png'),
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: WHITE }
  })
    .png()
    .toBuffer()
);

// 3. Capacitor Android splash screens (2732x2732)
const badgeSvg = Buffer.from(
  `<svg width="620" height="620" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="620" height="620" rx="128" ry="128" fill="#ffffff"/></svg>`
);
const splashLogo = await sharp(srcBuf)
  .resize(480, 480, { fit: 'contain', background: WHITE })
  .png()
  .toBuffer();

const splashBuf = await sharp({
  create: { width: 2732, height: 2732, channels: 4, background: DARK_SLATE }
})
  .composite([
    { input: badgeSvg, gravity: 'center' },
    { input: splashLogo, gravity: 'center' }
  ])
  .png()
  .toBuffer();

fs.writeFileSync(path.join('resources', 'splash.png'), splashBuf);
fs.writeFileSync(path.join('resources', 'splash-dark.png'), splashBuf);

console.log('Generated Windows (build/icon.*) and Android (resources/*) PIIMA app icons.');
