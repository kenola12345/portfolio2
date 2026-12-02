import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { attachStick, STICK, type Look } from './head';
import { MOVES, type Fighter, type MoveName } from '../game/engine';

export const BPM = 98;

/** サイトで見せる技：対戦の技に、ホームだけの技（エルボースピン）を足したもの */
export type ShowName = MoveName | 'elbowspin' | 'heromove' | ComboName;
/** リズムゲームで、ランダムに選ばれる、技の連なり（scripts/build-physix.mjs の SITE） */
export type ComboName = 'comboA' | 'comboB' | 'comboC';
export interface ShowMove {
  move: ShowName;
  env: number;
}
export interface PoseOptions {
  celebrate?: boolean;
  show?: ShowMove | null;
  yaw?: number;
  game?: boolean;
  calm?: boolean;
  look?: THREE.Vector2;
  /** リズムゲーム中（ミスで転ぶ） */
  rhythm?: boolean;
}
/** 向き・宙返り・着地のつぶれ、の状態 */
export interface PoseMemory {
  yaw: number;
  flip: number;
  prevVy: number;
  wasGround: boolean;
  sq: number;
  sqV: number;
  /** 強攻撃（フレア）のあいだだけ、体の向きを 180° 回す量（クリップが、後ろ向きに動くため） */
  flipY: number;
}
export const newPoseMemory = (face: number): PoseMemory => ({ yaw: face * 1.25, flip: 0, prevVy: 0, wasGround: true, sq: 0, sqV: 0, flipY: 0 });

/**
 * このサイトのオリジナルのキャラ（public/models/chars/*.glb。scripts/build-characters.mjs が作る）を、
 * ゲーム「B-Boy」のダンスのデータ（アニメーション）で動かす。キャラの骨組みは、動きのデータと同じ 64 本。
 *   主人公 = Physix の動き（ホームでは、つなぎのクリップまで使う）
 *   敵 = ラウンドごとに、別のダンサーの動き（Ivan・Hong10・Crumbs・Sonic）。ゲームを新鮮にするため
 *
 * ホームでは、絶対にポーズが飛ばないように、クリップは「つなぎ目のポーズが近いもの」だけをつなぐ：
 *   トップロック → 入りの道（クリップを数本つないだもの）→ 技のくり返し → 抜けの道 → トップロック
 * 途中で次の技が求められても、いまの技を最後まで終えて、立った姿勢へ戻ってから、次の技に入る。
 * 対戦では、動きに切れが出るよう、つなぎなしで、技のクリップへすぐ入る。
 * 読み込みが終わるまでは、ローポリのダンサー（polyRig）が代わりに踊る。
 */
export type ClipName = string;

/** 技 → クリップ。speed = 再生の速さ（回る技は、元のままだと速すぎるので落とす） */
export const MOVE_CLIPS: Record<ShowName, { clip: ClipName; speed: number }> = {
  windmill: { clip: 'windmill', speed: 1 },
  // ゲームのランダムな連なり：連なり（chains）が使えないときだけの、代わり
  comboA: { clip: 'windmill', speed: 1 },
  comboB: { clip: 'windmill', speed: 1 },
  comboC: { clip: 'windmill', speed: 1 },
  flare: { clip: 'flare', speed: 0.8 },
  elbowspin: { clip: 'elbowspin', speed: 0.6 },
  heromove: { clip: 'idle', speed: 1 }, // 連なり（入りの道）を 1 回流したあと、立って待つ
  headspin: { clip: 'headspin', speed: 0.7 },
  freeze: { clip: 'freeze', speed: 1 },
  airflare: { clip: 'airflare', speed: 1 },
  airwindmill: { clip: 'airwindmill', speed: 1 },
};

/** モデルの高さ（約 1.85）を、ステージのスケールに合わせる */
const MODEL_SCALE = 1.14;
/** モデルが向いている向き（+z）を、エンジンの向き（yaw = 0 で +z）に合わせる補正 */
const FACE_OFFSET = 0;

interface Route {
  /** サイトで技をくり返すクリップ（グラフから選んだもの）。なければ MOVE_CLIPS のもの */
  loop?: ClipName;
  /** true = 抜けのつなぎが、技の最中のポーズと合わない。クロスフェードをゆっくりにする */
  outBlend?: boolean;
  /** true = フィニッシュの技。抜けたあとは、立って（idle）終わる */
  finale?: boolean;
  in: string[];
  inPhase: number;
  out: string[];
  outPhase: number;
}
type Phase = 'rest' | 'in' | 'loop' | 'out';

