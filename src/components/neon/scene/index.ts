import { installPs2Look, ps2 } from './ps2';
import * as THREE from 'three';
import { createParticles } from './particles';
import { narrowStates, wideStates } from './states';
import { createArena3D } from './arena3d';
import { bridge, type ArenaHost } from './bridge';
import type { Engine, MoveName } from '../arena/engine';

/**
 * サイト全体の 3D の世界を始める。ダンスバトルの会場（舞台・DJ ブース・観客）に、ダンサーが 1 人立っていて、
 * スクロールに合わせてカメラが動き、ダンサーが見せる技が変わる。カーソルには、頭が向き、紙吹雪が散る。
 * 「アリーナに入る」を押すと、同じ世界のまま、カメラが横から見る位置へ動いて、そのまま対戦が始まる。
 * WebGL が使えないときは何もしない（背景の CSS だけになる）。
 */
export function startScene(canvas: HTMLCanvasElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  installPs2Look();
  renderer.setClearColor(0x1c1618, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  const world = createArena3D(scene);
  const particles = createParticles(isCoarse ? 160 : 340);
  scene.add(particles.points);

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
  let targetMove: MoveName | null = null;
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
    // 見せる技は、近いほうのセクションのもの
    targetMove = (k < 0.5 ? a : b).state.move;

    const inside = points.find((p) => mid >= p.top && mid <= p.top + p.h);
    driftNow.set(0, 0, 0);
    if (inside) {
      const p = (mid - inside.top) / inside.h;
      const w = (p - 0.5) * 2 * (1 - Math.pow(Math.abs(p - 0.5) * 2, 4));
      driftNow.set(...inside.state.drift).multiplyScalar(w);
    }
  };

  // ---- ダンサーが技を見せる周期：構え → 技（約 3 秒）→ 構え。技が替わるのは、構えに戻ったとき ----
  let shownMove: MoveName | null = null;
  let env = 0;
  const showEnv = (t: number, dt: number) => {
    const phase = t % 6.5;
    let want = phase < 0.7 ? phase / 0.7 : phase < 3.7 ? 1 : phase < 4.4 ? 1 - (phase - 3.7) / 0.7 : 0;
    if (!targetMove || (shownMove !== targetMove && env > 0.02)) want = 0;
    env += (want - env) * (1 - Math.exp(-dt * 12));
    if (env < 0.02 && shownMove !== targetMove) shownMove = targetMove;
    return shownMove && env > 0.001 ? { move: shownMove, env } : null;
  };

  // ---- 大きさ ----
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // 低い解像度で描く（1 ドット = 約 3〜4 ピクセル）
    ps2.pixel = isCoarse ? 2.6 : 3.4;
    const dpr = 1 / ps2.pixel;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    ps2.res.value.set(Math.round(w * dpr), Math.round(h * dpr));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    particles.material.uniforms.uPixel.value = Math.max(dpr * 1.3, 0.4);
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
    const sitePos = new THREE.Vector3(camNow.x + drift.x + smooth.x * 0.35, camNow.y + drift.y + smooth.y * 0.18, camNow.z + drift.z);
    camera.position.lerpVectors(sitePos, lastArena.pos, k);
    const look = new THREE.Vector3().lerpVectors(lookNow, lastArena.look, k);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    world.update({ engine, arenaT, t, dt, show: arenaT < 0.4 ? showEnv(t, dt) : null, look: smooth });

    particles.points.visible = arenaT < 0.95;
    particles.material.uniforms.uTime.value = t;
    if (particles.points.visible) particles.update(camera, smooth, pointerActive && arenaT < 0.3, dt);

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
