import * as THREE from 'three';

/**
 * ローポリの人型キャラ。面がはっきり見えるフラットシェーディングで、体は太く、しっかり詰まった形
 * （大きなパーカーの胴、太いパンツ、大きな靴と手、角張った大きな頭）にして、黒い縁取りをつける。
 * 関節の親子の構造（Rig）に姿勢をつけて動かす。
 */
export interface ArmJoints {
  shoulder: THREE.Group;
  elbow: THREE.Group;
}
export interface LegJoints {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}
/** true = 面がはっきり見える、角ばったローポリ。false = なめらかな陰影 */
export const FACETED = true;
const RADIAL = FACETED ? 7 : 16;
const SPH_W = FACETED ? 10 : 20;
const SPH_H = FACETED ? 5 : 8;

export interface Rig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  upper: THREE.Group;
  head: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  armL: ArmJoints;
  armR: ArmJoints;
  legL: LegJoints;
  legR: LegJoints;
  /** 構えで床に立ったときの腰の高さ */
  hipsY: number;
  /** 足の先の、骨組みの中での高さの最小値 */
  lowestFoot: () => number;
  dispose: () => void;
}

export interface Outfit {
  skin: string;
  hair: string;
  /** 上着（ジャケット・パーカー） */
  top: string;
  /** 中に着ているシャツ。省略するとクリーム色 */
  inner?: string;
  pants: string;
  shoes: string;
  /** 帽子・帯などの差し色 */
  accent: string;
  /** サングラス */
  shades?: boolean;
  /** 帽子（false なら髪だけ） */
  cap?: boolean;
}

/** 色を少し暗くする（影の面に） */
const shade = (hex: string, k = 0.78) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

/**
 * ローポリのダンサー。大きめの頭、すっきりした胴（ジャケットの前が開いて、中のシャツが見える）、
 * 先が細くなる腕と脚、折り返しのそでと、ブーツ。面がはっきり見えるフラットシェーディングで、縁取りはなし。
 * 関節の親子の構造（Rig）に姿勢をつけて動かす。
 */