/** サイトの技の連なり（トップロック → つなぎ → 技 → つなぎ → トップロック）。scripts/build-physix.mjs が、ゲームの技のグラフから作る */
interface ChainStep {
  clip: ClipName;
  /** この時間から始める（つなぎから技に入るとき、技のクリップの途中から） */
  start: number;
  /** この時間で、次へ移る（なければ、クリップの終わりの少し前） */
  cut: number | null;
  /** 次へのクロスフェード（秒） */
  fade: number;
  /** リズムゲームでミスしたとき、この技から転ぶ連なり（グラフに、この技から転ぶ状態への辺があるときだけ）。転んだあと、idle → トップロックへ戻る */
  crash?: ChainStep[];
}
interface ChainDef {
  /** true = フィニッシュの技。連なりが終わったら、立って（idle）おわる */
  finale: boolean;
  steps: ChainStep[];
}
interface ChainState {
  key: ShowName | null;
  i: number;
  action: THREE.AnimationAction | null;
  tStart: number;
  fadeNext: number;
  anchor: { t: number; dur: number; from: { x: number; z: number; yaw: number }; to: { x: number; z: number; yaw: number } } | null;
  /** 連なりの重み（0 → 1 でなめらかに入り、1 → 0 でなめらかに抜ける）。残りは、ふつうのクリップ（トップロック・idle・run）の重み */
  w: number;
  finishedFor: ShowName | null;
  clips: Map<ClipName, THREE.AnimationClip>;
  used: Set<THREE.AnimationAction>;
  /** 転んでいるあいだだけ、いまの連なりの代わりに流す（転ぶ連なり） */
  over: ChainDef | null;
  /** リズムゲーム中、直前まで技が求められていた（ここから「なくなった」ときだけ転ぶ。ゲームに入った瞬間には転ばない） */
  hadWant: boolean;
  /** ミスした（技が求められなくなった）のに、まだ転んでいない：転べる場面になったら、すぐ転ぶ */
  missed: boolean;
}

/** 見た目（モデル）と、動きのデータ（アニメーションセット）の組み合わせ */
export type ModelName = 'hero' | 'kai' | 'rex' | 'mona' | 'dex' | 'dj';
export type AnimSet = 'physix' | 'ivan' | 'hong10' | 'crumbs' | 'sonic';
export const MODEL_ANIM: Record<ModelName, AnimSet> = { hero: 'physix', kai: 'physix', rex: 'physix', mona: 'physix', dex: 'physix', dj: 'physix' };

export interface Dancer {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  /** このダンサーの動きのデータ */
  set: AnimSet;
  actions: Map<ClipName, THREE.AnimationAction>;
  /** クリップごとの、今の重み */
  weights: Map<ClipName, number>;
  /** 技の流れ：構え → 入り → 技（くり返し）→ 抜け → 構え */
  seq: { phase: Phase; move: ShowName | null; step: number; loopT: number; prevLoopTime: number; restT: number; finishedFor: ShowName | null };
  model: THREE.Object3D;
  chain: ChainState;
  head: THREE.Object3D | null;
  dispose: () => void;
}

const models = new Map<ModelName, THREE.Group>();
const animClips = new Map<AnimSet, THREE.AnimationClip[]>();
const loading = new Map<string, Promise<void>>();
/** 骨組みだけのシーン（Physix のもの）。技のいちばん前へ出る瞬間を測るのに使う */
let skeleton: THREE.Group | null = null;
let routes: Partial<Record<ShowName, Route>> = {};
let chains: Partial<Record<ShowName, ChainDef>> = {};
/** いま、サイトのダンサーが流している連なり（スクロールで技が替わるとき、今の連なりが終わるのを待つのに使う） */
export const siteChain: { key: ShowName | null } = { key: null };
/** 動きのデータごと・クリップごとの「いちばん前へ出る時間」 */
export const strikeTime = new Map<AnimSet, Map<string, number>>();

const BASE = import.meta.env.BASE_URL;
// 読み込みの進み具合（読み込み画面用）：ファイルごとに、読めたバイト数と全体を覚えて、合計する
const fileProgress = new Map<string, { loaded: number; total: number }>();
const progressListeners = new Set<() => void>();
/** 0〜1。全体の大きさがわからないファイルは、読み終わるまで 0 とする */
export function loadFraction() {
  let loaded = 0;
  let total = 0;
  for (const f of fileProgress.values()) {
    loaded += f.loaded;
    total += f.total;
  }
  return total > 0 ? Math.min(loaded / total, 1) : 0;
}
export const onLoadProgress = (fn: () => void) => {
  progressListeners.add(fn);
};
const track = (url: string, loaded: number, total: number) => {
  fileProgress.set(url, { loaded, total });
  progressListeners.forEach((fn) => fn());
};
const load = (url: string) =>
  new GLTFLoader().loadAsync(`${BASE}${url}`, (e) => {
    const total = e.lengthComputable && e.total > 0 ? e.total : Math.max(e.loaded, 1) * 2; // 大きさ不明（圧縮配信）のときは、半分ほどとして見せる
    track(url, e.loaded, total);
  }).then((g) => {
    const f = fileProgress.get(url);
    track(url, f ? Math.max(f.total, f.loaded) : 1, f ? Math.max(f.total, f.loaded) : 1);
    return g;
  });

/** 見た目のモデルを読み込む（1 回だけ）。失敗したら、ローポリのダンサーのまま */
export function loadModel(name: ModelName) {
  let p = loading.get(name);
  if (!p) {
    p = load(`models/chars/${name}.glb`).then((g) => {
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.frustumCulled = false;
      });
      models.set(name, g.scene);
    });
    loading.set(name, p);
  }
  return p;
}
/** 動きのデータを読み込む（1 回だけ）。Physix だけは、骨組みとつなぎの道も読む */
export function loadAnim(set: AnimSet): Promise<void> {
  let p = loading.get(`anim:${set}`);
  if (!p) {
    p =
      set === 'physix'
        ? Promise.all([load('models/physix.glb'), fetch(`${BASE}models/physix-routes.json`).then((r) => r.json()), fetch(`${BASE}models/physix-chains.json`).then((r) => r.json())]).then(([g, r, c]) => {
            skeleton = g.scene;
            routes = r;
            chains = c;
            animClips.set('physix', g.animations);
            measureStrikes('physix');
          })
        : Promise.all([load(`models/anim/${set}.glb`), loadAnim('physix')]).then(([g]) => {
            animClips.set(set, g.animations);
            measureStrikes(set);
          });
    loading.set(`anim:${set}`, p);
  }
  return p;
}
/** モデルと、その動きのデータが、どちらも読み込めているか */
export const modelReady = (name: ModelName) => models.has(name) && animClips.has(MODEL_ANIM[name]);
export const loadDancer = (name: ModelName) => Promise.all([loadModel(name), loadAnim(MODEL_ANIM[name])]);

