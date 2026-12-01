import * as THREE from 'three';
import { narrowStates, wideStates } from './states';
import { createWorld } from './world';
import { bridge, type ArenaHost } from './bridge';
import type { Engine } from '../game/engine';
import { siteChain, type ShowName } from './dancer';

/**
 * サイト全体の 3D の世界を始める。ダンスバトルの会場（舞台・DJ ブース・観客）に、ダンサーが 1 人立っていて、
 * スクロールに合わせてカメラが動き、ダンサーが見せる技が変わる。カーソルには、頭が向き、紙吹雪が散る。
 * 「アリーナに入る」を押すと、同じ世界のまま、カメラが横から見る位置へ動いて、そのまま対戦が始まる。
 * WebGL が使えないときは何もしない（背景の CSS だけになる）。
 */
export function startScene(canvas: HTMLCanvasElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  renderer.setClearColor(0x131212, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  const world = createWorld(scene);

  // ---- アリーナ：エンジンを受け取ると、カメラが対戦の位置へ動いて、エンジンを進め始める ----
  let arenaHost: ArenaHost | null = null;
  let lastEngine: Engine | null = null;
  let arenaT = 0;
  let acc = 0;
  const STEP = 1 / 60;
  const lastArena = { pos: new THREE.Vector3(0, 3, 17), look: new THREE.Vector3(0, 2.1, 0) };
  bridge.enter = (host) => {
    arenaHost = host;
    lastEngine = host.engine;
    world.reset();
    acc = 0;
  };
  bridge.exit = () => {
    arenaHost = null;
  };
  bridge.fx = (e) => world.fx(e);
  bridge.ready = true;

  // ---- 入力：カーソル（なめらかに追う）----
  const pointer = new THREE.Vector2(0, 0);
  const smooth = new THREE.Vector2(0, 0);
  let pointerActive = false;
  window.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    pointerActive = true;
  });
  const leave = () => (pointerActive = false);
  document.documentElement.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') leave();
  });

  // ---- スクロール：data-scene のセクションの中心で、世界の状態を決める ----
  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-scene]'));
  const targetCam = new THREE.Vector3(0, 2.2, 8.4);
  const targetLook = new THREE.Vector3(0, 1.7, 0);
  const driftNow = new THREE.Vector3();
  let targetMove: ShowName | null = null;
  let pendingMove: ShowName | null = null;
  let stableMove: ShowName | null = null;
  let pendingAt = 0;
  let moveInit = false;
  // ダンサーが、いま立っている x と、行く先の x（節ごとに違う）。動きを減らす設定のときは、歩かずに、すぐ移る
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let danceXNow = 0;
  let danceXTarget = 0;
  const camNow = new THREE.Vector3(0, 2.2, 8.4);
  const lookNow = new THREE.Vector3(0, 1.7, 0);
  const drift = new THREE.Vector3();
  let first = true;

  const computeTarget = () => {
    const states = window.innerWidth / window.innerHeight < 0.95 ? narrowStates : wideStates;
    const mid = window.scrollY + window.innerHeight * 0.5;
    const points = sections
      .map((el) => ({ y: el.offsetTop + el.offsetHeight / 2, top: el.offsetTop, h: el.offsetHeight, state: states[el.dataset.scene ?? ''] }))
      .filter((p) => p.state);
    if (!points.length) return;
    let a = points[0];
    let b = points[0];
    if (mid <= points[0].y) a = b = points[0];
    else if (mid >= points[points.length - 1].y) a = b = points[points.length - 1];
    else {
      for (let i = 0; i < points.length - 1; i++) {
        if (mid >= points[i].y && mid <= points[i + 1].y) {
          a = points[i];
          b = points[i + 1];
          break;
        }
      }
    }
    const raw = a === b ? 0 : (mid - a.y) / (b.y - a.y);
    const k = raw * raw * (3 - 2 * raw);
    targetCam.lerpVectors(a.state.cam, b.state.cam, k);
    targetLook.lerpVectors(a.state.look, b.state.look, k);
    // 横長の画面では、画面の「幅」に合わせて（基準 1440×900 = 縦横比 1.6）、カメラの距離を変える：幅が広いほど近づく。
    // こうすると、見える世界の横幅が一定になり、ダンサーの大きさは画面の幅に比例して、左右の位置も、画面の中で同じになる（切れない）
    if (states === wideStates) {
      const dz = THREE.MathUtils.clamp(1.6 / (window.innerWidth / window.innerHeight), 0.6, 1.5);
      targetCam.z *= dz;
    }
    danceXTarget = THREE.MathUtils.lerp(a.state.x, b.state.x, k);
    // 見せる技は、近いほうのセクションのもの
    targetMove = (k < 0.5 ? a : b).state.move;
    // フリーズ（ポーズで止まる技）は、ページの一番下まで来たときだけ。それまでは、となりのセクションの技にする
    if (targetMove === 'freeze') {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 120;
      if (!atEnd) {
        const other = (k < 0.5 ? b : a).state.move;
        targetMove = other === 'freeze' ? null : other;
      }
    }

    // 速くスクロールしても、技が目まぐるしく替わらないように：同じ技を求める状態が少し続いてから、替える
    if (targetMove !== pendingMove) {
      pendingMove = targetMove;
      pendingAt = t;
    }
    if (!moveInit || t - pendingAt > 0.45) {
      stableMove = pendingMove;
      moveInit = true;
    }
    targetMove = stableMove;

    const inside = points.find((p) => mid >= p.top && mid <= p.top + p.h);
    driftNow.set(0, 0, 0);
    if (inside) {
      const p = (mid - inside.top) / inside.h;
      const w = (p - 0.5) * 2 * (1 - Math.pow(Math.abs(p - 0.5) * 2, 4));
      driftNow.set(...inside.state.drift).multiplyScalar(w);
    }
  };

  // ---- ダンサーが見せる技：いまの節の技。連なり（トップロック → 技 → トップロック）は、ダンサー（dancer.ts）が、終わるまで流してから、替える ----
  const showEnv = () => (targetMove ? { move: targetMove, env: 1 } : null);
  // 立ち位置が替わるのも、いまの連なりが終わってから（そのあと、次の節の位置まで走る）
  let latchedX = 0;

  // ---- 大きさ ----
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ---- 描画ループ（タブが隠れているあいだは止める）----
  let last = performance.now();
  let t = 0;
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;

    computeTarget();
    const damp = 1 - Math.exp(-dt * (first ? 60 : 3.2));
    first = false;
    camNow.lerp(targetCam, damp);
    lookNow.lerp(targetLook, damp);
    drift.lerp(driftNow, damp);
    // ダンサーは、次の節の立ち位置まで、走って移る（着いたら、その節の技を見せる）
    if (!(siteChain.key !== null && targetMove !== siteChain.key)) latchedX = danceXTarget;
    const gap = latchedX - danceXNow;
    const walking = !calm && Math.abs(gap) > 0.12;
    if (first) danceXNow = latchedX = danceXTarget;
    else if (calm) danceXNow = latchedX; // 動きを減らす設定：歩かずに、すぐ移る（踊りは続ける）
    else danceXNow += Math.sign(gap) * Math.min(Math.abs(gap), 3.2 * dt);
    smooth.lerp(pointer, 1 - Math.exp(-dt * 8));

    // アリーナへの切り替わり（約 1.1 秒）。入りきってから、エンジンを進める
    arenaT = THREE.MathUtils.clamp(arenaT + (arenaHost ? 1 : -1) * (dt / 1.1), 0, 1);
    if (arenaHost && arenaT > 0.55) {
      acc += dt;
      while (acc >= STEP) {
        arenaHost.tick(STEP);
        acc -= STEP;
      }
    }
    const engine = arenaHost ? arenaHost.engine : arenaT > 0 ? lastEngine : null;
    if (arenaHost) {
      const c = world.arenaCamera(arenaHost.engine, camera.fov, camera.aspect);
      lastArena.pos.copy(c.pos);
      lastArena.look.copy(c.look);
    }

    // ホームのカメラ（カーソルで、ほんの少し動く）と、対戦のカメラを、混ぜる
    const k = arenaT * arenaT * (3 - 2 * arenaT);
    const sitePos = new THREE.Vector3(danceXNow + camNow.x + drift.x + smooth.x * 0.35, camNow.y + drift.y + smooth.y * 0.18, camNow.z + drift.z);
    // 霧は、対戦のカメラが遠い（細い画面）ほど、遠くまで薄くする（そうしないと、ステージ全体が霧にかくれて、暗くなる）
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = THREE.MathUtils.lerp(16, Math.max(16, lastArena.pos.z - 4), k);
      fog.far = THREE.MathUtils.lerp(46, Math.max(46, lastArena.pos.z + 40), k);
    }
    camera.position.lerpVectors(sitePos, lastArena.pos, k);
    const look = new THREE.Vector3().lerpVectors(lookNow.clone().setX(lookNow.x + danceXNow), lastArena.look, k);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    world.update({ engine, arenaT, dt, show: arenaT < 0.4 && !walking ? showEnv() : null, look: smooth, siteX: danceXNow, walk: walking ? Math.sign(gap) : 0, calm });

    renderer.render(scene, camera);
  };
  const start = () => {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : start()));
  start();
}
