/**
 * bboy-decode の Physix（Physix.glb：全 337 クリップ入り・約 12MB）から、このサイトで使う技のクリップだけを取り出して、
 * public/models/physix.glb にする（骨組みと動きのデータだけ。見た目のモデルは、build-characters.mjs で作ったオリジナル）。クリップは名前をつけ直し、骨盤の水平方向のずれ（前へ進む動き）を消して、その場で踊れるようにする。
 *   使い方: node scripts/build-physix.mjs [元の Physix.glb]
 * どのクリップがどの技かは、ディスクに名前がないので、ポーズ（逆立ち・低い腰・回転）から見分けた。直したいときは CLIPS を書き換える。
 */
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';

const SRC = process.argv[2] ?? '/Users/oshimotokentaro/WorkingCode/bboy-decode/readable/models/glb_anim/Physix.glb';
const OUT = new URL('../public/models/physix.glb', import.meta.url).pathname;

/** 元のクリップ番号 → このサイトでの名前 */
const CLIPS = {
  0: 'idle', // 立って待つ
  13: 'toprock', // 立ったまま踊るトップロック（トップページの待機）
  111: 'jump', // 空中のジャンプ（短い、跳ね上がるステップ。ゲームでは、上下の速さで時間を合わせる）
  9: 'run', // 歩く・走る（つなぎ目がなめらか。進む動きは、ゲーム側で付ける）
  16: 'elbowspin', // エルボースピン（ホームのヒーローで見せる）
  41: 'headspin', // 頭で回る
  95: 'freeze', // 手と頭で支える、そり返ったフリーズ（フッターの最後）
  83: 'airflare', // 手で跳ねながら回る
  37: 'airwindmill', // 逆立ちのまま回る
};

const io = new NodeIO();
const doc = await io.read(SRC);
const root = doc.getRoot();
const all = root.listAnimations();
// ホームのヒーローの技：clip picker の clip_237_stand_0.5s から始まる、つながった動き（moves/TRANSITIONS.md で、ポーズの差がほぼ 0 の連なり）
//   51（立つ）→ 237。そのあと 238 は、床にたおれこむ（クラッシュ）ので、使わない。237 の終わりから、立つ姿勢へは、ゆっくりクロスフェードで戻る。ビューアーの名前（clip_NNN_…）で探す（配列の番号は、名前の番号とずれている）
// ウィンドミル：本人が clip picker で選んだ clip_035_floor_1.0s（アリーナの 1 つ目の攻撃・ホームの「あらわれ」の技）
{
  const w = all.findIndex((a) => a.getName().startsWith('clip_035_'));
  if (w < 0) throw new Error('clip 35 が見つからない');
  CLIPS[w] = 'windmill';
}
// フレア：本人が clip picker で選んだ clip_038_floor_1.0s（前のものより見栄えがよい）
{
  const f = all.findIndex((a) => a.getName().startsWith('clip_038_'));
  if (f < 0) throw new Error('clip 38 が見つからない');
  CLIPS[f] = 'flare';
}
// 勝ったときのフリーズ：本人が clip picker で選んだ clip_057_stand_1.0s（handstand var 1。逆立ちのフリーズ）
{
  const i = all.findIndex((x) => x.getName().startsWith('clip_057_'));
  if (i < 0) throw new Error('clip 57 が見つからない');
  CLIPS[i] = 'win';
}
for (const n of []) {
  const i = all.findIndex((a) => a.getName().startsWith(`clip_${String(n).padStart(3, '0')}_`));
  if (i < 0) throw new Error(`clip ${n} が見つからない`);
  CLIPS[i] = `h${n}`;
}