/**
 * 技のクリップごとの「いちばん前へ出る時間」（足や手が、体の前へいちばん伸びる瞬間）。
 * 当たり判定が出ているあいだ（持続フレーム）の真ん中に、この瞬間を合わせて、見た目と当たり判定をそろえる。
 */
function measureStrikes(set: AnimSet) {
  if (!skeleton) return;
  const tmp = cloneSkinned(skeleton) as THREE.Group;
  const mixer = new THREE.AnimationMixer(tmp);
  const bones = ['bone_304', 'bone_404', 'bone_106', 'bone_206'].map((n) => tmp.getObjectByName(n)).filter(Boolean) as THREE.Object3D[];
  const pelvis = tmp.getObjectByName('bone_66');
  if (!pelvis) return;
  const v = new THREE.Vector3();
  const base = new THREE.Vector3();
  const out = new Map<string, number>();
  for (const { clip: name } of Object.values(MOVE_CLIPS)) {
    const clip = animClips.get(set)?.find((c) => c.name === name);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    a.play();
    let best = -Infinity;
    let bestT = 0;
    const N = 48;
    for (let i = 0; i < N; i++) {
      a.time = (clip.duration * i) / N;
      mixer.update(0);
      tmp.updateMatrixWorld(true);
      pelvis.getWorldPosition(base);
      // 体の前（モデルの +z）へ、足・手がどれだけ伸びているか
      const reach = Math.max(...bones.map((b) => b.getWorldPosition(v).sub(base).z));
      if (reach > best) {
        best = reach;
        bestT = a.time;
      }
    }
    a.stop();
    out.set(name, bestT);
  }
  strikeTime.set(set, out);
}

/** キャラごとの色。落ち着いた、ふつうの質感（光が当たる、不透明な面） */
interface Palette {
  skin: string;
  hair: string;
  top: string;
  pants: string;
  shoes: string;
  accent: string;
  scale: number;
}
const PALETTE: Record<ModelName, Palette> = {
  hero: { skin: STICK.line, hair: STICK.line, top: '#1b1a1c', pants: '#7a7e85', shoes: '#e9e4da', accent: '#8cbf9b', scale: 1.14 },
  kai: { skin: '#a8714f', hair: '#120e0c', top: '#8a3b2e', pants: '#2a2724', shoes: '#d9d2c4', accent: '#8cbf9b', scale: 1.22 },
  rex: { skin: '#c99a78', hair: '#2a1f18', top: '#d8d2c6', pants: '#3a4150', shoes: '#9b4a35', accent: '#b8a99a', scale: 1.08 },
  mona: { skin: '#8d5a3e', hair: '#0f0c0a', top: '#6d5a78', pants: '#2c2830', shoes: '#c9a24f', accent: '#c9a24f', scale: 1.14 },
  dex: { skin: '#75492f', hair: '#0f0c0a', top: '#b5873a', pants: '#25221f', shoes: '#c9573f', accent: '#8cbf9b', scale: 1.28 },
  dj: { skin: '#b98262', hair: '#17120f', top: '#3a3835', pants: '#26231f', shoes: '#cfc3b5', accent: '#8cbf9b', scale: 1.14 },
};
/** ブロックの人形の見た目（部位ごとのドット絵の色）：主人公は、本人の服（黒いシャツ・グレーのズボン・白いくつ）。敵は、それぞれ別の配色 */
const LOOKS: Record<ModelName, Look> = {
  hero: { skin: '#e2b894', hair: '#1b1512', shirt: '#b9babd', pants: '#2b4a74', shoes: '#16161a' },
  kai: { skin: '#c98f6b', hair: '#2a1a12', shirt: '#d9534a', pants: '#2a2b33', shoes: '#e9e4d8' },
  rex: { skin: '#e0b08a', hair: '#6b4a2a', shirt: '#e3b04b', pants: '#3a4150', shoes: '#9b4a35' },
  mona: { skin: '#8d5a3e', hair: '#0f0c0a', shirt: '#a98be6', pants: '#2c2830', shoes: '#c9a24f' },
  dex: { skin: '#75492f', hair: '#0f0c0a', shirt: '#e58bb5', pants: '#25221f', shoes: '#c9573f' },
  dj: { skin: '#b98262', hair: '#17120f', shirt: '#d9534a', pants: '#26231f', shoes: '#cfc3b5' },
};
/** 材質の名前から、どの部分の色にするか */
const partColor = (name: string, p: Palette) =>
  /skull|hair/i.test(name) ? p.hair : /top/i.test(name) ? p.top : /trou|pants/i.test(name) ? p.pants : /shoe/i.test(name) ? p.shoes : /acc/i.test(name) ? p.accent : p.skin;

