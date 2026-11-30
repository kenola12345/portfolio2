import * as THREE from 'three';
import type { Rig } from './stickman';

/**
 * ローポリの人型キャラ（面がはっきり見える、フラットシェーディングの立体）。骨組みの構造（関節の親子）は
 * stickman.ts の Rig と同じなので、姿勢をつける処理を、そのまま使える。黒い縁取り（裏面を膨らませた複製）つき。
 */
export interface Outfit {
  skin: string;
  hair: string;
  top: string;
  pants: string;
  shoes: string;
  /** 帽子・ヘッドホン・帯などの差し色 */
  accent: string;
  /** サングラス */
  shades?: boolean;
  /** 帽子（false なら髪だけ） */
  cap?: boolean;
}

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide });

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
  const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, outline = 1.12) => {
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
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), shadowMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  root.add(ring);
  owned.push(shadowMat, ring.geometry);

  const hips = group(root, 0, 0.98, 0);
  // 腰
  part(hips, new THREE.BoxGeometry(0.36, 0.22, 0.22), o.pants, 0, 0.02, 0);
  part(hips, new THREE.BoxGeometry(0.38, 0.05, 0.235), o.accent, 0, 0.14, 0, 1.0);

  // 胴（パーカー）
  const spine = group(hips);
  part(spine, new THREE.CylinderGeometry(0.22, 0.19, 0.5, 6), o.top, 0, 0.36, 0);
  const chest = group(spine, 0, 0.3, 0);
  const upper = group(chest, 0, 0.26, 0);

  // 頭
  const neckGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 5);
  part(upper, neckGeo, o.skin, 0, 0.05, 0, 1.15);
  const head = group(upper, 0, 0.09, 0);
  part(head, new THREE.IcosahedronGeometry(0.16, 0), o.skin, 0, 0.17, 0);
  // 帽子・髪
  if (o.cap) {
    part(head, new THREE.SphereGeometry(0.18, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), o.accent, 0, 0.19, 0);
    part(head, new THREE.BoxGeometry(0.2, 0.025, 0.14), o.accent, 0, 0.2, 0.16, 1.1);
  } else {
    part(head, new THREE.SphereGeometry(0.175, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), o.hair, 0, 0.19, -0.01);
  }
  if (o.shades) part(head, new THREE.BoxGeometry(0.27, 0.05, 0.05), '#15141a', 0, 0.18, 0.12, 1.0);
  // 回転の目印（アリーナでは使わない）
  const core = new THREE.Mesh(new THREE.BufferGeometry(), shadowMat);
  core.visible = false;
  head.add(core);

  // 腕
  const arm = (side: 1 | -1) => {
    const shoulder = group(upper, side * 0.27, 0, 0);
    part(shoulder, new THREE.IcosahedronGeometry(0.075, 0), o.top, 0, 0, 0, 1.15);
    part(shoulder, new THREE.CylinderGeometry(0.06, 0.05, 0.3, 5), o.top, 0, -0.15, 0);
    const elbow = group(shoulder, 0, -0.3, 0);
    part(elbow, new THREE.CylinderGeometry(0.05, 0.04, 0.28, 5), o.skin, 0, -0.14, 0);
    const wrist = group(elbow, 0, -0.28, 0);
    part(wrist, new THREE.BoxGeometry(0.085, 0.1, 0.07), o.skin, 0, -0.04, 0);
    return { shoulder, elbow };
  };
  // 脚
  const leg = (side: 1 | -1) => {
    const hip = group(hips, side * 0.12, 0, 0);
    part(hip, new THREE.CylinderGeometry(0.085, 0.065, 0.5, 5), o.pants, 0, -0.25, 0);
    const knee = group(hip, 0, -0.5, 0);
    part(knee, new THREE.CylinderGeometry(0.065, 0.06, 0.5, 5), o.pants, 0, -0.25, 0);
    const ankle = group(knee, 0, -0.5, 0);
    part(ankle, new THREE.BoxGeometry(0.115, 0.075, 0.27), o.shoes, 0, -0.03, 0.06);
    part(ankle, new THREE.BoxGeometry(0.12, 0.03, 0.275), '#f4f1ea', 0, -0.075, 0.06, 1.0);
    return { hip, knee, ankle };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const legL = leg(1);
  const legR = leg(-1);

  const tmp = new THREE.Vector3();
  const lowestFoot = () => {
    root.updateMatrixWorld(true);
    return Math.min(...[legL.ankle, legR.ankle].map((a) => root.worldToLocal(a.getWorldPosition(tmp)).y - 0.09));
  };

  return { root, hips, spine, upper, head, core, ring, armL, armR, legL, legR, hipsY: 0.98, lowestFoot, dispose: () => owned.forEach((d) => d.dispose()) };
}