// ---- 入り・抜けのクリップを探す ----
// 技のクリップと「立った姿勢（待機）」の、最初・最後のポーズをくらべて、いちばん近いつなぎを選ぶ。
//   入り = 立った姿勢から始まって、技のポーズで終わる／抜け = 技のポーズから始まって、立った姿勢で終わる
// （ゲーム自身が持っているつなぎのクリップ。なめらかに混ぜるだけだと、逆立ちの途中で体がねじれて、変に見える）
function dur(a) {
  return Math.max(...a.listChannels().map((c) => { const t = c.getSampler().getInput().getArray(); return t[t.length - 1]; }));
}
function poseAt(a, t) {
  const P = {};
  for (const ch of a.listChannels()) {
    if (ch.getTargetPath() !== 'rotation') continue;
    const sm = ch.getSampler(), ti = sm.getInput().getArray(), v = sm.getOutput().getArray();
    let k = 0;
    while (k < ti.length - 2 && ti[k + 1] <= t) k++;
    const k2 = Math.min(k + 1, ti.length - 1);
    const u = ti[k2] === ti[k] ? 0 : Math.min(1, Math.max(0, (t - ti[k]) / (ti[k2] - ti[k])));
    const q = [0, 1, 2, 3].map((i) => v[k * 4 + i] * (1 - u) + v[k2 * 4 + i] * u);
    const l = Math.hypot(...q);
    P[ch.getTargetNode().getName()] = q.map((x) => x / l);
  }
  return P;
}
function dist(A, B) {
  let sum = 0, n = 0;
  for (const k in A) {
    if (!B[k] || k === 'bone_66') continue; // 骨盤の回転は向き（ゲームが、つなぎで合わせ直す）なので、くらべない
    sum += 2 * Math.acos(Math.min(1, Math.abs(A[k].reduce((x, y, i) => x + y * B[k][i], 0))));
    n++;
  }
  return sum / n;
}
const D = all.map(dur);
const FIRST = all.map((a) => poseAt(a, 0));
const LAST = all.map((a, i) => poseAt(a, D[i]));
// 「立った姿勢」= トップロックの最初のポーズ（トップロックは、ここへ戻ってきてから、技へ入る）
const TOPROCK = Number(Object.keys(CLIPS).find((k) => CLIPS[k] === 'toprock'));
const stand = FIRST[TOPROCK];
const MOVE_CLIPS = ['elbowspin', 'windmill', 'flare', 'headspin', 'freeze', 'airflare', 'airwindmill'];
const idxOf = (name) => Number(Object.keys(CLIPS).find((k) => CLIPS[k] === name));
const BASE = new Set(Object.keys(CLIPS).map(Number));
const N = all.length;
let NEAR = 0.12; // つなぎ目で、ポーズがこれより近ければ、なめらかにつながるとみなす（骨の角度の平均、ラジアン）。道が見つからない技は、少しずつゆるめる