/** ダンサーを 1 人つくる（モデルは、動きのデータごとに、クリップを持つ） */
export function createDancer(name: ModelName = 'hero'): Dancer | null {
  const src = models.get(name);
  const set = MODEL_ANIM[name];
  const clips = animClips.get(set);
  if (!src || !clips) return null;
  const model = cloneSkinned(src) as THREE.Group;
  const pal = PALETTE[name];
  model.scale.setScalar(pal.scale);
  const owned: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = ([] as THREE.Material[]).concat(m.material).map((mat) => {
      const next = new THREE.MeshStandardMaterial({ color: partColor(mat.name, pal), roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide });
      // 全員、棒人間（head.ts）：元のモデルの体は、すべて隠す
      next.visible = false;
      owned.push(next);
      return next;
    });
    m.material = Array.isArray(m.material) ? mats : mats[0];
  });
  const root = new THREE.Group();
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<ClipName, THREE.AnimationAction>();
  const weights = new Map<ClipName, number>();
  const chainClips = new Map<ClipName, THREE.AnimationClip>();
  for (const clip of clips) {
    if (/^c\d+$/.test(clip.name)) {
      chainClips.set(clip.name, clip);
      continue; // 連なりのクリップは、連なりの再生（chainTick）が使う
    }
    if (clip.name === 'toprock') chainClips.set('toprock', clip.clone()); // 連なりの最初のトップロックは、別の再生（ふつうのトップロックと、重みが混ざらないように）
    const a = mixer.clipAction(clip);
    // 道のクリップ（r123）は、1 回だけ再生する。ほかのクリップ（トップロック・技）は、つなぎ目がなめらかなので、くり返す
    if (/^[rhv]\d+$/.test(clip.name) || clip.name === 'win') {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    a.play();
    a.setEffectiveWeight(0);
    actions.set(clip.name, a);
    weights.set(clip.name, 0);
  }
  const head = model.getObjectByName('bone_11') ?? null;
  const disposeHead = head ? attachStick(model, root, name === 'hero', LOOKS[name]) : () => {};
  return { root, mixer, set, actions, weights, seq: { phase: 'rest', move: null, step: 0, loopT: 0, prevLoopTime: 0, restT: 0, finishedFor: null }, model, chain: { key: null, i: 0, action: null, tStart: 0, fadeNext: 0.15, anchor: null, w: 0, finishedFor: null, clips: chainClips, used: new Set(), over: null, hadWant: false, missed: false }, head, dispose: () => {
      owned.forEach((m) => m.dispose());
      disposeHead();
    } };
}

const TOPROCK_LOOP = 4 * (60 / BPM);
/** いま流すくり返しのクリップ：サイトは、グラフから選んだクリップ（route.loop）。対戦は、選んだ技のクリップ */
const loopName = (move: ShowName, r: Route | undefined, game: boolean, win = false): ClipName => (win ? 'win' : (!game && r?.loop) || MOVE_CLIPS[move].clip);

/** 重みを目標へ近づける（クロスフェード） */
function blendTo(d: Dancer, target: Map<ClipName, number>, speeds: Map<ClipName, number>, dt: number, rate = 16) {
  const k = 1 - Math.exp(-dt * rate);
  for (const [name, a] of d.actions) {
    const prev = d.weights.get(name) ?? 0;
    const want = target.get(name) ?? 0;
    const w = prev + (want - prev) * k;
    d.weights.set(name, w < 0.002 ? 0 : w);
    a.setEffectiveWeight(w < 0.002 ? 0 : w);
    const base = name === 'toprock' ? a.getClip().duration / TOPROCK_LOOP : 1;
    a.setEffectiveTimeScale(base * (speeds.get(name) ?? 1));
  }
}

/** ばね（半陰的オイラー） */
function springStep(x: number, v: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nv = v + ((target - x) * k - v * c) * dt;
  return [x + nv * dt, nv];
}

/** 時間が prev → cur に進むあいだに、周期 len の中の位置 phase を通ったか（1 周して戻る場合も） */
function crossed(prev: number, cur: number, phase: number, len: number) {
  if (cur >= prev) return prev < phase && phase <= cur;
  return phase > prev || phase <= cur; // 1 周した
}

