/**
 * ゲーム「B-Boy」の元のキャラクターのモデル（bboy-decode）を土台にして、このサイト用に編集して、public/models/chars/ に書き出す。
 *   1. 元データの不具合を直す（動かないルートの骨や、遠すぎる骨に結ばれた頂点が、アニメーションで「棒」のように伸びる）
 *   2. テクスチャを描き替える（服・靴の色を、輝度の陰影を残したまま、このサイトの配色に）
 *   3. Blender で形を編集する（体つき・小物の追加・サブディビジョンでなめらかに）→ scripts/blender/edit_char.py
 *   骨組みは、そのまま（Physix などのアニメーションが、そのまま使える）。
 *   使い方: node scripts/build-original-edit.mjs [キャラ名 ...]
 */
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const MODELS = '/Users/oshimotokentaro/WorkingCode/bboy-decode/readable/models/glb/';
const SUBD = Number(process.env.SUBD ?? 0);
/** WIRE=1 のときは、元のモデルの形のまま（Blender の編集・テクスチャ描き替えなし）。色と線は、実行時にワイヤーフレームふうに塗る */
const WIRE = process.env.WIRE !== '0';
const OUT = new URL('../public/models/chars/', import.meta.url).pathname;
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const EDIT = new URL('./blender/edit_char.py', import.meta.url).pathname;
const L = (n) => `${MODELS}BBoys__AutoExp__PS2__${n}__LOD0.glb`;

const handGroups = (side) => Array.from({ length: 11 }, (_, i) => `bone_${side}${String(6 + i).padStart(2, '0')}`).map((n) => n.replace('bone_1', 'bone_1').replace(/^bone_(\d)(\d+)$/, (m, a, b) => `bone_${a}${b}`));
const HANDS = [
  { groups: ['bone_106', 'bone_107', 'bone_108', 'bone_109', 'bone_110', 'bone_111', 'bone_112', 'bone_113', 'bone_114', 'bone_115', 'bone_116'], pivot: 'bone_106', k: 1.12 },
  { groups: ['bone_206', 'bone_207', 'bone_208', 'bone_209', 'bone_210', 'bone_211', 'bone_212', 'bone_213', 'bone_214', 'bone_215', 'bone_216'], pivot: 'bone_206', k: 1.12 },
];
void handGroups;

/** キャラの設計：元のモデル、服の色（colorize）、Blender での編集。ワイヤーフレームでは、体がいちばん欠けていない Ivan のモデルを、全員の土台にする（色と大きさで、見分ける） */
const CHARACTERS = {
  hero: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#17171b', trou: '#46505a', shoe: '#1c1c20' },
    edit: {
      remove_materials: ['acc'],
      scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.05 }, ...HANDS],
      items: [{ type: 'hair', color: '#15161b' }, { type: 'belt', color: '#161618' }],
    },
  },
  kai: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#c8352f', trou: '#2a2630', shoe: '#e9e4d8' },
    edit: { remove_materials: ['acc'], scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.06 }, ...HANDS], items: [{ type: 'shades' }] },
  },
  rex: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#e9edf2', trou: '#2c3f8f', shoe: '#c9473a' },
    edit: { remove_materials: ['acc'], scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.05 }, ...HANDS], items: [{ type: 'cap', color: '#2c3f8f' }] },
  },
  mona: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#6a4bd1', trou: '#2b2250', shoe: '#f2b134' },
    edit: { remove_materials: ['acc'], scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.07 }, ...HANDS], items: [{ type: 'beanie', color: '#f2b134', cuff: '#c98a1a' }] },
  },
  dex: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#f2b134', trou: '#1d1b22', shoe: '#ff2e63' },
    edit: { remove_materials: ['acc'], scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.05 }, ...HANDS], items: [{ type: 'shades' }, { type: 'cap', color: '#ff2e63' }] },
  },
  dj: {
    src: L('F_to_K__Ivan'),
    colors: { top: '#5a3fa0', trou: '#352a66', shoe: '#e9e4d8' },
    edit: { remove_materials: ['acc'], scale: [{ groups: ['bone_11'], pivot: 'bone_11', k: 1.06 }, ...HANDS], items: [{ type: 'beanie', color: '#241a4a', cuff: '#3a2a70' }, { type: 'shades' }] },
  },
};

const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);