/** クリップをつないだ道（立つ → 技、技 → 立つ）を探す。つなぎ目が近いクリップだけを、短い順に */
function route(startOK, endOK) {
  const best = new Array(N).fill(Infinity);
  const prev = new Array(N).fill(-1);
  const todo = [];
  for (let i = 0; i < N; i++) if (!BASE.has(i) && startOK(FIRST[i])) { best[i] = D[i]; todo.push(i); }
  const done = new Set();
  while (todo.length) {
    todo.sort((a, b) => best[a] - best[b]);
    const u = todo.shift();
    if (done.has(u)) continue;
    done.add(u);
    for (let v = 0; v < N; v++) {
      if (BASE.has(v) || done.has(v)) continue;
      if (dist(LAST[u], FIRST[v]) < NEAR && best[u] + D[v] < best[v]) { best[v] = best[u] + D[v]; prev[v] = u; todo.push(v); }
    }
  }
  let end = -1;
  for (let i = 0; i < N; i++) if (best[i] < Infinity && endOK(LAST[i]) && (end < 0 || best[i] < best[end])) end = i;
  if (end < 0) return null;
  const path = [];
  for (let c = end; c >= 0; c = prev[c]) path.unshift(c);
  return path;
}
const ROUTES = {};
const ROUTE_CLIPS = new Set();
for (const name of MOVE_CLIPS) {
  const mi = idxOf(name);
  // 技のクリップを、細かい時間ごとのポーズにして、いちばん近い位置（位相）を探せるようにする
  const samples = [];
  for (let t = 0; t < D[mi]; t += 0.05) samples.push([t, poseAt(all[mi], t)]);
  const nearest = (P) => samples.reduce((m, [t, Q]) => { const x = dist(P, Q); return x < m[0] ? [x, t] : m; }, [9, 0]);
  let inn = null, out = null;
  for (NEAR of [0.12, 0.16, 0.2, 0.25]) {
    inn = route((P) => dist(P, stand) < NEAR, (P) => nearest(P)[0] < NEAR);
    out = route((P) => nearest(P)[0] < NEAR, (P) => dist(P, stand) < NEAR);
    if (inn && out) break;
  }
  console.log(name, 'つなぎ目の許す差', NEAR);
  console.log(name, 'in', inn?.join('>'), 'out', out?.join('>'));
  if (!inn || !out) { console.warn('! つなぎの道が見つからない：', name); continue; }
  ROUTES[name] = {
    in: inn.map((i) => `r${i}`),
    // 入りが終わったとき、技のクリップの、どの時間から続けるか
    inPhase: nearest(LAST[inn[inn.length - 1]])[1],
    out: out.map((i) => `r${i}`),
    // 技のクリップの、どの時間で抜けに入ると、なめらかにつながるか
    outPhase: nearest(FIRST[out[0]])[1],
  };
  [...inn, ...out].forEach((i) => ROUTE_CLIPS.add(i));
}
// ヒーローの技は、1 回だけ流れる連なり（くり返さない）。入りの道 = 連なり全体、技のあいだは立って待つ（idle）、抜けは要らない
const HERO_CHAIN = [51, 237];
ROUTES.heromove = { in: HERO_CHAIN.map((n) => `h${n}`), inPhase: 0, out: [], outPhase: 0 };
// （旧：ポーズ合わせで探した道 r<番号> は、もう使わない。サイトは、下の連なりを使う）
// ---- サイトの「連なり」：move viewer（bboy-decode/readable/models/viewer3d.html）と同じ作り方 ----
//   ゲームの技のグラフ（animgraph.json）から、トップロック → つなぎ（via）→ 技 → つなぎ → トップロック、の連なりを作る。
//   クリップは、骨盤の移動を消さずにそのまま使う（c<番号>）。再生側（dancer.ts）が、viewer と同じく、骨盤の位置と向きを合わせ直す。
//   各クリップに、開始（starts）・抜ける時間（cuts）・クロスフェード（fades）を持たせる。
import { readFileSync } from 'node:fs';
const AGJ = JSON.parse(readFileSync('/Users/oshimotokentaro/WorkingCode/bboy-decode/readable/moves/animgraph.json', 'utf8')).Physix;
// viewer の graph.js と同じ：1 つの行き先に、辺は 1 本（自動 = 65535 を優先、なければ最初のもの）
const edgeOf = (a, b) => {
  let o = null;
  for (const e of AGJ.edges) if (e.from === a.row && e.to === b.row && (!o || e.event === 65535)) o = e;
  return o;
};
const numIdx = (n) => {
  let i = all.findIndex((a) => a.getName().startsWith(`clip_${String(n).padStart(3, '0')}_`));
  if (i < 0 && (n === 117 || n === 120)) i = all.findIndex((a) => !a.getName().startsWith('clip_'));
  if (i < 0) throw new Error(`clip ${n} が見つからない`);
  return i;
};
const chainName = (n) => { const i = numIdx(n); if (!(i in CLIPS)) CLIPS[i] = `c${n}`; return CLIPS[i]; };
// 節ごとの「連なり」：本人が move viewer のコンボビルダーで作った並び（スクリーンショット）。最後が top rock のものは、くり返す。最後が idlestand のものは、フィニッシュ（立って終わる）
const SITE = {
  elbowspin: ['top rock', 'airflare (var 1)', 'airflare (var 1)', 'reverse 1990', 'six step', 'idlestand', 'top rock'],
  windmill: ['idlestand', 'top rock', 'windmill', 'baby freeze', 'shoulder freeze', 'forearm freeze', 'headstand', 'baby freeze', 'idlestand', 'top rock'],
  headspin: ['top rock', 'headspin', 'reverse 1990', 'hollow reverse 1990', 'idlestand', 'top rock'],
  flare: ['top rock', 'zulu spin', 'elbowtrack', 'idlestand', 'top rock'],
  airflare: ['top rock', 'turtle', '1990', '2000', '1990', 'idlestand', 'top rock'],
  // ゲームで、ランダムに選ばれる連なり（ホームの節には使わない）
  comboA: ['idlestand', 'top rock', 'headstand', 'handhop (var 1)', 'airbaby', 'elbowtrack', 'idlestand', 'top rock'],
  comboB: ['idlestand', 'top rock', 'headspin', 'shoulderspin', 'windmill', 'hollow reverse 1990', 'idlestand', 'top rock'],
  comboC: ['idlestand', 'top rock', 'elbowtrack', '2000', '1990', 'idlestand', 'top rock'],
  freeze: ['top rock', 'hollowback (var 1)', 'hollowback (var 5)', 'forearm freeze', 'idlestand', 'top rock'],
};
const CHAINS = {};
for (const [site, names] of Object.entries(SITE)) {
  // 名前から、辺でつながっている行を選ぶ（同じ名前の行が複数ある：2000 など）
  const rows = [];
  let ok = true;
  for (const nm of names) {
    const cands = AGJ.states.filter((x) => x.name === nm);
    const prev = rows[rows.length - 1];
    const pick = prev ? (prev.name === nm ? prev : cands.find((c) => edgeOf(prev, c))) : cands[0]; // 同じ技の連続 = 「Repeat last move」
    if (!pick) { console.warn('! つながらない：', site, nm); ok = false; break; }
    rows.push(pick);
  }
  if (!ok) continue;
  const finale = names[names.length - 1] !== 'top rock';
  const cap = (x) => Math.min(0.4, x > 0 ? x : 0.15);
  // 行の並び → 再生のステップ。各ステップに、その行の番号（row）も付ける
  const walk = (rows, finale) => {
    const steps = [];
    let run = 0;
    rows.forEach((st, i) => {
      const last = i === rows.length - 1;
      run = i > 0 && rows[i - 1] === st ? run + 1 : 0;
      // 同じ技をくり返すときは、その技の短いループのクリップ（state_ids。viewer と同じ）
      if (run > 0 && st.state_ids?.length) {
        const e2 = !last ? edgeOf(st, rows[i + 1]) : null;
        steps.push({ clip: st.state_ids[(run - 1) % st.state_ids.length], start: 0, cut: null, fade: 0.15, row: st.row });
        if (e2 && e2.via != null) steps.push({ clip: e2.via === 117 ? 102 : e2.via, start: 0, cut: null, fade: 0.15, row: st.row });
        return;
      }
      const e = !last ? edgeOf(st, rows[i + 1]) : null;
      const ein = i > 0 ? edgeOf(rows[i - 1], st) : null;
      // viewer と同じ：この技のクリップは、入ってくるつなぎが渡すクリップ（と、その時間）
      let clip = st.clip, start = 0;
      if (ein && ein.via != null && ein.enter_clip != null) { clip = ein.enter_clip; start = ein.enter ?? 0; }
      // move viewer と同じ「合わせ」：入りを渡せるクリップのうち、次の技の始まりにも近い形で終わるものを選ぶ（state 53 / 54 だけ。ほかの技は、元のクリップのまま）
      if (/^state (53|54)$/.test(st.name) && ein && ein.via != null && ein.enter_clip != null && ein.enters && e && e.exits) {
        const cost = (c) => { const a = ein.enters[c], b = e.exits[c]; if (!a || !b) return 9; return a[1] + b[1] + (b[0] - a[0] < 0.2 ? 0.5 : 0); };
        let bc = String(clip), bs = cost(bc);
        for (const c in ein.enters) { const k = cost(c); if (k < bs - 0.1) { bs = k; bc = c; } }
        if (bc !== String(clip)) { clip = +bc; start = ein.enters[bc][0]; }
      }
      // くり返す連なりの、最後の top rock は、最初の top rock と同じ（つなぎだけ入れて、最初へ戻る）
      if (!(last && !finale) && clip != null) {
        const x = e?.exits?.[String(clip)];
        steps.push({ clip, start, cut: x ? x[0] : e && clip === st.clip && e.exit != null ? e.exit : null, fade: cap(e?.blend ?? 0), row: st.row });
      }
      // つなぎのクリップも、いま抜けようとしている技（row）として扱う：つなぎの最中にミスしても、転べるように
      if (e && e.via != null) steps.push({ clip: e.via === 117 ? 102 : e.via, start: 0, cut: null, fade: 0.15, row: st.row });
    });
    return steps;
  };
  const steps = walk(rows, finale);
  // 「ミス」で転ぶ連なり：技の行から、グラフの「転ぶ状態」（state 53 / 54）へ辺があるときだけ。転んだあと、idlestand → top rock へ戻る
  const crashOf = (row) => {
    const crash = AGJ.states.find((x) => /^state (53|54)$/.test(x.name) && edgeOf(row, x));
    const idle = crash && AGJ.states.find((x) => x.name === 'idlestand' && edgeOf(crash, x));
    const top = idle && AGJ.states.find((x) => x.name === 'top rock' && edgeOf(idle, x));
    if (!top) return null;
    return walk([row, crash, idle, top], false).slice(1).map((x) => ({ ...x, clip: chainName(x.clip), row: undefined }));
  };
  for (const st of steps) {
    if (st.row == null) continue;
    const cr = crashOf(AGJ.states.find((x) => x.row === st.row));
    delete st.row;
    if (cr) st.crash = cr;
  }
  CHAINS[site] = { finale, steps: steps.map((x) => ({ ...x, clip: chainName(x.clip) })) };
  console.log('chain', site, steps.map((x) => `${x.clip}@${x.start}${x.cut != null ? `/${x.cut}` : ''}${x.crash ? '*' : ''}`).join(' > '));
}