// ---- 連なりの再生：move viewer（bboy-decode/readable/models/viewer3d.html）と同じ作り ----
// クリップは、骨盤の移動を持っている。つないだクリップは、骨盤の「いまの位置と向き」に、次のクリップの最初を合わせ直さないと、ぽんと飛ぶ。
const PELVIS = 'bone_66';
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qo = new THREE.Quaternion();
const _qr = new THREE.Quaternion();
const yawOf = (q: THREE.Quaternion) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
function sampleQ(tr: THREE.KeyframeTrack, t: number, out: THREE.Quaternion) {
  const ts = tr.times;
  const v = tr.values;
  let hi = ts.length - 1;
  let lo = 0;
  if (t <= ts[0]) return void out.set(v[0], v[1], v[2], v[3]);
  if (t >= ts[hi]) return void out.set(v[4 * hi], v[4 * hi + 1], v[4 * hi + 2], v[4 * hi + 3]);
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (ts[m] <= t) lo = m;
    else hi = m;
  }
  const f = (t - ts[lo]) / (ts[hi] - ts[lo]);
  _qa.set(v[4 * lo], v[4 * lo + 1], v[4 * lo + 2], v[4 * lo + 3]);
  _qb.set(v[4 * hi], v[4 * hi + 1], v[4 * hi + 2], v[4 * hi + 3]);
  out.copy(_qa).slerp(_qb, f);
}
/** 骨盤の、ダンサー（root）から見た位置と向き */
function pelvisNow(d: Dancer) {
  const b = d.model.getObjectByName(PELVIS);
  if (!b) return null;
  d.root.updateMatrixWorld(true);
  const p = b.getWorldPosition(new THREE.Vector3());
  d.root.worldToLocal(p);
  const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(d.root.getWorldQuaternion(_qr).invert());
  return { x: p.x, z: p.z, yaw: yawOf(q) };
}
/** クリップの時間 t での、骨盤の位置と向き（モデルの中の座標） */
function pelvisStart(clip: THREE.AnimationClip, t: number) {
  const tp = clip.tracks.find((k) => k.name === `${PELVIS}.position`);
  const tq = clip.tracks.find((k) => k.name === `${PELVIS}.quaternion`);
  if (!tp) return null;
  const ts = tp.times;
  const v = tp.values;
  let k = 0;
  while (k < ts.length - 2 && ts[k + 1] <= t) k++;
  const f = ts[k + 1] > ts[k] ? Math.min(1, Math.max(0, (t - ts[k]) / (ts[k + 1] - ts[k]))) : 0;
  const x = v[k * 3] + (v[(k + 1) * 3] - v[k * 3]) * f;
  const z = v[k * 3 + 2] + (v[(k + 1) * 3 + 2] - v[k * 3 + 2]) * f;
  let yaw = 0;
  if (tq) {
    sampleQ(tq, t, _qo);
    yaw = yawOf(_qo.normalize());
  }
  return { x, z, yaw };
}
function livePose(d: Dancer, clip: THREE.AnimationClip) {
  const m: Record<string, THREE.Quaternion> = {};
  for (const tr of clip.tracks) {
    if (!tr.name.endsWith('.quaternion')) continue;
    const n = tr.name.slice(0, -11);
    const b = d.model.getObjectByName(n);
    if (b) m[n] = b.quaternion.clone();
  }
  return m;
}
function poseGap(clip: THREE.AnimationClip, t: number, live: Record<string, THREE.Quaternion>) {
  let tot = 0;
  let n = 0;
  for (const tr of clip.tracks) {
    if (!tr.name.endsWith('.quaternion')) continue;
    const lq = live[tr.name.slice(0, -11)];
    if (!lq) continue;
    sampleQ(tr, t, _qo);
    tot += 2 * Math.acos(Math.min(1, Math.abs(_qo.dot(lq))));
    n++;
  }
  return n ? tot / n : 0;
}
/** 次のクリップへ入る時間と、クロスフェードの長さ：データの時間が、いちばんよい時間と同じくらい合うなら、そのまま。合わなければ、いちばん合う時間へ */
function fitEntry(d: Dancer, clip: THREE.AnimationClip, t0: number) {
  const live = livePose(d, clip);
  const dur = clip.duration;
  const g0 = poseGap(clip, t0, live);
  let best = { t: t0, g: g0 };
  for (let k = 0; k <= 24; k++) {
    const t = (dur * 0.85 * k) / 24;
    const g = poseGap(clip, t, live);
    if (g < best.g - 0.02 || (g < best.g && t < best.t)) best = { t, g };
  }
  const c = g0 <= best.g + 0.05 ? { t: t0, g: g0 } : best;
  return { t: c.t, gap: c.g, fade: Math.min(0.5, Math.max(0.1, 0.1 + 0.5 * c.g)) };
}
function stepChain(d: Dancer, i: number, first: boolean) {
  const c = d.chain;
  const def = c.over ?? (c.key ? chains[c.key] : undefined);
  const st = def?.steps[i];
  const clip = st && c.clips.get(st.clip);
  if (!def || !st || !clip) return;
  const a = d.mixer.clipAction(clip);
  if (first) {
    for (const o of c.used) if (o !== a) o.stop();
    c.used.clear();
    c.action = null;
  }
  a.reset();
  let t0 = st.start;
  // 立って踊っているトップロックから連なりに入るときは、トップロックの「いまの位置」から続ける（最初に戻って、やり直しに見えないように）
  if (first && st.clip === 'toprock') {
    const base = d.actions.get('toprock');
    if (base) t0 = base.time % clip.duration;
  }
  let adapt: { t: number; gap: number; fade: number } | null = null;
  if (c.action) {
    adapt = fitEntry(d, clip, t0);
    t0 = adapt.t;
  }
  if (t0 > 0) a.time = t0;
  c.tStart = t0;
  const ps = pelvisStart(clip, t0);
  if (!c.action) {
    d.model.position.set(0, 0, 0);
    d.model.rotation.y = 0;
  } else {
    // 次のクリップを、いまの骨盤の位置と向きから始める（ゲームのキャラと同じ）。モデルは、前のクリップのフェードが終わるまでに、少しずつ動かす
    const now = pelvisNow(d);
    if (now && ps) {
      const sc = d.model.scale.x;
      const ny = now.yaw - ps.yaw;
      const cs = Math.cos(ny);
      const sn = Math.sin(ny);
      c.anchor = {
        t: 0,
        dur: Math.max(0.05, adapt ? Math.max(adapt.fade, Math.min(c.fadeNext, 0.4)) : Math.min(c.fadeNext, 0.4)),
        from: { x: d.model.position.x, z: d.model.position.z, yaw: d.model.rotation.y },
        to: { x: now.x - sc * (ps.x * cs + ps.z * sn), z: now.z - sc * (-ps.x * sn + ps.z * cs), yaw: ny },
      };
    }
  }
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.timeScale = 1;
  a.play();
  if (c.action && c.action !== a) c.action.crossFadeTo(a, adapt ? Math.max(adapt.fade, Math.min(c.fadeNext, 0.4)) : c.fadeNext, false);
  c.fadeNext = Math.min(st.fade, 0.4); // 長いクロスフェードは、ゴーストに見えるので、切る
  c.action = a;
  c.i = i;
  c.used.add(a);
}
/** 連なりをやめる（重みを 0 へ下ろす）。立つか、走るか、トップロックに戻る */
function endChain(d: Dancer) {
  d.chain.key = null;
  d.chain.over = null;
  d.chain.missed = false;
  d.chain.anchor = null;
  siteChain.key = null;
}
/**
 * サイトの連なりを進める。技が替わるのは、いまの連なり（トップロック → 技 → トップロック）が終わったあと。
 * フィニッシュの技は、連なりのあとで、立って（idle）おわる。走っているあいだは、やめる。
 */