export function createPolyRig(o: Outfit): Rig {
  const owned: { dispose: () => void }[] = [];
  const mats = new Map<string, THREE.MeshLambertMaterial>();
  const mat = (color: string) => {
    let m = mats.get(color);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, flatShading: FACETED });
      mats.set(color, m);
      owned.push(m);
    }
    return m;
  };
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) => {
    owned.push(geo);
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const inner = o.inner ?? '#f0e2b4';

  const root = new THREE.Group();

  // 足もとの影
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.7, 28), shadowMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  root.add(ring);
  owned.push(shadowMat, ring.geometry);

  const hipsY = 1.12;
  const hips = group(root, 0, hipsY, 0);
  // 腰：ゆったりしたパンツ
  part(hips, new THREE.CylinderGeometry(0.24, 0.22, 0.3, RADIAL), o.pants, 0, 0.0, 0);
  part(hips, new THREE.CylinderGeometry(0.235, 0.235, 0.05, RADIAL), shade(o.pants, 0.6), 0, 0.15, 0);

  // 胴：中のシャツ（なめらかに細くなる形）と、前の開いたジャケット
  const spine = group(hips);
  const profile = [
    [0.001, 0.0], [0.21, 0.0], [0.2, 0.12], [0.235, 0.3], [0.265, 0.46], [0.245, 0.56], [0.12, 0.6], [0.001, 0.61],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  part(spine, new THREE.LatheGeometry(profile, RADIAL + 1), inner, 0, 0.1, 0);
  // ジャケット：左右の身ごろと背中、えり
  for (const side of [-1, 1] as const) {
    const panel = part(spine, new THREE.BoxGeometry(0.13, 0.54, 0.36), o.top, side * 0.235, 0.38, 0.0);
    panel.rotation.z = side * 0.06;
    part(spine, new THREE.BoxGeometry(0.11, 0.2, 0.05), shade(o.top, 0.9), side * 0.18, 0.66, 0.14).rotation.z = side * -0.5;
  }
  part(spine, new THREE.BoxGeometry(0.46, 0.54, 0.07), o.top, 0, 0.38, -0.2);
  // フード（首の後ろにたまる）、前のポケット、背中の差し色の帯
  const hood = part(spine, new THREE.CylinderGeometry(0.2, 0.15, 0.14, RADIAL), shade(o.top, 0.85), 0, 0.72, -0.15);
  hood.rotation.x = 0.5;
  part(spine, new THREE.BoxGeometry(0.34, 0.12, 0.05), shade(o.top, 0.8), 0, 0.17, 0.2);
  part(spine, new THREE.BoxGeometry(0.47, 0.07, 0.075), o.accent, 0, 0.5, -0.2);
  const chest = group(spine, 0, 0.3, 0);
  const upper = group(chest, 0, 0.28, 0);

  // 首と頭（大きめ。面がはっきり見える）
  part(upper, new THREE.CylinderGeometry(0.07, 0.085, 0.16, RADIAL), o.skin, 0, 0.08, 0);
  const head = group(upper, 0, 0.12, 0);
  head.scale.setScalar(1.2);
  const skull = part(head, new THREE.IcosahedronGeometry(0.29, FACETED ? 1 : 4), o.skin, 0, 0.3, 0);
  skull.scale.set(1.0, 1.08, 0.96);
  // 耳
  for (const side of [-1, 1] as const) part(head, new THREE.BoxGeometry(0.05, 0.1, 0.07), o.skin, side * 0.29, 0.28, 0);
  // 帽子・髪
  if (o.cap) {
    part(head, new THREE.SphereGeometry(0.315, SPH_W, SPH_H, 0, Math.PI * 2, 0, Math.PI / 2), o.accent, 0, 0.33, -0.01);
    const brim = part(head, new THREE.BoxGeometry(0.42, 0.04, 0.3), shade(o.accent, 0.85), 0, 0.34, 0.27);
    brim.rotation.x = 0.12;
  } else {
    part(head, new THREE.SphereGeometry(0.31, SPH_W, SPH_H, 0, Math.PI * 2, 0, Math.PI / 2), o.hair, 0, 0.35, -0.02);
    for (const side of [-1, 1] as const) part(head, new THREE.BoxGeometry(0.05, 0.14, 0.12), o.hair, side * 0.27, 0.36, 0.02);
  }
  // ヘッドホン：差し色のバンドと、大きな耳当て
  const band = part(head, new THREE.TorusGeometry(0.3, 0.025, 4, 10, Math.PI), shade(o.accent, 0.7), 0, 0.3, 0);
  band.rotation.z = 0;
  for (const side of [-1, 1] as const) part(head, new THREE.CylinderGeometry(0.1, 0.1, 0.07, RADIAL), shade(o.accent, 0.7), side * 0.31, 0.28, 0).rotation.z = Math.PI / 2;
  // 目：黒い細い切れ込み（サングラスのときは、帯）
  if (o.shades) {
    part(head, new THREE.BoxGeometry(0.46, 0.09, 0.05), '#15141a', 0, 0.3, 0.255);
  } else {
    for (const side of [-1, 1] as const) part(head, new THREE.BoxGeometry(0.045, 0.1, 0.04), '#15141a', side * 0.1, 0.3, 0.275);
  }
  const core = new THREE.Mesh(new THREE.BufferGeometry(), shadowMat);
  core.visible = false;
  head.add(core);

  // 腕：先の細いそでと、折り返しの袖口、小さな手
  const arm = (side: 1 | -1) => {
    const shoulder = group(upper, side * 0.31, 0, 0);
    part(shoulder, new THREE.IcosahedronGeometry(0.12, FACETED ? 1 : 3), o.top, 0, 0, 0);
    part(shoulder, new THREE.CylinderGeometry(0.095, 0.075, 0.3, RADIAL), o.top, 0, -0.15, 0);
    part(shoulder, new THREE.CylinderGeometry(0.098, 0.095, 0.05, RADIAL), o.accent, 0, -0.1, 0);
    const elbow = group(shoulder, 0, -0.3, 0);
    part(elbow, new THREE.CylinderGeometry(0.085, 0.085, 0.07, RADIAL), shade(o.top, 1.25), 0, -0.01, 0);
    part(elbow, new THREE.CylinderGeometry(0.065, 0.048, 0.26, RADIAL), o.skin, 0, -0.15, 0);
    const wrist = group(elbow, 0, -0.28, 0);
    part(wrist, new THREE.CylinderGeometry(0.062, 0.062, 0.05, RADIAL), o.accent, 0, -0.01, 0);
    const hand = part(wrist, new THREE.IcosahedronGeometry(0.075, FACETED ? 1 : 3), o.skin, 0, -0.07, 0);
    hand.scale.set(0.85, 1.3, 0.7);
    return { shoulder, elbow };
  };
  // 脚：先が細くなるパンツと、ブーツ
  const leg = (side: 1 | -1) => {
    const hip = group(hips, side * 0.13, 0, 0);
    part(hip, new THREE.CylinderGeometry(0.15, 0.115, 0.5, RADIAL), o.pants, 0, -0.25, 0);
    const knee = group(hip, 0, -0.5, 0);
    part(knee, new THREE.CylinderGeometry(0.115, 0.1, 0.5, RADIAL), o.pants, 0, -0.25, 0);
    part(knee, new THREE.BoxGeometry(0.2, 0.13, 0.04), shade(o.pants, 0.7), 0, 0.0, 0.1);
    const ankle = group(knee, 0, -0.5, 0);
    part(ankle, new THREE.CylinderGeometry(0.088, 0.1, 0.2, RADIAL), o.shoes, 0, -0.02, 0);
    part(ankle, new THREE.CylinderGeometry(0.105, 0.115, 0.05, RADIAL), o.accent, 0, 0.06, 0);
    part(ankle, new THREE.BoxGeometry(0.2, 0.12, 0.4), o.shoes, 0, -0.095, 0.09);
    part(ankle, new THREE.BoxGeometry(0.07, 0.1, 0.1), '#f4f1ea', side * 0.098, -0.09, 0.12);
    part(ankle, new THREE.BoxGeometry(0.215, 0.05, 0.43), '#f4f1ea', 0, -0.155, 0.09);
    return { hip, knee, ankle };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const legL = leg(1);
  const legR = leg(-1);

  const tmp = new THREE.Vector3();
  const lowestFoot = () => {
    root.updateMatrixWorld(true);
    return Math.min(...[legL.ankle, legR.ankle].map((a) => root.worldToLocal(a.getWorldPosition(tmp)).y - 0.175));
  };

  return { root, hips, spine, upper, head, core, ring, armL, armR, legL, legR, hipsY, lowestFoot, dispose: () => owned.forEach((d) => d.dispose()) };
}
