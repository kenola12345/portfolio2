import * as THREE from 'three';
import { STAGE, type Engine, type Fx, type Platform } from '../arena/engine';
import { poseFighter, newPoseMemory, type PoseMemory } from './fighterPose';
import { createPolyRig, type Outfit } from './polyRig';
import { createVenue, BPM, FLOOR_Y } from './venue';
import type { Rig } from './stickman';

/**
 * アリーナの 3D の見た目：ダンスバトルの舞台（木の床の壇・足場になるケース）、奥の DJ ブース、観客、
 * 2 人のローポリの選手、当たりの火花、横から見るカメラ。
 * 論理座標（エンジン）→ ワールド座標の変換は K 倍。足場の形は、ラウンドごとに作り直す。
 */
const K = 0.0909;
export const wx = (x: number) => (x - 120) * K;
export const wy = (y: number) => (STAGE.y - y) * K;
/** 選手の骨組みの、回転の中心の高さ */
const MID = 0.95;
/** 見た目の大きさ（当たり判定はそのまま。小さい画面でも、技の形が見えるように、少し大きく） */
const SHOW = 1.3;

const PLAYER: Outfit = { skin: '#e7b48f', hair: '#2a1f1a', top: '#b9c2c9', pants: '#3a5fb0', shoes: '#e9e4d8', accent: '#3fb8af', cap: true };
const ENEMIES: Outfit[] = [
  { skin: '#d9a07a', hair: '#15110f', top: '#c8352f', pants: '#c8352f', shoes: '#e9e4d8', accent: '#e9edf2', shades: true },
  { skin: '#e7b48f', hair: '#3a2a1f', top: '#e9edf2', pants: '#2c3f8f', shoes: '#e9e4d8', accent: '#2c3f8f', cap: true },
  { skin: '#b9825a', hair: '#0c0a09', top: '#6a4bd1', pants: '#2b2250', shoes: '#f2b134', accent: '#f2b134', shades: true },
  { skin: '#8a5a3a', hair: '#0c0a09', top: '#f2b134', pants: '#1d1b22', shoes: '#ff2e63', accent: '#ff2e63', cap: true, shades: true },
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
  group.visible = false;
  scene.add(group);

  // ---- 舞台（壇）と、足場（ケース） ----
  const stage = new THREE.Group();
  group.add(stage);
  let stageDispose: (() => void)[] = [];
  const woodTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c98a4e';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(60,30,10,${0.05 + ((i * 7) % 5) / 40})`;
      g.fillRect(0, (i * 256) / 6, 256, 256 / 6);
      g.fillStyle = 'rgba(50,25,8,0.55)';
      g.fillRect(0, (i * 256) / 6, 256, 3);
      g.fillRect((i * 97) % 256, (i * 256) / 6, 3, 256 / 6);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const darkWood = new THREE.MeshLambertMaterial({ color: '#4a2f1c', flatShading: true });
  const caseMat = new THREE.MeshLambertMaterial({ color: '#2b2528', flatShading: true });
  const trimOutline = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });

  const slab = (x0: number, x1: number, top: number, thick: number, depth: number, color: string, isCase: boolean) => {
    const w = (x1 - x0) * K;
    const geo = new THREE.BoxGeometry(w, thick, depth);
    const topMat = new THREE.MeshLambertMaterial({ map: woodTex, flatShading: true });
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

  const camTarget = new THREE.Vector3(0, 2.3, 0);

  function update(engine: Engine, camera: THREE.PerspectiveCamera, t: number, dt: number, aspect: number) {
    const v = engine.view;
    setLayout(v.plats, v.accent);
    venue.update(t);
    const beat = (t * BPM) / 60;

    if (!player) player = makeFig(PLAYER, 1, -1);
    if (!enemy || enemy.round !== v.round) {
      disposeFig(enemy);
      enemy = makeFig(ENEMIES[Math.min(v.round, ENEMIES.length - 1)], -1, v.round);
    }
    const halfStage = ((STAGE.x1 - STAGE.x0) / 2) * K;
    const celebrate = v.phase === 'won' || v.phase === 'clear';
    for (const [fig, f, isPlayer] of [
      [player, v.player, true],
      [enemy, v.cpu, false],
    ] as const) {
      const alive = !f.out && f.respawn <= 0;
      const blink = f.invuln > 0 && Math.floor(v.frame / 4) % 2 === 0;
      const px = wx(f.x);
      const py = wy(f.y);
      // 壇の外へ落ちて、床より下に行ったら、見えなくする
      const gone = py < FLOOR_Y + 0.2 && Math.abs(px) > halfStage + 0.2;
      fig.holder.visible = alive && !blink && !gone;
      fig.holder.scale.setScalar(f.scale * SHOW);
      fig.holder.position.set(px, py + MID * f.scale * SHOW, 0);
      poseFighter(fig.rig, fig.holder, f, t, dt, fig.mem, beat, celebrate && (isPlayer ? !v.player.out : false));
    }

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

    // カメラ：ステージ全体が横幅に収まる距離（細い画面ほど遠くなる）
    const half = 6.9;
    const dist = Math.max(15, half / (aspect * Math.tan((camera.fov * Math.PI) / 360)));
    const mid = (wx(v.player.x) + wx(v.cpu.x)) / 2;
    camTarget.set(mid * 0.3, 2.1, 0);
    const sh = v.shake * 0.04;
    camera.position.set(camTarget.x + (Math.random() - 0.5) * sh, 3.0 + (Math.random() - 0.5) * sh, dist);
    camera.lookAt(camTarget);
  }

  return {
    group,
    venueGroup: venue.group,
    setVisible(on: boolean) {
      group.visible = on;
      venue.group.visible = on;
    },
    fx,
    update,
    reset() {
      disposeFig(player);
      disposeFig(enemy);
      player = null;
      enemy = null;
      layoutKey = '';
      sLife.fill(0);
    },
  };
}