// くり返しても、つなぎ目がなめらかか（最初と最後のポーズが近いか）。なめらかでないクリップは、くり返さない
const LOOP_MAX = 0.03;
for (const [i, a] of all.entries()) {
  if (!(i in CLIPS)) continue;
  const closure = dist(FIRST[i], LAST[i]);
  a.setExtras({ loop: closure < LOOP_MAX });
  if (CLIPS[i] in { idle: 1, toprock: 1, run: 1, ...Object.fromEntries(MOVE_CLIPS.map((m) => [m, 1])) } && closure >= LOOP_MAX) {
    console.warn('! つなぎ目がなめらかでない：', CLIPS[i], closure.toFixed(3));
  }
}

for (const [i, a] of all.entries()) {
  if (i in CLIPS) {
    a.setName(CLIPS[i]);
    continue;
  }
  // チャンネルとサンプラーも一緒に消さないと、データが残る
  a.listChannels().forEach((c) => c.dispose());
  a.listSamplers().forEach((c) => c.dispose());
  a.dispose();
}

// 骨盤（bone_66）の位置から、水平方向の移動（直線のずれ）を消す。高さ（y）はそのまま
const pelvis = root.listNodes().find((n) => n.getName() === 'bone_66');
for (const anim of root.listAnimations()) {
  if (/^c\d+$/.test(anim.getName())) continue; // 連なりのクリップは、骨盤の移動を残す（再生側が合わせ直す）
  for (const ch of anim.listChannels()) {
    if (ch.getTargetNode() !== pelvis || ch.getTargetPath() !== 'translation') continue;
    const s = ch.getSampler();
    const out = s.getOutput();
    const t = s.getInput().getArray();
    const v = out.getArray().slice();
    const n = t.length;
    const T = t[n - 1] - t[0] || 1;
    const x0 = v[0], z0 = v[2];
    const dx = v[(n - 1) * 3] - x0, dz = v[(n - 1) * 3 + 2] - z0;
    for (let k = 0; k < n; k++) {
      const u = (t[k] - t[0]) / T;
      v[k * 3] -= x0 + dx * u;
      v[k * 3 + 2] -= z0 + dz * u;
    }
    out.setArray(v);
  }
}
// 動かない骨の位置のチャンネルは要らない（骨の初期位置のまま）
for (const anim of root.listAnimations()) {
  for (const ch of anim.listChannels()) {
    if (ch.getTargetPath() === 'translation' && ch.getTargetNode() !== pelvis) {
      const s = ch.getSampler();
      ch.dispose();
      s.dispose();
    }
  }
}
// 元のゲームのモデル（見た目）は使わない。骨組みと、動きのデータだけを残す
for (const n of root.listNodes()) {
  const m = n.getMesh();
  if (m) {
    m.listPrimitives().forEach((pr) => pr.dispose());
    n.setMesh(null);
    m.dispose();
  }
}
await doc.transform(resample(), prune(), dedup());
await io.write(OUT, doc);
import { writeFileSync } from 'node:fs';
writeFileSync(OUT.replace(/physix\.glb$/, 'physix-routes.json'), JSON.stringify(ROUTES, null, 1));
writeFileSync(OUT.replace(/physix\.glb$/, 'physix-chains.json'), JSON.stringify(CHAINS, null, 1));
console.log('wrote', OUT, root.listAnimations().map((a) => a.getName()).join(','));
