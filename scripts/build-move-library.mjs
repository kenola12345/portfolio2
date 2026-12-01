/**
 * bboy-decode の「ゲーム本物の技のつながり（move graph）」から、このプロジェクトで使うための、小さな技ライブラリを作る。
 *   入力: bboy-decode/readable/moves/animgraph.json（ゲームの FREESTYLE_ANIMGRAPH と MOVEDATA を読み出したもの）
 *   出力: docs/move-library.json（キャラごとの技・つながり・ルーティン）と docs/MOVES.md（読むための一覧）
 *   使い方: node scripts/build-move-library.mjs [animgraph.json]
 * 注意：技が「どのクリップを再生するか」は、ディスクに書かれていない。ポーズの近さで推測した値（fit が小さいほど確か）なので、
 *       見た目で選んだクリップ（physix.glb の windmill = clip_035 など）のほうを、信じること。つながりの形（どの技の次に何ができるか）は、ゲーム本物。
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SRC = process.argv[2] ?? '/Users/oshimotokentaro/WorkingCode/bboy-decode/readable/moves/animgraph.json';
const raw = JSON.parse(readFileSync(SRC, 'utf8'));
const table = raw.moves_table;
const chars = Object.keys(raw).filter((k) => k !== 'moves_table');

/** グラフの状態には分類がないので、名前から、おおまかに分ける（technical なので、ずれることがある） */
const guess = (s) => {
  const n = `${s.id ?? ''} ${s.name}`.toLowerCase();
  if (/diss\d|killing it|in your face|blow you away|slice and dice|idle/.test(n)) return 'idle/posture';
  if (/toprock|top rock|march step|crazy rock|step right|step left|bounce|shuffle|indian|salsa|butterfly|cross step/.test(n)) return 'toprock';
  if (/freeze|baby|hollow|handstand|planche|headstand|handhop|hhandstand|airbaby|chair|invert|finishing|entrance/.test(n)) return 'freeze';
  if (/windmill|flare|headspin|1990|2000|elbowspin|elbowtrack|turtle|shoulderspin|swipe|munch|torpedo|zulu|crash|spin/.test(n)) return 'power';
  if (/cc|six ?step|6step|3step|three step|criss|floor rock|bicycle|pump|pretzel|roll|kick|knee|web|sweep|walk/.test(n)) return 'footwork';
  return null;
};
const lib = { note: 'クリップ番号は推測（fit が小さいほど確か。更新後は、ほとんど 0.06 以下）。つながり（links）と名前（name）は、ゲームのデータ。links の exit・exitGap も推定', characters: {} };
for (const ch of chars) {
  const v = raw[ch];
  const byRow = new Map(v.states.map((s) => [s.row, s]));
  const moves = v.states
    .filter((s) => s.id || s.name_source === 'game')
    .map((s) => ({
      row: s.row,
      id: s.id,
      name: s.name,
      category: table[s.hash]?.category ?? (s.category && s.category !== 'other' ? s.category : null) ?? guess(s),
      nameSource: s.name_source, // game = ゲームの技の名前 / inferred = 近い技の名前から推測 / id = IDを読みやすくしたもの
      clip: s.clip,
      fit: s.clip_fit,
    }));
  // つながり：1 つの行き先につき 1 本（auto = 65535 を優先）。via = その間に流れる、つなぎのクリップ
  const links = {};
  for (const e of v.edges) {
    if (!byRow.get(e.from)?.id && byRow.get(e.from)?.name_source !== 'game') continue;
    const a = (links[e.from] ??= {});
    // exit = その技の中で、次へ移るのにちょうどよい時間（秒。ポーズの近さからの推定）、blend = つなぐ長さ（秒）
    if (!a[e.to] || e.event === 65535) a[e.to] = { to: e.to, via: e.via, auto: e.event === 65535, blend: e.blend, exit: e.exit, exitGap: e.exit_gap };
  }
  for (const k of Object.keys(links)) links[k] = Object.values(links[k]);
  lib.characters[ch] = { moves, links, routines: v.routines };
}
mkdirSync(new URL('../docs/', import.meta.url).pathname, { recursive: true });
writeFileSync(new URL('../docs/move-library.json', import.meta.url).pathname, JSON.stringify(lib));

