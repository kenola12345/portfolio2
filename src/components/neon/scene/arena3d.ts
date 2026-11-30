import * as THREE from 'three';
import { LAYOUTS, STAGE, type Engine, type Fighter, type Fx, type Platform } from '../arena/engine';
import { poseFighter, newPoseMemory, type PoseMemory, type ShowMove } from './fighterPose';
import { createPolyRig, type Outfit, type Rig } from './polyRig';
import { createVenue, concreteTexture, BPM, FLOOR_Y } from './venue';

/**
 * サイト全体で共通の 3D の世界：ダンスバトルの舞台（木の床の壇・足場になるケース）、奥の DJ ブース、観客、
 * ローポリのダンサー、当たりの火花。ホームでは、ダンサーが舞台の真ん中で踊り（セクションごとに技が変わる）、
 * 「アリーナに入る」とカメラが横から見る位置へ動いて、そのまま対戦が始まる（同じ世界・同じダンサー）。
 * 論理座標（エンジン）→ ワールド座標の変換は K 倍。足場の形は、ラウンドごとに作り直す。
 */
const K = 0.0909;
export const wx = (x: number) => (x - 120) * K;
export const wy = (y: number) => (STAGE.y - y) * K;
/** 選手の骨組みの、回転の中心の高さ */
const MID = 0.95;
/** 見た目の大きさ（当たり判定はそのまま。小さい画面でも、技の形が見えるように、少し大きく） */
const SHOW = 1.18;

const PLAYER: Outfit = { skin: '#e7b48f', hair: '#2a1f1a', top: '#2f5fa8', inner: '#f0e2b4', pants: '#4a3a30', shoes: '#241a16', accent: '#c9473a', cap: true };
const ENEMIES: Outfit[] = [
  { skin: '#d9a07a', hair: '#15110f', top: '#c8352f', inner: '#14110f', pants: '#2a2630', shoes: '#e9e4d8', accent: '#e9edf2', shades: true },
  { skin: '#e7b48f', hair: '#3a2a1f', top: '#e9edf2', inner: '#2c3f8f', pants: '#2c3f8f', shoes: '#e9e4d8', accent: '#2c3f8f', cap: true },
  { skin: '#b9825a', hair: '#0c0a09', top: '#6a4bd1', inner: '#f2b134', pants: '#2b2250', shoes: '#f2b134', accent: '#f2b134', shades: true },
  { skin: '#8a5a3a', hair: '#0c0a09', top: '#f2b134', inner: '#1d1b22', pants: '#1d1b22', shoes: '#ff2e63', accent: '#ff2e63', cap: true, shades: true },
];

interface Fig {
  holder: THREE.Group;
  rig: Rig;
  mem: PoseMemory;
  round: number;
}