/** 元データの骨の重みの不具合を直す（ルートの骨・遠すぎる骨 → いちばん近い、正しい頂点の重みを借りる）*/
function fixWeights(doc) {
  const sk = doc.getRoot().listSkins()[0];
  const names = sk.listJoints().map((j) => j.getName());
  const bad = new Set(names.map((n, i) => (n === 'bone_801' || n === 'bone_802' ? i : -1)).filter((i) => i >= 0));
  const jointPos = sk.listJoints().map((jn) => jn.getWorldTranslation());
  const FAR = 0.6;
  let fixed = 0;
  for (const p of doc.getRoot().listMeshes()[0].listPrimitives()) {
    const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), P = p.getAttribute('POSITION');
    const j = J.getArray(), w = W.getArray(), pos = P.getArray();
    const n = P.getCount();
    const farBone = (v) => [0, 1, 2, 3].some((k) => {
      if (w[v * 4 + k] < 0.3 || bad.has(j[v * 4 + k])) return false;
      const b = jointPos[j[v * 4 + k]];
      return Math.hypot(pos[v * 3] - b[0], pos[v * 3 + 1] - b[1], pos[v * 3 + 2] - b[2]) > FAR;
    });
    const hasRoot = (v) => [0, 1, 2, 3].some((k) => w[v * 4 + k] > 0 && bad.has(j[v * 4 + k]));
    const good = [];
    for (let v = 0; v < n; v++) if (!hasRoot(v) && !farBone(v)) good.push(v);
    for (let v = 0; v < n; v++) {
      const far = farBone(v);
      if (!hasRoot(v) && !far) continue;
      fixed++;
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        if (bad.has(j[v * 4 + k])) w[v * 4 + k] = 0;
        sum += w[v * 4 + k];
      }
      if (sum > 0.05 && !far) for (let k = 0; k < 4; k++) w[v * 4 + k] /= sum;
      else {
        let best = -1, bd = Infinity;
        for (const g of good) {
          const d = (pos[g * 3] - pos[v * 3]) ** 2 + (pos[g * 3 + 1] - pos[v * 3 + 1]) ** 2 + (pos[g * 3 + 2] - pos[v * 3 + 2]) ** 2;
          if (d < bd) { bd = d; best = g; }
        }
        for (let k = 0; k < 4; k++) { j[v * 4 + k] = j[best * 4 + k]; w[v * 4 + k] = w[best * 4 + k]; }
      }
    }
    J.setArray(j);
    W.setArray(w);
  }
  return fixed;
}

const hex = (h) => [(parseInt(h.slice(1), 16) >> 16) & 255, (parseInt(h.slice(1), 16) >> 8) & 255, parseInt(h.slice(1), 16) & 255];
/** 明るさ（陰影・ロゴ・しわ）はそのままに、色だけ、指定の色にする：暗い部分 = 色を暗く、中間 = 指定色、明るい部分 = 白に寄せる */
async function colorize(buf, color) {
  const [r, g, b] = hex(color);
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let lo = 255, hi = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lo = Math.min(lo, l); hi = Math.max(hi, l);
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < data.length; i += 4) {
    const t = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] - lo) / span; // 0〜1
    const k = t < 0.5 ? 0.3 + (t / 0.5) * 0.7 : 1 + ((t - 0.5) / 0.5) * 0.35; // 暗 → 中間（指定色）→ 明
    const light = t > 0.5 ? (t - 0.5) / 0.5 : 0;
    data[i] = Math.min(255, r * k + (255 - r) * light * 0.35);
    data[i + 1] = Math.min(255, g * k + (255 - g) * light * 0.35);
    data[i + 2] = Math.min(255, b * k + (255 - b) * light * 0.35);
  }
  return sharp(data, { raw: info }).png({ palette: true, colours: 64 }).toBuffer();
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'chars-'));
const only = process.argv.slice(2);
for (const [id, def] of Object.entries(CHARACTERS)) {
  if (only.length && !only.includes(id)) continue;
  const doc = await io.read(def.src);
  const fixed = fixWeights(doc);
  if (WIRE) {
    // 形は、元のモデルのまま。テクスチャは使わない（色は、実行時にワイヤーフレームふうに塗る）
    for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(null);
    doc.getRoot().listTextures().forEach((t) => t.dispose());
    const pre = join(work, `${id}_pre.glb`);
    await io.write(pre, doc);
    const cfg = join(work, `${id}.json`);
    // 元の形のまま。足りない頭（うしろ・上）だけ、Blender で彫って足す
    writeFileSync(cfg, JSON.stringify({ items: [{ type: 'skull' }], subdivide: 0 }));
    execFileSync(BLENDER, ['-b', '-P', EDIT, '--', pre, `${OUT}${id}.glb`, cfg], { stdio: ['ignore', 'pipe', 'inherit'] });
    console.log(id, '直した頂点', fixed, '| 元の形 + Blender で頭蓋を足した');
    continue;
  }
  const log = [];
  for (const m of doc.getRoot().listMaterials()) {
    const key = Object.keys(def.colors).find((k) => new RegExp(k, 'i').test(m.getName()));
    log.push(m.getName() + (key ? `→${key}` : ''));
    const tex = m.getBaseColorTexture();
    if (key && tex) tex.setImage(new Uint8Array(await colorize(Buffer.from(tex.getImage()), def.colors[key]))).setMimeType('image/png');
  }
  const pre = join(work, `${id}_pre.glb`);
  await io.write(pre, doc);
  const cfg = join(work, `${id}.json`);
  writeFileSync(cfg, JSON.stringify({ ...def.edit, subdivide: SUBD }));
  const out = `${OUT}${id}.glb`;
  execFileSync(BLENDER, ['-b', '-P', EDIT, '--', pre, out, cfg], { stdio: ['ignore', 'pipe', 'inherit'] });
  console.log(id, '直した頂点', fixed, '|', log.join(' '));
}
