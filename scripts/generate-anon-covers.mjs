/**
 * 守秘のため、クライアント案件の実際のスクリーンショットは載せない。代わりに、案件の種類を表す抽象的な絵を作る。
 * 使い方: node scripts/generate-anon-covers.mjs  →  public/projects/anon-*.webp（1600×1000）
 */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const OUT = new URL('../public/projects/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const INK = '#1b1a19';
const INK2 = '#262523';
const PAPER = '#f1ece3';

const covers = {
  'anon-real-estate': { color: '#8cbf9b', label: 'REAL ESTATE', art: () => {
    // 高さの違うビルが並ぶ
    const bars = [[120, 520], [300, 760], [480, 440], [660, 880], [840, 620]];
    return bars.map(([x, h]) => `<rect x="${x}" y="${1000 - h}" width="140" height="${h}" fill="${INK2}" stroke="#8cbf9b" stroke-width="3"/>`
      + Array.from({ length: Math.floor(h / 90) }, (_, i) => `<rect x="${x + 28}" y="${1000 - h + 30 + i * 90}" width="30" height="36" fill="#8cbf9b" opacity="0.55"/><rect x="${x + 82}" y="${1000 - h + 30 + i * 90}" width="30" height="36" fill="#8cbf9b" opacity="0.3"/>`).join('')).join('');
  } },
  'anon-resort-hotel': { color: '#8cbf9b', label: 'RESORT HOTEL', art: () => {
    // 太陽と波
    return `<circle cx="600" cy="470" r="210" fill="#8cbf9b"/>`
      + Array.from({ length: 7 }, (_, i) => `<path d="M0 ${660 + i * 52} Q 150 ${620 + i * 52} 300 ${660 + i * 52} T 600 ${660 + i * 52} T 900 ${660 + i * 52} T 1200 ${660 + i * 52}" fill="none" stroke="${PAPER}" stroke-width="4" opacity="${1 - i * 0.12}"/>`).join('');
  } },
  'anon-housing-gallery': { color: '#8cbf9b', label: 'HOUSING GALLERY', art: () => {
    // 額縁と間取り図
    return `<rect x="200" y="220" width="800" height="600" fill="${INK2}" stroke="#8cbf9b" stroke-width="8"/>`
      + `<path d="M280 300 H 640 V 520 H 920 V 740 H 280 Z M 640 520 V 740 M 460 300 V 520 H 280" fill="none" stroke="${PAPER}" stroke-width="5"/>`
      + `<rect x="700" y="340" width="150" height="110" fill="#8cbf9b" opacity="0.7"/>`;
  } },
  'anon-ecommerce': { color: '#8cbf9b', label: 'E-COMMERCE', art: () => {
    // カートと商品の箱
    return `<path d="M200 300 H 330 L 420 700 H 900 L 980 420 H 360" fill="none" stroke="#8cbf9b" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<circle cx="470" cy="800" r="46" fill="${INK2}" stroke="#8cbf9b" stroke-width="10"/><circle cx="850" cy="800" r="46" fill="${INK2}" stroke="#8cbf9b" stroke-width="10"/>`
      + `<rect x="470" y="470" width="130" height="130" fill="${INK2}" stroke="${PAPER}" stroke-width="5"/><rect x="630" y="500" width="130" height="100" fill="${INK2}" stroke="${PAPER}" stroke-width="5"/><rect x="790" y="450" width="100" height="150" fill="${INK2}" stroke="${PAPER}" stroke-width="5"/>`;
  } },
  'anon-luxury-rental': { color: '#f1ece3', label: 'LUXURY RENTAL', art: () => {
    // 屋根の形を重ねる
    return Array.from({ length: 5 }, (_, i) => `<path d="M ${100 + i * 40} ${900 - i * 60} L 600 ${280 + i * 70} L ${1100 - i * 40} ${900 - i * 60} Z" fill="${i % 2 ? INK2 : INK}" stroke="${PAPER}" stroke-width="4" opacity="${1 - i * 0.12}"/>`).join('');
  } },
};

for (const [name, { color, label, art }] of Object.entries(covers)) {
  // プロジェクトの一覧の枠（16:10）に合わせる。絵は 1600×1000 の座標で描いてあるので、縮めて中央に置く
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
    <rect width="1600" height="1000" fill="${INK}"/>
    <rect x="32" y="32" width="1536" height="936" fill="none" stroke="${PAPER}" stroke-opacity="0.14" stroke-width="2"/>
    <g transform="translate(308 8) scale(0.82)">${art()}</g>
    <text x="72" y="936" font-family="Helvetica, Arial, sans-serif" font-size="28" letter-spacing="6" fill="${color}">${label}</text>
  </svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 86 }).toFile(`${OUT}${name}.webp`);
  console.log('wrote', `public/projects/${name}.webp`);
}
