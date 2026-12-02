import * as THREE from 'three';
import { STAGE, type Engine, type Fighter, type Fx, type Platform } from '../game/engine';
import { createDancer, loadDancer, modelReady, newPoseMemory, poseDancer, type Dancer, type ModelName, type PoseMemory, type ShowMove } from './dancer';

/**
 * サイト全体で共通の 3D の世界。暗い、静かなスタジオに、ダンサーが 1 人立つ：
 * ホームでは、スクロールに合わせて、立ち位置と見せる技が変わる。「アリーナに入る」と、カメラが横から見る位置へ動いて、
 * そのまま同じ世界・同じダンサーで、対戦が始まる（足場は、ラウンドごとに作り直す）。
 * 論理座標（エンジン）→ ワールド座標の変換は K 倍。
 */
const K = 0.0909;
export const wx = (x: number) => (x - 120) * K;
export const wy = (y: number) => (STAGE.y - y) * K;
/** 骨組みの、回転の中心の高さ */
const MID = 0.95;
/** 見た目の大きさ（当たり判定はそのまま。技の形が見えるよう、少し大きく） */
const SHOW = 1.18;
const FLOOR_Y = -3;

/** ラウンドごとの敵のダンサー（オリジナルのキャラ） */
const ENEMY_MODELS: ModelName[] = ['kai', 'rex', 'mona', 'dex'];

interface Fig {
  holder: THREE.Group;
  dancer: Dancer | null;
  model: ModelName;
  mem: PoseMemory;
  round: number;
}

