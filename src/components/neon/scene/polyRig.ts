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
  top: string;
  pants: string;
  shoes: string;
  /** 帽子・帯などの差し色 */
  accent: string;
  /** サングラス */
  shades?: boolean;
  /** 帽子（false なら髪だけ） */
  cap?: boolean;
}

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });

/** 色を少し暗くする（ポケットや影の面に） */
const shade = (hex: string, k = 0.78) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

export function createPolyRig(o: Outfit): Rig {
  const owned: { dispose: () => void }[] = [];
  const mats = new Map<string, THREE.MeshLambertMaterial>();
  const mat = (color: string) => {
    let m = mats.get(color);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, flatShading: true });
      mats.set(color, m);
      owned.push(m);
    }
    return m;
  };
  /** 形 + 色 + 縁取りを、親に付ける */
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, outline = 1.08) => {
    owned.push(geo);
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    if (outline > 0) {
      const line = new THREE.Mesh(geo, OUTLINE);
      line.scale.setScalar(outline);
      mesh.add(line);
    }
    parent.add(mesh);
    return mesh;
  };
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();

  // 足もとの影
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), shadowMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  root.add(ring);
  owned.push(shadowMat, ring.geometry);

  const hipsY = 1.08;
  const hips = group(root, 0, hipsY, 0);
  // 腰（太いパンツ）と帯
  part(hips, new THREE.CylinderGeometry(0.27, 0.25, 0.3, 7), o.pants, 0, 0.0, 0);
  part(hips, new THREE.CylinderGeometry(0.28, 0.28, 0.06, 7), o.accent, 0, 0.16, 0, 1.04);

  // 胴（大きなパーカー）
  const spine = group(hips);
  part(spine, new THREE.CylinderGeometry(0.34, 0.28, 0.62, 7), o.top, 0, 0.38, 0);
  // 前のポケット
  part(spine, new THREE.BoxGeometry(0.34, 0.14, 0.05), shade(o.top), 0, 0.2, 0.27, 1.0);
  const chest = group(spine, 0, 0.3, 0);
  const upper = group(chest, 0, 0.28, 0);

  // 首・フード・頭
  part(upper, new THREE.CylinderGeometry(0.1, 0.11, 0.12, 6), o.skin, 0, 0.06, 0, 1.12);
  part(upper, new THREE.CylinderGeometry(0.2, 0.3, 0.14, 7), shade(o.top, 0.85), 0, 0.03, -0.05, 1.06);
  const head = group(upper, 0, 0.1, 0);
  part(head, new THREE.IcosahedronGeometry(0.23, 0), o.skin, 0, 0.2, 0);
  if (o.cap) {
    part(head, new THREE.SphereGeometry(0.255, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), o.accent, 0, 0.23, 0);
    part(head, new THREE.BoxGeometry(0.28, 0.035, 0.18), o.accent, 0, 0.24, 0.2, 1.1);
  } else {
    part(head, new THREE.SphereGeometry(0.255, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), o.hair, 0, 0.23, -0.015);
  }
  if (o.shades) {
    part(head, new THREE.BoxGeometry(0.36, 0.075, 0.06), '#15141a', 0, 0.22, 0.17, 1.0);
  } else {
    part(head, new THREE.BoxGeometry(0.05, 0.06, 0.04), '#15141a', -0.08, 0.21, 0.2, 1.0);
    part(head, new THREE.BoxGeometry(0.05, 0.06, 0.04), '#15141a', 0.08, 0.21, 0.2, 1.0);
  }
  // 回転の目印（使わない）
  const core = new THREE.Mesh(new THREE.BufferGeometry(), shadowMat);
  core.visible = false;
  head.add(core);

  // 腕（太い袖と、大きな手）
  const arm = (side: 1 | -1) => {
    const shoulder = group(upper, side * 0.4, 0, 0);
    part(shoulder, new THREE.IcosahedronGeometry(0.15, 0), o.top, 0, 0, 0, 1.08);
    part(shoulder, new THREE.CylinderGeometry(0.115, 0.095, 0.3, 6), o.top, 0, -0.15, 0);
    const elbow = group(shoulder, 0, -0.3, 0);
    part(elbow, new THREE.CylinderGeometry(0.095, 0.075, 0.28, 6), o.skin, 0, -0.14, 0);
    const wrist = group(elbow, 0, -0.28, 0);
    part(wrist, new THREE.BoxGeometry(0.14, 0.15, 0.11), o.skin, 0, -0.06, 0);
    return { shoulder, elbow };
  };
  // 脚（太いパンツと、大きな靴）
  const leg = (side: 1 | -1) => {
    const hip = group(hips, side * 0.17, 0, 0);
    part(hip, new THREE.CylinderGeometry(0.16, 0.125, 0.5, 7), o.pants, 0, -0.25, 0);
    const knee = group(hip, 0, -0.5, 0);
    part(knee, new THREE.CylinderGeometry(0.125, 0.115, 0.5, 7), o.pants, 0, -0.25, 0);
    const ankle = group(knee, 0, -0.5, 0);
    part(ankle, new THREE.BoxGeometry(0.19, 0.13, 0.4), o.shoes, 0, -0.03, 0.09);
    part(ankle, new THREE.BoxGeometry(0.2, 0.05, 0.42), '#f4f1ea', 0, -0.1, 0.09, 1.0);
    return { hip, knee, ankle };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const legL = leg(1);
  const legR = leg(-1);

  const tmp = new THREE.Vector3();
  const lowestFoot = () => {
    root.updateMatrixWorld(true);
    return Math.min(...[legL.ankle, legR.ankle].map((a) => root.worldToLocal(a.getWorldPosition(tmp)).y - 0.13));
  };

  return { root, hips, spine, upper, head, core, ring, armL, armR, legL, legR, hipsY, lowestFoot, dispose: () => owned.forEach((d) => d.dispose()) };
}
