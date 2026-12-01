/**
 * OGP 画像（1200×630）を作る。サイトと同じ配色（暗いチャコール・暖かい白・ひとつだけの緑）で、名前・肩書き・本人の写真。
 * 使い方: node scripts/generate-og.mjs  →  public/og.png
 */
import sharp from 'sharp';

const W = 1200;
const H = 630;
const BG = '#131212';
const PAPER = '#f1ece3';
const ACCENT = '#8cbf9b';
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

const photo = await sharp(new URL('../public/images/about-me.webp', import.meta.url).pathname)
  .resize({ width: 640, height: H, fit: 'cover', position: 'attention' })
  .modulate({ saturation: 0.85, brightness: 0.95 })
  .toBuffer();

// 写真の左はしを、背景へなじませる
const fade = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${H}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${BG}" stop-opacity="1"/><stop offset="0.45" stop-color="${BG}" stop-opacity="0"/></linearGradient></defs><rect width="640" height="${H}" fill="url(#g)"/></svg>`,
);

const text = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="72" y="76" width="14" height="14" fill="${ACCENT}"/>
    <text x="102" y="90" font-family="${FONT}" font-size="24" letter-spacing="6" fill="${PAPER}" opacity="0.6">PORTFOLIO</text>
    <text x="68" y="318" font-family="${FONT}" font-weight="700" font-size="132" letter-spacing="-5" fill="${PAPER}">Kentaro</text>
    <text x="68" y="440" font-family="${FONT}" font-weight="700" font-size="132" letter-spacing="-5" fill="${ACCENT}">Oshimoto</text>
    <text x="72" y="520" font-family="${FONT}" font-weight="500" font-size="38" fill="${PAPER}">Professional Web Developer</text>
    <text x="72" y="566" font-family="${FONT}" font-size="26" fill="${PAPER}" opacity="0.55">Tokyo, Japan  ·  React · Next.js · Three.js</text>
  </svg>`,
);

await sharp({ create: { width: W, height: H, channels: 3, background: BG } })
  .composite([
    { input: photo, left: W - 640, top: 0 },
    { input: fade, left: W - 640, top: 0 },
    { input: text, left: 0, top: 0 },
  ])
  .png({ compressionLevel: 9 })
  .toFile(new URL('../public/og.png', import.meta.url).pathname);
console.log('wrote public/og.png');