function chainTick(d: Dancer, want: ShowName | null, dt: number, canRun: boolean, rhythm = false) {
  const c = d.chain;
  if (want && want !== c.finishedFor) c.finishedFor = null;
  if (!canRun && c.key) endChain(d);
  if (canRun && !c.key && want && chains[want] && want !== c.finishedFor) {
    c.key = want;
    siteChain.key = want;
    // 最初の技の前の idlestand などは飛ばして、いま踊っているトップロックから、そのまま入る
    const i0 = chains[want].steps.findIndex((x) => x.clip === 'toprock');
    stepChain(d, Math.max(0, i0), true);
  }
  // 重み：入るのも、抜けるのも、0.3 秒でなめらかに
  c.w = THREE.MathUtils.clamp(c.w + (c.key ? 1 : -1) * (dt / 0.3), 0, 1);
  if (!c.key && c.w === 0 && c.used.size) {
    for (const a of c.used) a.stop();
    c.used.clear();
    c.action = null;
    d.model.position.set(0, 0, 0);
    d.model.rotation.y = 0;
  }
  for (const a of c.used) a.weight = c.w;
  if (!c.action || c.w === 0) return;
  // 骨盤の位置・向きの合わせ直し（なめらかに）
  if (c.anchor) {
    const an = c.anchor;
    an.t += dt;
    const k = Math.min(1, an.t / an.dur);
    let dy = an.to.yaw - an.from.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    d.model.rotation.y = an.from.yaw + dy * k;
    if (an.t >= an.dur) {
      d.model.rotation.y = an.from.yaw + dy;
      c.anchor = null;
    }
  }
  // リズムゲームでミス（求められる技がなくなった）：いまの技が転べる技なら、途中で転ぶ。転んだあとは、idle → トップロックに戻って、またコンボがつながったら、技に入る
  if (!rhythm || want !== null) c.hadWant = rhythm && want !== null;
  if (rhythm && c.hadWant && want === null) {
    c.hadWant = false;
    c.missed = true;
  }
  if (c.missed && c.key && !c.over) {
    const crash = chains[c.key]?.steps[c.i]?.crash;
    if (crash?.length) {
      c.missed = false;
      c.over = { finale: false, steps: crash };
      stepChain(d, 0, false);
    }
  }
  if (!rhythm) c.missed = false;
  if (c.key) {
    const def = c.over ?? chains[c.key]!;
    const st = def.steps[c.i];
    const dur = c.action.getClip().duration;
    const end = st.cut != null ? Math.min(Math.max(st.cut, c.tStart + Math.min(0.2, dur - c.tStart)), dur) : dur - c.fadeNext;
    if (c.action.time >= end) {
      const ni = c.i + 1;
      if (ni < def.steps.length) stepChain(d, ni, false);
      else if (c.over) {
        // 転ぶ連なりが終わった：トップロックへ戻る（コンボがまたつながれば、そこから技に入る）
        endChain(d);
      } else if (def.finale) {
        c.finishedFor = c.key;
        endChain(d);
      } else {
        // 1 つの連なりが終わった：技が替わっていれば、ここで替える。なければ、同じ連なりをくり返す。技のない節なら、やめる
        const nxt = want && chains[want] ? want : null;
        if (!nxt) endChain(d);
        else {
          c.key = nxt;
          siteChain.key = nxt;
          stepChain(d, 0, false);
        }
      }
    }
  }
  // 骨盤は、毎フレーム、舞台の真ん中（x・z）へ戻す（viewer の strict hold）。技で動き回っても、体が画面の中でぶれず、クロスフェードでも位置が飛ばない。高さ（y）は、そのまま
  const p = pelvisNow(d);
  if (p) {
    d.model.position.x -= p.x;
    d.model.position.z -= p.z;
  }
  // 向きは、合わせ直しが終わったあと、少しずつ正面へ戻す（回る技のたびに、背中を向けたままにならないように）
  if (c.key && !c.anchor) {
    const turn = d.model.rotation.y - Math.round(d.model.rotation.y / (Math.PI * 2)) * Math.PI * 2;
    d.model.rotation.y -= turn * (1 - Math.exp(-dt / 0.6));
  }
}