export function createArena3D(scene: THREE.Scene) {
  const venue = createVenue(scene);
  const group = new THREE.Group();

  scene.add(group);

  // ---- 舞台（壇）と、足場（ケース） ----
  const stage = new THREE.Group();
  group.add(stage);
  let stageDispose: (() => void)[] = [];
  const woodTex = concreteTexture('#3c3d36', 512, true);
  const darkWood = new THREE.MeshLambertMaterial({ color: '#34322e' });
  const caseMat = new THREE.MeshLambertMaterial({ color: '#25232a' });
  const trimOutline = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });

  const slab = (x0: number, x1: number, top: number, thick: number, depth: number, color: string, isCase: boolean) => {
    const w = (x1 - x0) * K;
    const geo = new THREE.BoxGeometry(w, thick, depth);
    const topMat = new THREE.MeshLambertMaterial({ map: woodTex });
    const sideMat = isCase ? caseMat : darkWood;
    // 面の順番：+x, -x, +y(上), -y, +z(手前), -z
    const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    const mesh = new THREE.Mesh(geo, mats);
    const outline = new THREE.Mesh(geo, trimOutline);
    outline.scale.set(1.01, 1.04, 1.03);
    mesh.add(outline);
    mesh.position.set(wx((x0 + x1) / 2), top - thick / 2, 0);
    // 手前の縁に、差し色の帯
    const stripeGeo = new THREE.BoxGeometry(w + 0.02, isCase ? 0.09 : 0.22, 0.05);
    const stripeMat = new THREE.MeshBasicMaterial({ color });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, thick / 2 - (isCase ? 0.07 : 0.2), depth / 2 + 0.02);
    mesh.add(stripe);
    topMat.map = woodTex.clone();
    topMat.map.repeat.set(Math.max(1, w / 3), depth / 2);
    topMat.map.needsUpdate = true;
    stageDispose.push(() => [geo, topMat, stripeGeo, stripeMat, topMat.map as THREE.Texture].forEach((o) => o.dispose()));
    stage.add(mesh);
  };
  let layoutKey = '';
  function setLayout(plats: Platform[], accent: string) {
    const key = accent + plats.map((p) => `${p.x0},${p.x1},${p.y}`).join('|');
    if (key === layoutKey) return;
    layoutKey = key;
    stage.clear();
    stageDispose.forEach((d) => d());
    stageDispose = [];
    slab(STAGE.x0, STAGE.x1, wy(STAGE.y), -FLOOR_Y, 2.8, accent, false);
    for (const p of plats) slab(p.x0, p.x1, wy(p.y), 0.34, 1.7, accent, true);
  }

  // ---- 選手 ----
  const makeFig = (outfit: Outfit, face: number, round: number): Fig => {
    const rig = createPolyRig(outfit);
    const holder = new THREE.Group();
    rig.root.position.y = -MID;
    holder.add(rig.root);
    group.add(holder);
    return { holder, rig, mem: newPoseMemory(face), round };
  };
  let player: Fig | null = null;
  let enemy: Fig | null = null;
  const disposeFig = (f: Fig | null) => {
    if (!f) return;
    group.remove(f.holder);
    f.rig.dispose();
  };

  // ---- 踊りの輪：床に描かれた黄色い円（ダンサーの足もとについていく） ----
  const ringGeo = new THREE.RingGeometry(1.55, 1.7, 72);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2e23a, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
  const cypher = new THREE.Mesh(ringGeo, ringMat);
  cypher.rotation.x = -Math.PI / 2;
  const discGeo = new THREE.CircleGeometry(1.55, 48);
  const discMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
  const cypherDisc = new THREE.Mesh(discGeo, discMat);
  cypherDisc.rotation.x = -Math.PI / 2;
  group.add(cypher, cypherDisc);

  // ---- 火花（星形の小さな板ではなく、点） ----
  const MAX = 160;
  const sPos = new Float32Array(MAX * 3);
  const sVel = new Float32Array(MAX * 3);
  const sLife = new Float32Array(MAX);
  const sCol = new Float32Array(MAX * 3);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const sMat = new THREE.PointsMaterial({ size: 0.26, vertexColors: true, transparent: true, depthWrite: false });
  const sparks = new THREE.Points(sGeo, sMat);
  sparks.frustumCulled = false;
  group.add(sparks);
  let sNext = 0;
  const tmpC = new THREE.Color();
  const palette = ['#ff5c93', '#f2b134', '#3fb8af', '#ffffff'];
  function fx(e: Fx) {
    const n = e.type === 'ko' ? 40 : e.strong ? 18 : 10;
    for (let i = 0; i < n; i++) {
      const k = sNext++ % MAX;
      const a = Math.random() * Math.PI * 2;
      const s = (0.04 + Math.random() * 0.12) * (e.type === 'ko' ? 1.6 : 1);
      tmpC.set(palette[(Math.random() * palette.length) | 0]);
      sPos.set([wx(e.x), wy(e.y), (Math.random() - 0.5) * 0.6], k * 3);
      sVel.set([Math.cos(a) * s, Math.sin(a) * s + 0.02, (Math.random() - 0.5) * 0.04], k * 3);
      sCol.set([tmpC.r, tmpC.g, tmpC.b], k * 3);
      sLife[k] = 1;
    }
  }

  // ---- ホームのダンサー（エンジンがないとき）の、ダミーの状態 ----
  const siteFighter: Fighter = {
    x: 120, y: STAGE.y, w: 12, h: 22, scale: 1, vx: 0, vy: 0, face: 1, onGround: true, jumps: 2, percent: 0, stocks: 3,
    hitstun: 0, invuln: 0, drop: 0, respawn: 0, out: false, atk: null,
    prev: { left: false, right: false, jump: false, down: false, light: false, heavy: false },
    color: '#5b8def', kbMul: 1, dmgMul: 1, flash: 0, ai: null,
  };

  const ease = (x: number) => x * x * (3 - 2 * x);

  interface UpdateParams {
    engine: Engine | null;
    /** 0 = ホーム、1 = 対戦のカメラ（切り替えの進み具合） */
    arenaT: number;
    t: number;
    dt: number;
    show: ShowMove | null;
    look: THREE.Vector2;
  }

  function update({ engine, arenaT, t, dt, show, look }: UpdateParams) {
    venue.update(t);
    const beat = (t * BPM) / 60;
    const v = engine?.view ?? null;
    setLayout(v ? v.plats : LAYOUTS[0].plats, v ? v.accent : LAYOUTS[0].color);

    if (!player) player = makeFig(PLAYER, 1, -1);
    const inFight = !!v && arenaT > 0.4;
    if (v && arenaT > 0.6) {
      if (!enemy || enemy.round !== v.round) {
        disposeFig(enemy);
        enemy = makeFig(ENEMIES[Math.min(v.round, ENEMIES.length - 1)], -1, v.round);
      }
    } else if (enemy) {
      disposeFig(enemy);
      enemy = null;
    }

    const halfStage = ((STAGE.x1 - STAGE.x0) / 2) * K;
    const celebrate = !!v && (v.phase === 'won' || v.phase === 'clear') && !v.player.out;
    const k = ease(Math.min(1, Math.max(0, arenaT)));
    const list: [Fig, Fighter, boolean][] = [[player, inFight && v ? v.player : siteFighter, true]];
    if (enemy && v) list.push([enemy, v.cpu, false]);
    for (const [fig, f, isPlayer] of list) {
      const alive = !f.out && f.respawn <= 0;
      const blink = f.invuln > 0 && !!v && Math.floor(v.frame / 4) % 2 === 0;
      // ホームでは舞台の真ん中。対戦に入るあいだに、開始位置へ歩いていく
      const px = isPlayer ? THREE.MathUtils.lerp(0, wx(f.x), k) : wx(f.x);
      const py = wy(f.y);
      const gone = py < FLOOR_Y + 0.2 && Math.abs(px) > halfStage + 0.2;
      fig.holder.visible = alive && !blink && !gone;
      fig.holder.scale.setScalar(f.scale * SHOW);
      fig.holder.position.set(px, py + MID * f.scale * SHOW, 0);
      poseFighter(fig.rig, fig.holder, f, t, dt, fig.mem, beat, {
        celebrate: celebrate && isPlayer,
        show: !inFight && isPlayer ? show : null,
        yaw: !inFight && isPlayer ? 0.3 : undefined,
        look: !inFight && isPlayer ? look : undefined,
      });
    }

    // 輪は、ダンサーの足もと（足場の上にいるときは、舞台の床のまま）
    const rx = player ? player.holder.position.x : 0;
    cypher.position.set(rx, 0.03, 0);
    cypherDisc.position.set(rx, 0.025, 0);
    ringMat.opacity = 0.7 + 0.25 * Math.sin(t * 4);

    for (let i = 0; i < MAX; i++) {
      if (sLife[i] <= 0) {
        sPos[i * 3 + 1] = -99;
        continue;
      }
      sLife[i] -= dt * 1.8;
      sVel[i * 3 + 1] -= dt * 0.12;
      sPos[i * 3] += sVel[i * 3];
      sPos[i * 3 + 1] += sVel[i * 3 + 1];
      sPos[i * 3 + 2] += sVel[i * 3 + 2];
    }
    sGeo.attributes.position.needsUpdate = true;
    sGeo.attributes.color.needsUpdate = true;
  }

  /** 対戦のカメラ：ステージ全体が横幅に収まる距離（細い画面ほど遠くなる）。ふたりの真ん中を、ゆるく追う */
  function arenaCamera(engine: Engine, fov: number, aspect: number) {
    const v = engine.view;
    const half = 6.9;
    const dist = Math.max(15, half / (aspect * Math.tan((fov * Math.PI) / 360)));
    const mid = (wx(v.player.x) + wx(v.cpu.x)) / 2;
    const sh = v.shake * 0.04;
    return {
      pos: new THREE.Vector3(mid * 0.3 + (Math.random() - 0.5) * sh, 3.0 + (Math.random() - 0.5) * sh, dist),
      look: new THREE.Vector3(mid * 0.3, 2.1, 0),
    };
  }

  return {
    fx,
    update,
    arenaCamera,
    reset() {
      disposeFig(enemy);
      enemy = null;
      layoutKey = '';
      sLife.fill(0);
    },
  };
}
