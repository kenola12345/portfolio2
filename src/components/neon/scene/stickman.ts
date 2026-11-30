import * as THREE from 'three';

/**
 * 骨組みだけの人型キャラ。関節（Group）を親子にして、角度だけ動かす。
 * createRig が骨組みを作り、ホームのキャラ（createStickman）は構えで立って呼吸・体重移動・視線で動く。
 * アリーナの選手は、同じ骨組み（createRig）に、技の動き（fighterPose.ts）をつける。
 */
export interface Palette {
  /** 骨の色 */
  body: string;
  /** 関節・核の色 */
  joint: string;
  /** 頭の網目の色 */
  head: string;
}
export const heroPalette: Palette = { body: '#4d84ff', joint: '#22d3ee', head: '#8b5cf6' };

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
  /** 足の先（右・左）の、骨組みの中での高さの最小値を返す */
  lowestFoot: () => number;
  dispose: () => void;
}

export function createRig(palette: Palette): Rig {
  const body = new THREE.Color(palette.body);
  const joint = new THREE.Color(palette.joint);
  const headColor = new THREE.Color(palette.head);
  const lineMat = new THREE.MeshBasicMaterial({ color: body, toneMapped: false });
  const jointMat = new THREE.MeshBasicMaterial({ color: joint, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({
    color: body,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const owned: { dispose: () => void }[] = [lineMat, jointMat, glowMat];

  /** 関節から dir 方向（+1 = 上、-1 = 下）へ len だけ伸びる骨。先端の関節を返す */
  const bone = (parent: THREE.Object3D, len: number, dir: 1 | -1, radius = 0.028) => {
    const geo = new THREE.CylinderGeometry(radius, radius, len, 8, 1);
    const cyl = new THREE.Mesh(geo, lineMat);
    cyl.position.y = (dir * len) / 2;
    const glow = new THREE.Mesh(geo, glowMat);
    glow.scale.set(3, 1, 3);
    cyl.add(glow);
    parent.add(cyl);
    const end = new THREE.Group();
    end.position.y = dir * len;
    parent.add(end);
    const jgeo = new THREE.SphereGeometry(radius * 1.7, 10, 8);
    end.add(new THREE.Mesh(jgeo, jointMat));
    owned.push(geo, jgeo);
    return end;
  };

  const root = new THREE.Group();

  // 足もとの光の輪
  const ringMat = new THREE.MeshBasicMaterial({ color: joint, transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.6, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  const discMat = new THREE.MeshBasicMaterial({ color: body, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.58, 48), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.005;
  root.add(ring, disc);
  owned.push(ringMat, discMat, ring.geometry, disc.geometry);

  const hips = new THREE.Group();
  hips.position.y = 0.98;
  root.add(hips);

  // 体幹（腰 → 胸 → 首 → 頭）
  const spine = new THREE.Group();
  hips.add(spine);
  const chest = bone(spine, 0.3, 1);
  const upper = bone(chest, 0.26, 1, 0.032);
  const neck = bone(upper, 0.09, 1, 0.02);
  const head = new THREE.Group();
  neck.add(head);
  const skullMat = new THREE.MeshBasicMaterial({ color: headColor, wireframe: true, toneMapped: false });
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), skullMat);
  skull.position.y = 0.13;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), jointMat);
  core.position.y = 0.13;
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), glowMat);
  halo.position.y = 0.13;
  head.add(skull, core, halo);
  owned.push(skullMat, skull.geometry, core.geometry, halo.geometry);

  // 肩幅と腰幅
  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8);
  const shoulderBar = new THREE.Mesh(barGeo, lineMat);
  shoulderBar.rotation.z = Math.PI / 2;
  upper.add(shoulderBar);
  const hipGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8);
  const hipBar = new THREE.Mesh(hipGeo, lineMat);
  hipBar.rotation.z = Math.PI / 2;
  hips.add(hipBar);
  owned.push(barGeo, hipGeo);

  const handMat = new THREE.MeshBasicMaterial({ color: joint, wireframe: true, toneMapped: false });
  owned.push(handMat);
  const arm = (side: 1 | -1): ArmJoints => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.2, 0, 0);
    upper.add(shoulder);
    const elbow = bone(shoulder, 0.3, -1);
    const wrist = bone(elbow, 0.28, -1);
    const hand = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), handMat);
    wrist.add(hand);
    owned.push(hand.geometry);
    return { shoulder, elbow };
  };
  const footGeo = new THREE.BoxGeometry(0.07, 0.04, 0.22);
  owned.push(footGeo);
  const leg = (side: 1 | -1): LegJoints => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0, 0);
    hips.add(hip);
    const knee = bone(hip, 0.5, -1, 0.032);
    const ankle = bone(knee, 0.5, -1, 0.03);
    const foot = new THREE.Mesh(footGeo, lineMat);
    foot.position.set(0, -0.02, 0.07);
    ankle.add(foot);
    return { hip, knee, ankle };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const legL = leg(1);
  const legR = leg(-1);

  const tmp = new THREE.Vector3();
  const lowestFoot = () => {
    root.updateMatrixWorld(true);
    return Math.min(...[legL.ankle, legR.ankle].map((a) => root.worldToLocal(a.getWorldPosition(tmp)).y - 0.04));
  };

  return {
    root,
    hips,
    spine,
    upper,
    head,
    core,
    ring,
    armL,
    armR,
    legL,
    legR,
    hipsY: 0.98,
    lowestFoot,
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/** ホームのキャラ：構えで立つ。呼吸・体重移動・視線（カーソルのほうを見る）で、生きているように見せる */
export function createStickman() {
  const rig = createRig(heroPalette);
  const { root, hips, spine, upper, head, core, ring, armL, armR, legL, legR } = rig;
  const tmp = new THREE.Vector3();
  let lookYaw = 0;
  let lookPitch = 0;

  /**
   * t = 経過秒、look = 視線の向き（-1〜1。右・上が +）、yaw = 体の向き。
   * 構えの姿勢に、呼吸（約 4 秒）と体重移動（約 12 秒）と頭の動きを重ねる。足は床に着けたままにする
   */
  function update(t: number, dt: number, look: THREE.Vector2, yaw = 0.32) {
    const breathe = Math.sin(t * 1.6);
    const shift = Math.sin(t * 0.52);
    const sway = Math.sin(t * 0.9);

    root.rotation.y = yaw;
    hips.position.x = shift * 0.05;
    hips.rotation.z = shift * 0.035;
    hips.rotation.y = shift * 0.05;
    spine.rotation.x = 0.1 + breathe * 0.012;
    spine.rotation.z = -shift * 0.03;
    upper.rotation.x = 0.04 + breathe * 0.02;
    upper.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.012);

    const crouch = 0.04 + shift * 0.025;
    legL.hip.rotation.x = -0.42 - crouch;
    legL.knee.rotation.x = 0.78 + crouch;
    legL.ankle.rotation.x = -0.32;
    legR.hip.rotation.x = 0.3 + crouch;
    legR.knee.rotation.x = 0.55 - crouch;
    legR.ankle.rotation.x = -0.2;
    legL.hip.rotation.z = -0.08;
    legR.hip.rotation.z = 0.1;

    armL.shoulder.rotation.x = -0.75 + breathe * 0.03;
    armL.shoulder.rotation.z = -0.12;
    armL.elbow.rotation.x = -1.55 + sway * 0.03;
    armR.shoulder.rotation.x = -0.45 + breathe * 0.03;
    armR.shoulder.rotation.z = 0.2;
    armR.elbow.rotation.x = -1.7 - sway * 0.03;

    const ty = THREE.MathUtils.clamp(look.x * 0.9, -0.95, 0.95) - root.rotation.y * 0.6;
    const tp = THREE.MathUtils.clamp(-look.y * 0.45, -0.4, 0.4);
    const k = 1 - Math.exp(-dt * 4);
    lookYaw += (ty - lookYaw) * k;
    lookPitch += (tp - lookPitch) * k;
    head.rotation.y = lookYaw + Math.sin(t * 0.37) * 0.05;
    head.rotation.x = lookPitch + Math.sin(t * 0.6) * 0.02;
    core.rotation.y = t * 1.2;
    core.rotation.x = t * 0.7;
    ring.rotation.z = t * 0.3;

    // 足を床に着ける
    root.updateMatrixWorld(true);
    const feet = [legL.ankle, legR.ankle].map((a) => a.getWorldPosition(tmp).y - 0.04);
    hips.position.y -= Math.min(...feet);
  }

  return { root, update };
}