/**
 * 選手の状態に合わせて、クリップをつなぐ。
 *   立っている = トップロック／走る = run／技・見せる技 = 入りの道 → 技のくり返し → 抜けの道／やられ = トップロックのまま宙返り
 */
export function poseDancer(d: Dancer, holder: THREE.Group, f: Fighter, dt: number, mem: PoseMemory, opts: PoseOptions = {}) {
  const { celebrate = false, show = null, yaw, game = false } = opts;
  const stunned = f.hitstun > 0;
  const moving = f.onGround && Math.abs(f.vx) > 0.4;

  // いま求められている技（なければ null）
  let want: ShowName | null = null;
  let fast = 1;
  if (stunned) want = null;
  else if (celebrate && f.onGround) want = 'freeze';
  else if (show && show.env > 0.02) want = show.move;
  else if (f.atk) {
    want = f.atk.move;
    fast = 2.5; // 対戦では、入り・抜けを速くする
  }

  // サイトでは、技は連なりの再生（chainTick）が受け持つ。ここの、ふつうのクリップの仕組みは、トップロック・idle・run と、対戦だけ
  const siteMode = !game && d.set === 'physix' && Object.keys(chains).length > 0;
  const siteWant = siteMode ? want : null;
  if (siteMode) want = null;
  const finished = siteMode && siteWant !== null && siteWant === d.chain.finishedFor;
  if (game && d.chain.w > 0) {
    d.chain.key = null;
    d.chain.w = 0;
    d.chain.used.forEach((a) => a.stop());
    d.chain.used.clear();
    d.chain.action = null;
    d.model.position.set(0, 0, 0);
    d.model.rotation.y = 0;
  }
  // 対戦に勝ったときのフリーズ：選んだ逆立ちのクリップ（win）を、1 回流して、最後のポーズで止まる
  const winPose = game && celebrate && f.onGround && !!d.actions.get('win');
  const target = new Map<ClipName, number>();
  const speeds = new Map<ClipName, number>();
  const seq = d.seq;
  const act = (n: string) => d.actions.get(n);
  const restart = (n: string) => act(n)?.reset();
  const ended = (n: string) => {
    const a = act(n);
    return !a || a.time >= a.getClip().duration - 0.03;
  };
  if (stunned && seq.phase !== 'rest') {
    seq.phase = 'rest';
    seq.move = null;
  }

  // ---- 状態を進める。ポーズが飛ばないよう、入りも抜けも、途中でやめない ----
  const top = act('toprock');
  // 立った姿勢（トップロックの最初）に戻ってきたときだけ、技に入る
  if (seq.phase === 'rest' && want && !stunned && !finished) {
    const r = d.set === 'physix' ? routes[want] : undefined;
    if (r && !game) {
      // サイトでは、トップロックを 1 周して、立った姿勢に戻ってから、技に入る（トップロック → 技 → トップロック → 技 …）
      if (!top || (seq.restT >= TOPROCK_LOOP - 0.06 && top.time < 0.12)) {
        seq.move = want;
        seq.phase = 'in';
        seq.step = 0;
        restart(r.in[0]);
      }
    } else {
      // 対戦、または道がない技：つなぎなしで、そのまま技のクリップへ入る（クロスフェードだけ）
      seq.move = want;
      seq.phase = 'loop';
      seq.loopT = 0;
      const la = act(MOVE_CLIPS[want].clip);
      la?.reset();
      seq.prevLoopTime = 0;
    }
  }
  if (seq.move) {
    const r = d.set === 'physix' ? routes[seq.move] : undefined;
    const loopA = act(loopName(seq.move, r, game, winPose));
    if (seq.phase === 'in' && r) {
      if (ended(r.in[seq.step])) {
        if (seq.step + 1 < r.in.length) {
          seq.step++;
          restart(r.in[seq.step]);
        } else {
          // 技のクリップの、入りの終わりと同じポーズの位置から続ける
          seq.phase = 'loop';
          seq.loopT = 0;
          if (loopA) {
            loopA.time = r.inPhase;
            seq.prevLoopTime = r.inPhase;
          }
        }
      }
    }
    if (seq.phase === 'loop' && loopA) {
      const len = loopA.getClip().duration;
      seq.loopT += dt;
      // 技が終わるのは、抜けの最初のポーズと同じ位置を通るとき
      // サイトでは、1 回やったら、必ず抜けて、トップロックへ戻る（そのあとの「くり返し」は、トップロックからやり直す）
      const leave = game ? want !== seq.move : seq.loopT > 0.25;
      if (r && !game && leave && crossed(seq.prevLoopTime, loopA.time, r.outPhase, len)) {
        seq.phase = 'out';
        seq.step = 0;
        restart(r.out[0]);
      } else if ((!r || game) && leave) {
        seq.phase = 'rest';
        seq.move = null;
      }
      seq.prevLoopTime = loopA.time;
    }
    if (seq.phase === 'out' && r && ended(r.out[seq.step])) {
      if (seq.step + 1 < r.out.length) {
        seq.step++;
        restart(r.out[seq.step]);
      } else {
        // 立った姿勢に戻った：トップロックを頭から
        // フィニッシュの技は、立って終わる。ほかの技は、トップロックを頭から
        if (r.finale) seq.finishedFor = seq.move;
        seq.phase = 'rest';
        seq.move = null;
        seq.restT = 0;
        top?.reset();
      }
    }
  }

  // ---- 重みと速さ ----
  if (seq.move) {
    const r = d.set === 'physix' ? routes[seq.move] : undefined;
    let name = loopName(seq.move, r, game, winPose);
    let sp = winPose ? 1 : r?.loop && !game ? 1 : MOVE_CLIPS[seq.move].speed;
    if (seq.phase === 'in' && r) {
      name = r.in[seq.step];
      sp = fast;
    } else if (seq.phase === 'out' && r) {
      name = r.out[seq.step];
      sp = fast;
    }
    target.set(name, 1);
    speeds.set(name, sp);
  } else if (game && !stunned && !f.onGround && d.actions.has('jump')) {
    // ジャンプ：上へ行くあいだ → てっぺん → 下りるあいだ、を、上下の速さ（vy）に合わせて、クリップの時間にする
    target.set('jump', 1);
    speeds.set('jump', 0);
    const ja = d.actions.get('jump')!;
    const prog = THREE.MathUtils.clamp(0.5 + f.vy / 11, 0, 1);
    ja.time = prog * (ja.getClip().duration - 0.001);
  } else if (!stunned && moving) {
    target.set('run', 1);
    speeds.set('run', Math.min(2, 0.6 + Math.abs(f.vx) * 0.25));
  } else {
    target.set(game || finished ? 'idle' : 'toprock', 1); // サイトでは、止まらないように、立っているあいだも、空中でも、動き続けるトップロック
  }
  // 対戦：技のクリップの時間を、攻撃のフレームに合わせる。「いちばん前へ出る瞬間」が、当たり判定の持続の真ん中に来て、
  // 構え（発生）→ 打つ（持続）→ 戻る（硬直）が、クリップ 1 周分になる
  if (game && f.atk && seq.move && seq.phase === 'loop') {
    const name = MOVE_CLIPS[seq.move].clip;
    const a = act(name);
    const m = MOVES[f.atk.kind];
    if (a) {
      const len = a.getClip().duration;
      const total = (m.startup + m.active + m.recovery) / 60;
      const mid = (m.startup + m.active / 2) / 60;
      const peak = strikeTime.get(d.set)?.get(name) ?? 0;
      // フレアは、ぐるぐる回る技なので、「いちばん前へ出る瞬間」に合わせると、攻撃の最初が、回りの途中（お尻が前を向いた形）から始まってしまう。
      // クリップの最初（頭が前、立った姿勢から、床におりた形）から始めて、攻撃のあいだに 1 周する
      const t = seq.move === 'flare' ? (f.atk.t / 60) * (len / total) : peak + (f.atk.t / 60 - mid) * (len / total);
      a.time = ((t % len) + len) % len;
      speeds.set(name, 0);
    }
  }
  const slowOut = !game && seq.phase === 'out' && !!(seq.move && routes[seq.move]?.outBlend);
  blendTo(d, target, speeds, dt, game ? 34 : seq.move === 'heromove' ? 7 : slowOut ? 6 : 16); // 対戦では、攻撃が切れよく見えるよう、速く切り替える
  if (siteMode) {
    // ふつうのクリップの重みは、連なりの重みの残り（連なりが 1 なら、0）
    if (d.chain.w > 0) for (const [n, a] of d.actions) a.setEffectiveWeight((d.weights.get(n) ?? 0) * (1 - d.chain.w));
  }
  d.mixer.update(dt);
  if (siteMode) {
    chainTick(d, siteWant, dt, !moving && !stunned, !!opts.rhythm); // 動きを減らす設定でも、踊りは止めない（主役なので）
    if (d.chain.w > 0) for (const [n, a] of d.actions) a.setEffectiveWeight((d.weights.get(n) ?? 0) * (1 - d.chain.w));
  }

  // 向き（なめらかに回る）
  const yawTarget = yaw ?? f.face * 1.25;
  mem.yaw += (yawTarget - mem.yaw) * (1 - Math.exp(-dt * 14));
  // 強攻撃（フレア）のクリップは、後ろ向きに動くので、技のあいだだけ、体を 180° 回して、相手のほうを向かせる
  const flipTo = game && seq.move === 'flare' ? Math.PI : 0;
  mem.flipY += (flipTo - mem.flipY) * (1 - Math.exp(-dt * 24));
  d.root.rotation.y = mem.yaw + FACE_OFFSET + mem.flipY;

  // やられ：宙返り（z 軸まわり）
  if (stunned) {
    mem.flip += (f.vx >= 0 ? -1 : 1) * dt * 11;
  } else {
    const turns = Math.round(mem.flip / (Math.PI * 2));
    mem.flip += (turns * Math.PI * 2 - mem.flip) * (1 - Math.exp(-dt * 14));
  }
  holder.rotation.z = mem.flip;

  // 着地のつぶれ（ばね）
  const dtc = Math.min(dt, 1 / 30);
  const fallSpeed = Math.abs(mem.prevVy);
  mem.prevVy = f.vy;
  if (f.onGround && !mem.wasGround) mem.sqV -= THREE.MathUtils.clamp(fallSpeed * 0.9 + 3, 0, 14);
  mem.wasGround = f.onGround;
  [mem.sq, mem.sqV] = springStep(mem.sq, mem.sqV, 0, 160, 11, dtc);
  mem.sq = THREE.MathUtils.clamp(mem.sq, -0.28, 0.1);
  d.root.scale.set(1 - mem.sq * 0.3, 1 + mem.sq * 0.5, 1 - mem.sq * 0.3);
}
