import { crisp } from './ps2';
import * as THREE from 'three';
import { createPolyRig, type Outfit, type Rig } from './polyRig';
import { poseCrowd } from './crowdPose';

/**
 * アリーナの会場：ダンスバトルの舞台（Floor Kids のような、木の床・倉庫の壁・吊りランプ・観客）と、
 * 奥の DJ ブース（ターンテーブル・スピーカー）。拍（beat）に合わせて、観客・DJ・スピーカー・ランプが弾む。
 * すべて、フラットシェーディングのローポリで作る。
 */
export const BPM = 98;
/** 舞台（ダンスフロア）の上面を y = 0 とする。観客のいる床は、その下 */
export const FLOOR_Y = -3;

/** コンクリート（細かい粒・しみ・ひび）。観客のいる床や、舞台の面に使う */
export function concreteTexture(base = '#4a4b43', size = 512, lines = false) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '255,255,240'},${0.03 + rnd() * 0.05})`;
    g.beginPath();
    g.arc(rnd() * size, rnd() * size, 20 + rnd() * 70, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < size * 6; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '255,255,255'},${0.05 + rnd() * 0.12})`;
    g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    let x = rnd() * size;
    let y = rnd() * size;
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (rnd() - 0.5) * 60;
      y += (rnd() - 0.2) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  if (lines) {
    // コートの白線
    g.strokeStyle = 'rgba(235,235,215,0.55)';
    g.lineWidth = 5;
    g.strokeRect(size * 0.06, size * 0.06, size * 0.88, size * 0.88);
  }
  const tex = crisp(new THREE.CanvasTexture(c));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 壁：汚れたコンクリートに、グラフィティの看板（文字は、このサイトのオリジナル） */
function wallTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d')!;
  const paint = () => {
  g.fillStyle = '#3a3835';
  g.fillRect(0, 0, 2048, 512);
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '255,255,255'},${0.04 + rnd() * 0.08})`;
    g.fillRect(rnd() * 2048, rnd() * 512, 2 + rnd() * 4, 2 + rnd() * 4);
  }
  // 下のほうの汚れ
  const grad = g.createLinearGradient(0, 330, 0, 512);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 330, 2048, 182);
  // 看板（布の横断幕）
  const banners: [number, string, string, string][] = [
    [140, '#e8742a', 'BREAK NIGHT', '#14110f'],
    [760, '#3d9f6a', 'CYPHER', '#f4f1ea'],
    [1300, '#c9473a', 'ALL STYLES', '#f4f1ea'],
    [1760, '#5b8def', 'KO CREW', '#f4f1ea'],
  ];
  for (const [x, color, text, ink] of banners) {
    g.fillStyle = color;
    g.fillRect(x, 120, 440, 150);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(x, 255, 440, 15);
    g.fillStyle = ink;
    g.font = "900 78px 'Permanent Marker', 'Bungee', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + 220, 195, 410);
  }
  // スプレーの落書き
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 8;
  g.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    const sx = 40 + i * 200;
    g.moveTo(sx, 350 + rnd() * 100);
    g.bezierCurveTo(sx + 50, 300, sx + 90, 420, sx + 140, 360);
    g.stroke();
  }
  };
  paint();
  const tex = crisp(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  // 手書き風の文字は、フォントが読み込まれてから描き直す
  void document.fonts.load("78px 'Permanent Marker'").then(() => {
    paint();
    tex.needsUpdate = true;
  });
  return tex;
}

const crowdOutfits: Outfit[] = [
  { skin: '#e7b48f', hair: '#2a1f1a', top: '#b8423a', pants: '#2c3555', shoes: '#2a2a2e', accent: '#f2b134', shades: true },
  { skin: '#b9825a', hair: '#15110f', top: '#e9edf2', pants: '#3d3a44', shoes: '#c9c2b6', accent: '#5b8def', cap: true },
  { skin: '#f0c9a6', hair: '#6b3b1f', top: '#3fb8af', pants: '#26303a', shoes: '#e9e4d8', accent: '#ff5c93' },
  { skin: '#8a5a3a', hair: '#0c0a09', top: '#f2b134', pants: '#2b2250', shoes: '#2a2a2e', accent: '#1d1b22', cap: true },
  { skin: '#e7b48f', hair: '#c9a24a', top: '#7157ff', pants: '#4a4244', shoes: '#e9e4d8', accent: '#ff5c93' },
  { skin: '#d9a07a', hair: '#1a1210', top: '#d9d4c7', pants: '#a55b3a', shoes: '#2a2a2e', accent: '#3fb8af', shades: true },
];

export function createVenue(scene: THREE.Scene) {
  const group = new THREE.Group();

  scene.add(group);
  scene.fog = new THREE.Fog(0x120f10, 22, 60);
  const disposables: { dispose: () => void }[] = [];
  const lambert = (color: string | number, extra: THREE.MeshLambertMaterialParameters = {}) => {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: false, ...extra });
    disposables.push(m);
    return m;
  };
  const basic = (color: string | number, extra: THREE.MeshBasicMaterialParameters = {}) => {
    const m = new THREE.MeshBasicMaterial({ color, ...extra });
    disposables.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // ---- 明かり ----
  const ambient = new THREE.AmbientLight(0xcfd6ff, 0.62);
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.3);
  sun.position.set(-6, 12, 9);
  const pinkLight = new THREE.PointLight(0xff7a2e, 40, 22, 1.6);
  pinkLight.position.set(-6, 3, 3);
  const tealLight = new THREE.PointLight(0x3be07a, 40, 22, 1.6);
  tealLight.position.set(6, 3, 3);
  group.add(ambient, sun, pinkLight, tealLight);

  // ---- 壁・天井・床 ----
  const wallTex = wallTexture();
  disposables.push(wallTex);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(70, 17.5), lambert(0xffffff, { map: wallTex }));
  wall.position.set(0, 5.4, -10);
  group.add(wall);
  const floorTex = concreteTexture('#43443c', 128, false);
  floorTex.repeat.set(10, 4);
  disposables.push(floorTex);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 28), lambert(0xffffff, { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, -3);
  group.add(floor);
  // 天井の梁
  const beamMat = lambert('#2a2224');
  for (let i = 0; i < 5; i++) box(70, 0.6, 0.7, beamMat, 0, 11.5, -8 + i * 3.4);

  // ---- 吊りランプ ----
  const lampGlow = basic('#ffd9a0');
  const cordMat = basic('#111111');
  const shadeMat = lambert('#1b1718', { side: THREE.DoubleSide });
  const beamLight = basic('#ffd9a0', { transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const lamps: THREE.Group[] = [];
  for (const x of [-12, -4, 4, 12]) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 11.2, -5);
    const cord = box(0.05, 2.2, 0.05, cordMat, 0, -1.1, 0, lamp);
    void cord;
    const shadeGeo = new THREE.CylinderGeometry(0.4, 1.3, 0.8, 8, 1, true);
    disposables.push(shadeGeo);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.y = -2.6;
    lamp.add(shade);
    const bulbGeo = new THREE.CircleGeometry(1.2, 8);
    disposables.push(bulbGeo);
    const bulb = new THREE.Mesh(bulbGeo, lampGlow);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.y = -3.0;
    lamp.add(bulb);
    const coneGeo = new THREE.CylinderGeometry(1.2, 4.2, 9, 8, 1, true);
    disposables.push(coneGeo);
    const cone = new THREE.Mesh(coneGeo, beamLight);
    cone.position.y = -7.4;
    lamp.add(cone);
    group.add(lamp);
    lamps.push(lamp);
  }

  // ---- DJ ブース（奥の壇の上） ----
  const riserMat = lambert('#3a2a22');
  box(30, FLOOR_Y * -1 + 1.1, 3.4, riserMat, 0, (FLOOR_Y + 1.1) / 2, -6.2);
  const topMat = lambert('#5a4034');
  box(30, 0.12, 3.5, topMat, 0, 1.1, -6.2);
  // 机
  const deskMat = lambert('#8a8f96');
  const deskFront = lambert('#d8d2c6');
  box(7.4, 0.18, 1.7, deskMat, 0, 2.0, -6.3);
  box(7.4, 0.8, 1.5, deskFront, 0, 1.5, -6.2);
  // ターンテーブル
  const platterMat = lambert('#17161a');
  const labelColors = ['#ff5c93', '#3fb8af'];
  const decks: THREE.Group[] = [];
  [-2.3, 2.3].forEach((x, i) => {
    const deck = new THREE.Group();
    deck.position.set(x, 2.16, -6.3);
    const bodyGeo = new THREE.BoxGeometry(2.3, 0.14, 1.5);
    disposables.push(bodyGeo);
    deck.add(new THREE.Mesh(bodyGeo, lambert('#2a2a30')));
    const discGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14);
    const labelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.075, 8);
    disposables.push(discGeo, labelGeo);
    const disc = new THREE.Mesh(discGeo, platterMat);
    disc.position.y = 0.1;
    const label = new THREE.Mesh(labelGeo, basic(labelColors[i]));
    disc.add(label);
    deck.add(disc);
    decks.push(deck);
    deck.userData.disc = disc;
    group.add(deck);
  });
  box(1.2, 0.18, 1.4, lambert('#1b1b1f'), 0, 2.18, -6.3);
  // スピーカー（左右）
  const spkMat = lambert('#a9733f');
  const woofMat = lambert('#141315');
  const woofers: THREE.Mesh[] = [];
  for (const x of [-6.8, 6.8]) {
    box(2.2, 3.2, 1.6, spkMat, x, 2.7, -5.2);
    for (const y of [1.9, 3.3]) {
      const geo = new THREE.CylinderGeometry(0.62, 0.62, 0.22, 10);
      disposables.push(geo);
      const w = new THREE.Mesh(geo, woofMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(x, y + 0.2, -4.35);
      group.add(w);
      woofers.push(w);
    }
  }
  // DJ
  const dj = createPolyRig({ skin: '#c98f68', hair: '#1a1210', top: '#5a3fa0', pants: '#352a66', shoes: '#e9e4d8', accent: '#e9edf2' });
  dj.root.position.set(0, 1.12, -6.95);
  dj.root.scale.setScalar(1.3);
  dj.root.rotation.y = 0;
  group.add(dj.root);
  // 看板
  const signMat = basic('#ff5c93');
  box(5.4, 0.5, 0.1, signMat, 0, 5.3, -9.9);

  // ---- 観客（床の上、舞台の左右） ----
  const crowd: { rig: Rig; seed: number }[] = [];
  const cols = [10.2, 11.7, 13.2, 14.7];
  const rows = [0.2, -1.3, -2.8];
  let n = 0;
  for (const side of [-1, 1]) {
    cols.forEach((cx, ci) => {
      rows.forEach((rz, ri) => {
        if ((ci + ri + (side > 0 ? 1 : 0)) % 3 === 2) return;
        const rig = createPolyRig(crowdOutfits[n % crowdOutfits.length]);
        rig.root.position.set(side * (cx + (ri % 2) * 0.5), FLOOR_Y, rz);
        rig.root.rotation.y = side > 0 ? -0.9 : 0.9;
        const s = 0.95 + ((n * 7) % 5) * 0.04;
        rig.root.scale.setScalar(s);
        group.add(rig.root);
        crowd.push({ rig, seed: n });
        n++;
      });
    });
  }

  const tmp = new THREE.Color();
  function update(t: number) {
    const beat = (t * BPM) / 60;
    const pulse = Math.pow(1 - (beat % 1), 3);
    // ライト
    pinkLight.intensity = 26 + pulse * 26;
    tealLight.intensity = 30 + (1 - pulse) * 20;
    pinkLight.position.x = -6 + Math.sin(t * 0.7) * 3;
    tealLight.position.x = 6 + Math.cos(t * 0.6) * 3;
    lamps.forEach((l, i) => (l.rotation.z = Math.sin(t * 0.9 + i) * 0.03));
    // ターンテーブル
    decks.forEach((d, i) => {
      (d.userData.disc as THREE.Mesh).rotation.y = t * (i ? 3.4 : -3.1);
    });
    // スピーカー
    woofers.forEach((w) => w.scale.set(1 + pulse * 0.16, 1, 1 + pulse * 0.16));
    // DJ：拍で頭を振り、両手をターンテーブルへ
    const nod = Math.sin(beat * Math.PI * 2);
    dj.hips.position.y = dj.hipsY - 0.35 + nod * 0.03;
    dj.hips.rotation.x = 0.1;
    dj.spine.rotation.x = 0.35 + nod * 0.05;
    dj.head.rotation.x = 0.1 + nod * 0.16;
    dj.head.rotation.y = Math.sin(beat * 0.5 * Math.PI) * 0.2;
    dj.legL.hip.rotation.x = -0.1;
    dj.legL.knee.rotation.x = 0.1;
    dj.legR.hip.rotation.x = -0.1;
    dj.legR.knee.rotation.x = 0.1;
    const scratch = Math.sin(t * 4.2) * 0.2;
    dj.armL.shoulder.rotation.set(-1.0 + scratch * 0.3, 0, -0.3);
    dj.armL.elbow.rotation.x = -0.7 + scratch;
    dj.armR.shoulder.rotation.set(-1.0, 0, 0.3);
    dj.armR.elbow.rotation.x = -0.7 - nod * 0.12;
    // 観客
    for (const c of crowd) poseCrowd(c.rig, t, beat, c.seed);
    void tmp;
  }

  return {
    group,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      dj.dispose();
      crowd.forEach((c) => c.rig.dispose());
    },
  };
}
