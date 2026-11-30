import * as THREE from 'three';

/**
 * 骨組みだけの人型キャラ。関節（Group）を親子にして、角度だけ動かす。
 * 構え（ファイティングポーズ）で立ち、呼吸・体重移動・視線（カーソルのほうを見る）で、生きているように見せる。
 */
const BLUE = new THREE.Color('#4d84ff');
const CYAN = new THREE.Color('#22d3ee');
const VIOLET = new THREE.Color('#8b5cf6');

const lineMat = new THREE.MeshBasicMaterial({ color: BLUE, toneMapped: false });
const jointMat = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false });
const glowMat = new THREE.MeshBasicMaterial({
  color: BLUE,
  transparent: true,
  opacity: 0.16,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
});

/** 関節から dir 方向（+1 = 上、-1 = 下）へ len だけ伸びる骨。先端の関節を返す */
function bone(parent: THREE.Object3D, len: number, dir: 1 | -1, radius = 0.028) {
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8, 1), lineMat);
  cyl.position.y = (dir * len) / 2;
  const glow = new THREE.Mesh(cyl.geometry, glowMat);
  glow.scale.set(3, 1, 3);
  cyl.add(glow);
  parent.add(cyl);
  const end = new THREE.Group();
  end.position.y = dir * len;
  parent.add(end);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.7, 10, 8), jointMat);
  end.add(joint);
  return end;
}

export function createStickman() {
  const root = new THREE.Group();

  // 足もとの光の輪
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.6, 64),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 48),
    new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.005;
  root.add(ring, disc);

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
  const skull = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.15, 1),
    new THREE.MeshBasicMaterial({ color: VIOLET, wireframe: true, toneMapped: false }),
  );
  skull.position.y = 0.13;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }));
  core.position.y = 0.13;
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), glowMat);
  halo.position.y = 0.13;
  head.add(skull, core, halo);

  // 肩幅と腰幅
  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8), lineMat);
  shoulderBar.rotation.z = Math.PI / 2;
  upper.add(shoulderBar);
  const hipBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), lineMat);
  hipBar.rotation.z = Math.PI / 2;
  hips.add(hipBar);

  // 腕（左右）
  const arm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.2, 0, 0);
    upper.add(shoulder);
    const elbow = bone(shoulder, 0.3, -1);
    const wrist = bone(elbow, 0.28, -1);
    const hand = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: CYAN, wireframe: true, toneMapped: false }));
    wrist.add(hand);
    return { shoulder, elbow };
  };
  // 脚（左右）
  const leg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0, 0);
    hips.add(hip);
    const knee = bone(hip, 0.5, -1, 0.032);
    const ankle = bone(knee, 0.5, -1, 0.03);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.22), lineMat);
    foot.position.set(0, -0.02, 0.07);
    ankle.add(foot);
    return { hip, knee, ankle };
  };
  const armL = arm(1);
  const armR = arm(-1);
  const legL = leg(1);
  const legR = leg(-1);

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

    // 構え：前の脚と後ろの脚で重心を落とす
    const crouch = 0.04 + shift * 0.025;
    legL.hip.rotation.x = -0.42 - crouch;
    legL.knee.rotation.x = 0.78 + crouch;
    legL.ankle.rotation.x = -0.32;
    legR.hip.rotation.x = 0.3 + crouch;
    legR.knee.rotation.x = 0.55 - crouch;
    legR.ankle.rotation.x = -0.2;
    legL.hip.rotation.z = -0.08;
    legR.hip.rotation.z = 0.1;

    // 腕：ガード
    armL.shoulder.rotation.x = -0.75 + breathe * 0.03;
    armL.shoulder.rotation.z = -0.12;
    armL.elbow.rotation.x = -1.55 + sway * 0.03;
    armR.shoulder.rotation.x = -0.45 + breathe * 0.03;
    armR.shoulder.rotation.z = 0.2;
    armR.elbow.rotation.x = -1.7 - sway * 0.03;

    // 頭：カーソルのほうを向く（ゆっくり追う）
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
    hips.position.y -= Math.min(...feet) - 0.0;
  }

  return { root, update };
}
