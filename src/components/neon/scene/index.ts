import * as THREE from 'three';
import { createGrid } from './grid';
import { createParticles } from './particles';
import { createStickman } from './stickman';
import { narrowStates, wideStates, type SceneState } from './states';
import { createArena3D } from './arena3d';
import { bridge, type ArenaHost } from './bridge';

/**
 * NEON GRID の 3D の舞台を始める。グリッドの床・光の粒・人型キャラを 1 つのシーンに置き、
 * カーソルとスクロールに反応させる。WebGL が使えないときは何もしない（背景の CSS だけになる）。
 */
export function startScene(canvas: HTMLCanvasElement) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  renderer.setClearColor(0x080a10, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  const grid = createGrid();
  scene.add(grid.mesh);

  const particles = createParticles(isCoarse ? 2600 : 6000);
  scene.add(particles.points);

  const man = createStickman();
  scene.add(man.root);

  // ---- アリーナ（ふだんは隠れている。入ると、ホームのキャラと床が消えて、横から見る舞台になる）----
  const arena3d = createArena3D(scene);
  let arenaHost: ArenaHost | null = null;
  let acc = 0;
  const STEP = 1 / 60;
  bridge.enter = (host) => {
    arenaHost = host;
    arena3d.reset();
    acc = 0;
    arena3d.setVisible(true);
    man.root.visible = false;
    grid.mesh.visible = false;
    particles.points.visible = false;
    renderer.setClearColor(0x1c1618, 1);
  };
  bridge.exit = () => {
    arenaHost = null;
    arena3d.setVisible(false);
    man.root.visible = true;
    grid.mesh.visible = true;
    particles.points.visible = true;
    renderer.setClearColor(0x080a10, 1);
  };
  bridge.fx = (e) => arena3d.fx(e);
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

  // ---- スクロール：data-scene のセクションの中心で、舞台の状態を決める ----
  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-scene]'));
  const targetState: SceneState = { cam: new THREE.Vector3(), look: new THREE.Vector3(), charX: 0, charScale: 1, charYaw: 0.32, drift: [0, 0, 0] };
  const driftNow = new THREE.Vector3();
  const current: SceneState = { cam: new THREE.Vector3(0, 1.5, 7), look: new THREE.Vector3(0, 1.1, 0), charX: 0, charScale: 1, charYaw: 0.32, drift: [0, 0, 0] };
  let first = true;
  const drift = new THREE.Vector3();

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
    targetState.cam.lerpVectors(a.state.cam, b.state.cam, k);
    targetState.look.lerpVectors(a.state.look, b.state.look, k);
    targetState.charX = THREE.MathUtils.lerp(a.state.charX, b.state.charX, k);
    targetState.charScale = THREE.MathUtils.lerp(a.state.charScale, b.state.charScale, k);
    targetState.charYaw = THREE.MathUtils.lerp(a.state.charYaw, b.state.charYaw, k);

    // いまいるセクションの中を進むにつれて、カメラがゆっくり動く（端では 0 に戻る）
    const inside = points.find((p) => mid >= p.top && mid <= p.top + p.h);
    driftNow.set(0, 0, 0);
    if (inside) {
      const p = (mid - inside.top) / inside.h;
      const w = (p - 0.5) * 2 * (1 - Math.pow(Math.abs(p - 0.5) * 2, 4));
      driftNow.set(...inside.state.drift).multiplyScalar(w);
    }
  };

  // ---- 大きさ ----
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, isCoarse ? 2 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    particles.material.uniforms.uPixel.value = dpr;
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

    if (arenaHost) {
      // 固定刻み（60 回/秒）でエンジンを進めてから、見た目に反映する
      acc += dt;
      while (acc >= STEP) {
        arenaHost.tick(STEP);
        acc -= STEP;
      }
      arena3d.update(arenaHost.engine, camera, t, dt, camera.aspect);
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
      return;
    }
    computeTarget();
    const damp = 1 - Math.exp(-dt * (first ? 60 : 3.2));
    first = false;
    current.cam.lerp(targetState.cam, damp);
    current.look.lerp(targetState.look, damp);
    current.charX += (targetState.charX - current.charX) * damp;
    current.charScale += (targetState.charScale - current.charScale) * damp;
    current.charYaw += (targetState.charYaw - current.charYaw) * damp;
    drift.lerp(driftNow, damp);

    smooth.lerp(pointer, 1 - Math.exp(-dt * 8));

    man.root.position.x = current.charX;
    man.root.scale.setScalar(current.charScale);
    man.update(t, dt, smooth, current.charYaw + drift.x * 0.25);

    // カーソルで、カメラがほんの少し動く（奥行きが出る）
    camera.position.set(current.cam.x + drift.x + smooth.x * 0.35, current.cam.y + drift.y + smooth.y * 0.18, current.cam.z + drift.z);
    camera.lookAt(current.look);
    camera.updateMatrixWorld();

    grid.material.uniforms.uTime.value = t;
    particles.material.uniforms.uTime.value = t;
    particles.update(camera, smooth, pointerActive, dt);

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