// ---- 読むための一覧 ----
const out = [];
out.push('# 技ライブラリ（bboy-decode の move graph から）\n');
out.push('`node scripts/build-move-library.mjs` で作る。元データ: `bboy-decode/readable/moves/animgraph.json`。機械が読む版は `docs/move-library.json`。\n');
out.push('## 読み方\n');
out.push('- **move（技の状態）** … ゲームの技 1 つ。`name` は画面に出る名前。`nameSource`: `game` = ゲームの技リストの名前そのもの、`id` = ID を読みやすくしたもの、`inferred` = いちばん近い技の名前から推測（外れることがある）。');
out.push('- **links（つながり）** … ある技の次に出せる技。ゲーム本物のデータ。`via` = 間に流れる「つなぎのクリップ」の番号（`auto` は、ボタンなしで自動でつながる）。');
out.push('- **clip** … その技が流す動きのクリップ番号（ビューアーの `clip_NNN_…` の番号）。**ディスクには書かれておらず、ポーズの近さからの推測**（`fit` が小さいほど確か。0.1 以下はほぼ確実、0.3 以上は当てにならない）。');
out.push('- **exit / blend** … つながりごとの、「その技の何秒目で次へ移ると、ポーズが合うか」と、つなぐ長さ。これも推定。');
out.push('- **routines** … ゲームの AI ダンサーが踊る、技の順番（ループ回数つき）。そのまま「見せ場の振り付け」に使える。\n');
out.push('## このプロジェクトで使っている技と、ゲームの名前\n');
const phys = lib.characters.Physix.moves;
const find = (re) => phys.filter((m) => re.test(m.id ?? m.name));
out.push('| サイトの技 | 見た目で選んだクリップ（physix.glb） | ゲームのグラフでの技（推測クリップ / fit） |');
out.push('|---|---|---|');
const row = (site, mine, re) => out.push(`| ${site} | ${mine} | ${find(re).map((m) => `${m.name} #${m.row} (clip ${m.clip} / ${m.fit})`).join('、') || '-'} |`);
row('windmill', 'clip_035_floor_1.0s', /^Phys_windmill$/i);
row('flare', 'clip_038_floor_1.0s', /^Phys_FLARE$/i);
row('headspin', '-', /^Phys_headspin$/i);
row('elbowspin', '-', /^Phys_elbowspin$/i);
row('airflare', '-', /airflare/i);
row('freeze（hollowback など）', '-', /hollowback|forearm_freeze|baby$/i);
out.push('\n> グラフの推測クリップと、見た目で選んだクリップは、別の動き（windmill: 193 と 35、flare: 205 と 38 は、ポーズが似ていない）。どちらがほしい動きか、ビューアーで見て決めること。flare の推測は fit 0.51 で、当てにならない。');

const order = ['toprock', 'footwork', 'power', 'freeze', 'crash', 'movement', 'idle/posture', 'other', null];
for (const ch of chars) {
  const c = lib.characters[ch];
  out.push(`## ${ch}\n`);
  out.push(`技 ${c.moves.length} 個、つながり ${Object.values(c.links).reduce((n, a) => n + a.length, 0)} 本、ルーティン ${c.routines.length} 個。\n`);
  const cat = {};
  for (const m of c.moves) (cat[m.category ?? '分類なし'] ??= []).push(m);
  for (const k of [...order.filter(Boolean), '分類なし']) {
    if (!cat[k]) continue;
    out.push(`- **${k}**（${cat[k].length}）: ` + cat[k].map((m) => `${m.name}${m.nameSource === 'inferred' ? '?' : ''}`).join('、'));
  }
  for (const r of c.routines) out.push(`- ルーティン「${r.name}」: ` + r.moves.map((m) => `${m.id}${m.loop > 1 ? '×' + m.loop : ''}`).join(' → '));
  out.push('');
}
out.push('`?` が付いた名前は、推測（近い技の名前）。\n');
writeFileSync(new URL('../docs/MOVES.md', import.meta.url).pathname, out.join('\n'));
console.log('wrote docs/move-library.json, docs/MOVES.md');