/** 床にしく、ごくうすい光だまり（放射状のグラデーション） */
function poolTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(140,191,155,0.16)');
  grad.addColorStop(0.55, 'rgba(140,191,155,0.04)');
  grad.addColorStop(1, 'rgba(140,191,155,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(scene: THREE.Scene) {
  scene.fog = new THREE.Fog(0x131212, 16, 46);

  // ---- 光：あたたかい主光、うしろからの、うすいオレンジの縁取り、弱い環境光 ----
  scene.add(new THREE.HemisphereLight(0xf1ece3, 0x2a2622, 0.95));
  const key = new THREE.DirectionalLight(0xffe9d2, 2.6);
  key.position.set(-4, 8, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8cbf9b, 2.4);
  rim.position.set(5, 4, -6);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xb8a99a, 0.5);
  fill.position.set(6, 2, 6);
  scene.add(fill);

  const group = new THREE.Group();
  scene.add(group);

  // ---- 舞台（壇）と、足場 ----
  const stage = new THREE.Group();
  group.add(stage);
  let stageDispose: (() => void)[] = [];
  const topMat = new THREE.MeshStandardMaterial({ color: '#2b2825', roughness: 0.9 });
  const sideMat = new THREE.MeshStandardMaterial({ color: '#1a1816', roughness: 0.95 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#8cbf9b' });
  const slab = (x0: number, x1: number, top: number, thick: number, depth: number) => {
    const w = (x1 - x0) * K;
    const geo = new THREE.BoxGeometry(w, thick, depth);
    // 面の順番：+x, -x, +y(上), -y, +z(手前), -z
    const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    mesh.position.set(wx((x0 + x1) / 2), top - thick / 2, 0);
    // 手前の縁に、細い差し色の線
    const lineGeo = new THREE.BoxGeometry(w + 0.01, 0.025, 0.02);
    const line = new THREE.Mesh(lineGeo, edgeMat);
    line.position.set(0, thick / 2 - 0.012, depth / 2 + 0.005);
    mesh.add(line);
    stageDispose.push(() => {
      geo.dispose();
      lineGeo.dispose();
    });
    stage.add(mesh);
  };
  let layoutKey = '';
  function setLayout(plats: Platform[]) {
    const key = plats.map((p) => `${p.x0},${p.x1},${p.y}`).join('|');
    if (key === layoutKey) return;
    layoutKey = key;
    stage.clear();
    stageDispose.forEach((d) => d());
    stageDispose = [];
    slab(STAGE.x0, STAGE.x1, wy(STAGE.y), -FLOOR_Y, 4.2);
    for (const p of plats) slab(p.x0, p.x1, wy(p.y), 0.3, 1.8);
  }

  // 舞台の奥へ広がる、うすい光だまり（ホームのダンサーを、背景から浮かせる）
  const poolTex = poolTexture();
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, fog: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.012, 0);
  group.add(pool);

  // ---- 選手 ----
  const makeFig = (face: number, round: number, model: ModelName = 'hero'): Fig => {
    const holder = new THREE.Group();
    holder.visible = false; // モデルが読み込めるまでは、見せない
    group.add(holder);
    const fig: Fig = { holder, dancer: null, model, mem: newPoseMemory(face), round };
    attachDancer(fig);
    return fig;
  };
  const attachDancer = (fig: Fig) => {
    if (fig.dancer || !modelReady(fig.model)) return;
    const d = createDancer(fig.model);
    if (!d) return;
    d.root.position.y = -MID;
    fig.holder.add(d.root);
    fig.dancer = d;
  };
  for (const m of ['hero', ...ENEMY_MODELS] as ModelName[]) loadDancer(m).catch(() => {});
  let player: Fig | null = null;
  let enemy: Fig | null = null;
  const disposeFig = (f: Fig | null) => {
    if (!f) return;
    group.remove(f.holder);
    f.dancer?.dispose();
  };

  // ---- 足もとの、うすい影 ----
  const discMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 40), discMat);
  shadow.rotation.x = -Math.PI / 2;
  group.add(shadow);

  // ---- ラジオ（ブームボックス）：部屋の左手前に置く。ゲーム中は、叩くたびに、スピーカーが脈打つ ----
  const radio = new THREE.Group();
  const radioDispose: (() => void)[] = [];
  // キャラと同じ、ドット絵のざらつき（小さなキャンバスを、補間なし）で塗った、四角い部品だけでつくる
  const rm = (color: string, rough = 0.9) => {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d')!;
    const base = new THREE.Color(color);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        g.fillStyle = '#' + base.clone().multiplyScalar(0.92 + ((x * 7 + y * 13) % 5) * 0.035).getHexString();
        g.fillRect(x, y, 1, 1);
      }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0 });
    radioDispose.push(() => (m.dispose(), tex.dispose()));
    return m;
  };
  const shellMat = rm('#2d2a26');
  const trimMat = rm('#b8a99a');
  const coneMat = rm('#141211');
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x8cbf9b });
  radioDispose.push(() => glowMat.dispose());
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    radioDispose.push(() => geo.dispose());
    radio.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => part(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  box(1.5, 0.78, 0.46, shellMat, 0, 0, 0);
  // 持ち手（ブロックの持ち手）
  box(1.0, 0.09, 0.1, trimMat, 0, 0.5, 0);
  box(0.09, 0.2, 0.1, trimMat, -0.5, 0.42, 0);
  box(0.09, 0.2, 0.1, trimMat, 0.5, 0.42, 0);
  // スピーカー（左右）：四角いわく・四角いコーン・まん中の四角
  const speakers: THREE.Mesh[] = [];
  for (const x of [-0.46, 0.46]) {
    box(0.5, 0.5, 0.04, trimMat, x, -0.02, 0.235);
    const cone = box(0.4, 0.4, 0.05, coneMat, x, -0.02, 0.255);
    const dust = box(0.14, 0.14, 0.06, trimMat, x, -0.02, 0.275);
    speakers.push(cone, dust);
  }
  // 真ん中：周波数の窓（光る）と、四角いつまみ
  box(0.3, 0.1, 0.02, glowMat, 0, 0.2, 0.235);
  for (const x of [-0.1, 0.1]) box(0.09, 0.09, 0.05, trimMat, x, -0.14, 0.24);
  // アンテナ（細い四角い棒）
  const ant = box(0.04, 0.9, 0.04, trimMat, 0.55, 0.78, -0.1);
  ant.rotation.z = -0.5;
  const RADIO = 0.55; // 小さめ（ダンサーの腰より低い）
  radio.position.set(-2.4, 0.39 * RADIO, -1.1);
  radio.rotation.y = 0.45;
  radio.scale.setScalar(RADIO);
  group.add(radio);
  // 足もとの影と同じ、うすい丸い影（ラジオの下に、横に長く）
  const radioShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
  radioDispose.push(() => radioShadowMat.dispose());
  const radioShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 32), radioShadowMat);
  radioShadow.rotation.x = -Math.PI / 2;
  radioShadow.rotation.z = radio.rotation.y; // ラジオの向きに合わせる
  radioShadow.scale.set(0.78, 0.46, 1);
  radioShadow.position.set(radio.position.x, 0.02, radio.position.z);
  group.add(radioShadow);

  // ---- ラジオから、音符がふわっと出て、ゆっくり消える（ドット絵の音符）----
  const noteArt = [
    ['...####.', '...#..##', '...#....', '...#....', '...#....', '..##....', '.###....', '.###....', '..#.....'],
    ['..######', '..#....#', '..#....#', '..#....#', '.##...##', '###..###', '###..##.', '.#...#..'],
  ];
  const noteTex = noteArt.map((rows) => {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 10;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8cbf9b';
    rows.forEach((r, y) => [...r].forEach((ch, x) => ch === '#' && g.fillRect(x, y, 1, 1)));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  });
  const NOTE_LIFE = 4.5;
  const notes = Array.from({ length: 4 }, (_, i) => {
    const mat = new THREE.SpriteMaterial({ map: noteTex[i % 2], transparent: true, opacity: 0, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.2, 0.25, 1);
    sp.visible = false;
    group.add(sp);
    return { sp, mat, age: NOTE_LIFE + i, sway: 0, vx: 0, x0: 0 };
  });
  let noteClock = 0;
  const radioPos = new THREE.Vector3(-2.4, 0.5, -1.05);
  function updateNotes(dt: number) {
    noteClock += dt;
    if (noteClock > 1.5) {
      noteClock = 0;
      const n = notes.find((q) => q.age >= NOTE_LIFE);
      if (n) {
        n.age = 0;
        n.x0 = radioPos.x + (Math.random() - 0.5) * 0.5;
        n.sway = Math.random() * 6;
        n.vx = (Math.random() - 0.5) * 0.12;
        n.mat.map = noteTex[Math.random() < 0.5 ? 0 : 1];
      }
    }
    for (const n of notes) {
      if (n.age >= NOTE_LIFE) {
        n.sp.visible = false;
        continue;
      }
      n.age += dt;
      const k = n.age / NOTE_LIFE;
      n.sp.visible = true;
      n.sp.position.set(n.x0 + n.vx * n.age + Math.sin(n.sway + n.age * 1.6) * 0.12, radioPos.y + n.age * 0.32, radioPos.z);
      n.mat.opacity = Math.min(1, k * 8) * Math.pow(1 - k, 1.4) * 0.9;
    }
  }

  // ---- 当たりの火花 ----
  const MAX = 120;
  const sPos = new Float32Array(MAX * 3);
  const sVel = new Float32Array(MAX * 3);
  const sLife = new Float32Array(MAX);
  const sCol = new Float32Array(MAX * 3);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false }));
  sparks.frustumCulled = false;
  group.add(sparks);
  let sNext = 0;
  const tmpC = new THREE.Color();
  const palette = ['#8cbf9b', '#f1ece3', '#b8a99a'];
  function fx(e: Fx) {
    const n = e.type === 'ko' ? 36 : e.strong ? 16 : 9;
    for (let i = 0; i < n; i++) {
      const k = sNext++ % MAX;
      const a = Math.random() * Math.PI * 2;
      const s = (0.04 + Math.random() * 0.11) * (e.type === 'ko' ? 1.6 : 1);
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
    color: '#8cbf9b', kbMul: 1, dmgMul: 1, flash: 0, ai: null,
  };

  const ease = (x: number) => x * x * (3 - 2 * x);

  interface UpdateParams {
    engine: Engine | null;
    /** 0 = ホーム、1 = 対戦のカメラ */
    arenaT: number;
    dt: number;
    show: ShowMove | null;
    look: THREE.Vector2;
    /** ホームでの、ダンサーの立っている x と、歩いている向き（-1 / 0 / 1）。動きを減らす設定のとき calm */
    siteX?: number;
    walk?: number;
    calm?: boolean;
    /** ラジオの脈打ち（0〜1） */
    pulse?: number;
    /** リズムゲーム中（ミスで、ダンサーが転ぶ） */
    rhythm?: boolean;
  }

  function update({ engine, arenaT, dt, show, look, siteX = 0, walk = 0, calm = false, pulse = 0, rhythm = false }: UpdateParams) {
    for (const sp of speakers) sp.scale.setScalar(1 + pulse * 0.16);
    updateNotes(dt);
    radio.scale.setScalar(RADIO * (1 + pulse * 0.03));
    const v = engine?.view ?? null;
    setLayout(v ? v.plats : []);

    if (!player) player = makeFig(1, -1);
    const inFight = !!v && arenaT > 0.4;
    if (v && arenaT > 0.6) {
      if (!enemy || enemy.round !== v.round) {
        disposeFig(enemy);
        enemy = makeFig(-1, v.round, ENEMY_MODELS[Math.min(v.round, ENEMY_MODELS.length - 1)]);
      }
    } else if (enemy) {
      disposeFig(enemy);
      enemy = null;
    }

    const celebrate = !!v && (v.phase === 'won' || v.phase === 'clear') && !v.player.out;
    const k = ease(Math.min(1, Math.max(0, arenaT)));
    if (walk) {
      siteFighter.vx = walk * 2;
      siteFighter.face = walk > 0 ? 1 : -1;
    } else siteFighter.vx = 0;
    const list: [Fig, Fighter, boolean][] = [[player, inFight && v ? v.player : siteFighter, true]];
    if (enemy && v) list.push([enemy, v.cpu, false]);
    for (const [fig, f, isPlayer] of list) {
      attachDancer(fig);
      const alive = !f.out && f.respawn <= 0;
      const blink = f.invuln > 0 && !!v && Math.floor(v.frame / 4) % 2 === 0;
      const px = isPlayer ? THREE.MathUtils.lerp(siteX, wx(f.x), k) : wx(f.x);
      fig.holder.visible = !!fig.dancer && alive && !blink;
      fig.holder.scale.setScalar(f.scale * SHOW);
      fig.holder.position.set(px, wy(f.y) + MID * f.scale * SHOW, 0);
      if (fig.dancer) {
        poseDancer(fig.dancer, fig.holder, f, dt, fig.mem, {
          celebrate: celebrate && isPlayer,
          show: !inFight && isPlayer ? show : null,
          yaw: !inFight && isPlayer ? (walk ? walk * 1.45 : 0.3) : undefined,
          calm: !inFight && isPlayer && calm,
          look: !inFight && isPlayer ? look : undefined,
          game: inFight,
          rhythm: !inFight && isPlayer && rhythm,
        });
      }
    }

    shadow.position.set(player ? player.holder.position.x : 0, 0.02, 0);
    pool.position.x = player ? player.holder.position.x : 0;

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

  /** 対戦のカメラ：ステージ全体が横幅に収まる距離。ふたりの真ん中を、ゆるく追う */
  function arenaCamera(engine: Engine, fov: number, aspect: number) {
    const v = engine.view;
    // ステージの半分の幅（6.9）に、まわりの余白をつけて、細い画面（スマホ）でも、ステージ全体が、両はしまで見えるようにする
    const half = aspect < 1 ? 8.3 : 6.9;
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
    dispose() {
      disposeFig(player);
      disposeFig(enemy);
      stageDispose.forEach((d) => d());
      radioDispose.forEach((d) => d());
      notes.forEach((n) => (group.remove(n.sp), n.mat.dispose()));
      noteTex.forEach((t) => t.dispose());
      poolTex.dispose();
    },
  };
}
