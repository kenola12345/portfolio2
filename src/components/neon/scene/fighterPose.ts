import * as THREE from 'three';
import { MOVES, type Fighter, type MoveName } from '../arena/engine';
import type { Rig } from './polyRig';

/**
 * アリーナの選手に、状態に応じたブレイクダンスの姿勢をつける。
 * 待機（トップロック）・走る・空中・やられ（くるくる回る）、そして技：
 *   風車（床・弱）／フレア（床・強）／ヘッドスピン（足場・弱）／片手フリーズ（足場・強）／エアフレア（空中・弱）／空中風車（空中・強）。
 * 技は、構えから技の姿勢へ、「発生 → 持続 → 硬直」の進み具合に合わせて、なめらかにつなぐ。
 */
export interface PoseMemory {
  yaw: number;
  run: number;
  /** やられ・空中の宙返りの角度（z 軸まわり） */
  flip: number;
  /** 技の回転の角度（縦軸まわり） */
  spinY: number;
  /** フレアで、脚が回った角度 */
  legSpin: number;
  lookX: number;
  lookY: number;
  /** 物理：回転の角速度（勢いを持たせる） */
  wSpin: number;
  wLeg: number;
  prevVx: number;
  prevVy: number;
  wasGround: boolean;
  /** 着地のつぶれ（ばね） */
  sq: number;
  sqV: number;
  /** 慣性で遅れて揺れる、頭・腕のばね（前後 / 横） */
  lagP: number;
  lagPV: number;
  lagR: number;
  lagRV: number;
}
export const newPoseMemory = (face: number): PoseMemory => ({
  yaw: face * 1.25, run: 0, flip: 0, spinY: 0, legSpin: 0, lookX: 0, lookY: 0,
  wSpin: 0, wLeg: 0, prevVx: 0, prevVy: 0, wasGround: true, sq: 0, sqV: 0, lagP: 0, lagPV: 0, lagR: 0, lagRV: 0,
});

/** 減衰ばね（半陰的オイラー）。x を target へ引く */
function springStep(x: number, v: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nv = v + ((target - x) * k - v * c) * dt;
  return [x + nv * dt, nv];
}

/** 姿勢（ラジアン）。hp = 腰の前後の傾き、hr = 横の傾き、hy = 腰の高さ、spin = 縦軸まわりの回転の速さ */
interface Pose {
  hp: number;
  hr: number;
  hy: number;
  sp: number;
  lhx: number;
  lhz: number;
  lk: number;
  rhx: number;
  rhz: number;
  rk: number;
  ax: number;
  az: number;
  ae: number;
  bx: number;
  bz: number;
  be: number;
  headX: number;
  spin: number;
  /** 胴のひねり */
  tw: number;
  /** 腰の横ゆれ */
  sway: number;
  /** 脚だけが、縦軸のまわりを回る速さ（フレア） */
  ls: number;
  /** フレアの度合い（0〜1）：V の字の傾きと、手の体重移動の強さ */
  fl: number;
}
const base = (): Pose => ({ hp: 0, hr: 0, hy: 1.08, sp: 0.1, lhx: -0.42, lhz: -0.08, lk: 0.78, rhx: 0.3, rhz: 0.1, rk: 0.55, ax: -0.75, az: -0.12, ae: -1.55, bx: -0.45, bz: 0.2, be: -1.7, headX: 0, spin: 0, tw: 0, sway: 0, ls: 0, fl: 0 });
const blend = (a: Pose, b: Pose, k: number): Pose => {
  const out = {} as Pose;
  for (const key of Object.keys(a) as (keyof Pose)[]) out[key] = THREE.MathUtils.lerp(a[key], b[key], k);
  return out;
};

/** 技ごとの姿勢（技のいちばん深いところ） */
function movePose(move: MoveName, t: number): Pose {
  const p = base();
  const wig = Math.sin(t * 22);
  switch (move) {
    case 'windmill': // 背中をついて、脚を開いて回る
      return { ...p, hp: -Math.PI / 2, hy: 0.3, sp: 0, lhx: -Math.PI / 2, lhz: -0.6, lk: 0.15, rhx: -Math.PI / 2, rhz: 0.6, rk: 0.15, ax: -0.2, az: -1.3, ae: -0.2, bx: -0.2, bz: 1.3, be: -0.2, spin: 9 };
    case 'flare': // 手で体を支え、V の字に開いた脚が、体のまわりを回る。脚が通るたびに、体が傾いて、手で体重を移す
      return { ...p, hp: 0.55, hr: 0, hy: 0.84, sp: 0, lhx: 0, lhz: 0.7, lk: 0.04, rhx: 0, rhz: -0.7, rk: 0.04, ax: -0.55, az: 0, ae: 0, bx: -0.55, bz: 0, be: 0, headX: -0.4, spin: 0, ls: 6, fl: 1 };
    case 'headspin': // 逆立ちして、頭を軸に回る
      return { ...p, hp: Math.PI, hy: 1.0, sp: 0, lhx: 0, lhz: -0.5, lk: 0.35, rhx: 0, rhz: 0.5, rk: 0.35, ax: 0, az: -2.2, ae: -0.3, bx: 0, bz: 2.2, be: -0.3, spin: 16 };
    case 'freeze': // 片手で支えて、体をひねって止まる（脚で蹴る）
      return { ...p, hp: Math.PI, hr: 0.4, hy: 1.34, sp: 0, lhx: -0.7, lhz: -0.5, lk: 0.15, rhx: 0.85, rhz: 0.4, rk: 0.7, ax: Math.PI, az: 0, ae: 0, bx: -1.0, bz: 0.8, be: -1.8, spin: 2.5 };
    case 'airflare': // 空中で片手の逆立ち。脚を大きな V の字に開いて、跳ね回る
      return { ...p, hp: Math.PI, hr: 0.3, hy: 1.36, sp: 0, lhx: 0, lhz: -1.15, lk: 0.1, rhx: 0, rhz: 1.15, rk: 0.1, ax: Math.PI, az: 0, ae: 0, bx: 0, bz: 2.0, be: -0.3, headX: 0, spin: 3 };
    case 'airwindmill': // 空中で、背中を反らして回る
      return { ...p, hp: -1.1, hy: 1.05, sp: 0, lhx: -1.35, lhz: -0.5, lk: 0.3, rhx: -1.35, rhz: 0.5, rk: 0.3, ax: -0.6, az: -1.2, ae: -0.3, bx: -0.6, bz: 1.2, be: -0.3, spin: 9 };
  }
}

/** ホームのキャラに、決まった技を見せるとき（env = 0〜1 で、構え → 技 → 構え） */
export interface ShowMove {
  move: MoveName;
  env: number;
}
export interface PoseOptions {
  /** 勝ったあとの決めポーズ */
  celebrate?: boolean;
  /** 攻撃ではなく、見せるための技 */
  show?: ShowMove | null;
  /** 体の向き（ラジアン）。省略すると、向いている方向（横向き）。ホームでは、カメラのほうを向く */
  yaw?: number;
  /** 視線（カーソル。-1〜1） */
  look?: THREE.Vector2;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const qHips = new THREE.Quaternion();
const qHipsInv = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();
const qLeg = new THREE.Quaternion();
const qTilt = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function poseFighter(rig: Rig, holder: THREE.Group, f: Fighter, t: number, dt: number, mem: PoseMemory, beat: number, opts: PoseOptions = {}) {
  const { celebrate = false, show = null, yaw, look } = opts;
  const { hips, spine, head, armL, armR, legL, legR } = rig;
  const stunned = f.hitstun > 0;
  const moving = f.onGround && Math.abs(f.vx) > 0.4;

  // 向き（なめらかに回る）
  const yawTarget = yaw ?? f.face * 1.25;
  mem.yaw += (yawTarget - mem.yaw) * (1 - Math.exp(-dt * 14));

  // ---- 基本の姿勢：トップロック ----
  // 2 拍で 1 周。足を交差させて踏み替え（クロスステップ）、胴をひねりながら、腕は両側へ大きく流す。
  // ひざは軽く曲げたままで、体重が左右に移る
  let pose = base();
  const ph = beat * Math.PI;
  const sw = Math.sin(ph);
  const up = Math.max(0, sw);
  const dn = Math.max(0, -sw);
  const bob = Math.abs(Math.sin(ph)) * 0.04;
  pose.hy = 0.96 - bob;
  pose.sp = 0.3;
  pose.tw = sw * 0.55;
  pose.sway = sw * 0.09;
  pose.hr = sw * 0.07;
  // 足：持ち上げた足が、もう一方の前を横切る
  pose.lhx = -0.62 - 0.35 * up;
  pose.lhz = -0.14 - 0.4 * up;
  pose.lk = 0.98 + 0.4 * up;
  pose.rhx = -0.62 - 0.35 * dn;
  pose.rhz = 0.14 + 0.4 * dn;
  pose.rk = 0.98 + 0.4 * dn;
  // 腕：片方は高く横へ、もう片方は低く横へ（拍ごとに入れ替わる）
  pose.ax = -0.15;
  pose.az = 1.4 + sw * 0.3;
  pose.ae = -0.28;
  pose.bx = -0.15;
  pose.bz = -(1.4 - sw * 0.3);
  pose.be = -0.28;
  pose.headX = 0.05;

  let planted = true;
  if (moving) {
    mem.run += Math.abs(f.vx) * dt * 7;
    const s = Math.sin(mem.run * 2.4);
    pose = { ...pose, lhx: s * 0.95 - 0.1, rhx: -s * 0.95 - 0.1, lk: Math.max(0, -s) * 1.1 + 0.25, rk: Math.max(0, s) * 1.1 + 0.25, ax: -s * 0.9 - 0.2, bx: s * 0.9 - 0.2, ae: -1.2, be: -1.2, sp: 0.3, tw: 0, sway: 0, hr: 0, az: -0.2, bz: 0.2 };
  } else if (!f.onGround && !stunned) {
    planted = false;
    pose = { ...pose, lhx: -0.9, lk: 1.2, rhx: -0.2, rk: 0.9, ax: -1.0, bx: -0.8, ae: -0.9, be: -0.9, sp: f.vy < 0 ? 0.05 : 0.15, tw: 0, sway: 0, hr: 0, az: -0.3, bz: 0.3 };
  }

  if (stunned) {
    planted = false;
    pose = { ...pose, hp: 0, hy: 1.08, ax: -0.2, bx: -0.3, ae: -0.4, be: -0.4, az: -1.3, bz: 1.3, lhx: -0.5, lk: 0.4, rhx: 0.4, rk: 0.3, lhz: -0.6, rhz: 0.6, sp: -0.25, headX: -0.3 };
  } else if (celebrate && f.onGround) {
    // 勝ったあとは、片手フリーズで決める
    planted = false;
    pose = movePose('freeze', t);
    pose.spin = 0;
  } else if (show && show.env > 0.001) {
    planted = false;
    const k = show.env * show.env * (3 - 2 * show.env);
    pose = blend(pose, movePose(show.move, t), k);
  } else if (f.atk) {
    planted = false;
    const m = MOVES[f.atk.kind];
    const a = f.atk.t;
    const windup = a <= m.startup;
    const active = a > m.startup && a <= m.startup + m.active;
    const env = windup ? a / m.startup : active ? 1 : Math.max(0, 1 - (a - m.startup - m.active) / m.recovery);
    // 入りと抜けは、ゆっくり（なめらかに）
    const k = env * env * (3 - 2 * env);
    pose = blend(pose, movePose(f.atk.move, t), k);
  }

  // ---- 回転 ----
  // 縦軸まわり（風車・フレア・ヘッドスピン・空中風車）。角速度に勢いがあり、技が終わっても少し回り続けてから、いちばん近い向きへ戻る
  const dir = f.face >= 0 ? -1 : 1;
  const wTarget = pose.spin > 0.5 && !stunned ? pose.spin * dir : 0;
  mem.wSpin += (wTarget - mem.wSpin) * (1 - Math.exp(-dt * (wTarget !== 0 ? 9 : 3.2)));
  mem.spinY += mem.wSpin * dt;
  if (wTarget === 0 && Math.abs(mem.wSpin) < 2.2) {
    const turns = Math.round(mem.spinY / (Math.PI * 2));
    mem.spinY += (turns * Math.PI * 2 - mem.spinY) * (1 - Math.exp(-dt * 12));
  }
  rig.root.rotation.y = mem.yaw + mem.spinY;

  // 宙返り（やられ・エアフレア）：z 軸まわり
  if (stunned) {
    mem.flip += (f.vx >= 0 ? -1 : 1) * dt * 11;
  } else {
    const turns = Math.round(mem.flip / (Math.PI * 2));
    mem.flip += (turns * Math.PI * 2 - mem.flip) * (1 - Math.exp(-dt * 14));
  }
  holder.rotation.z = mem.flip;

  // フレア：脚が回った角度（こちらも勢いつき）
  const wlTarget = pose.ls > 0.5 && !stunned ? pose.ls * dir : 0;
  mem.wLeg += (wlTarget - mem.wLeg) * (1 - Math.exp(-dt * (wlTarget !== 0 ? 8 : 2.6)));
  mem.legSpin += mem.wLeg * dt;
  if (wlTarget === 0 && Math.abs(mem.wLeg) < 1.8) {
    const turns = Math.round(mem.legSpin / (Math.PI * 2));
    mem.legSpin += (turns * Math.PI * 2 - mem.legSpin) * (1 - Math.exp(-dt * 12));
  }
  const theta = mem.legSpin;
  // 脚が通るたびに、体が左右へ傾き、手で体重を移す（傾いた側の手が床を支え、反対の手は浮く）
  const roll = pose.fl * 0.95 * Math.cos(theta);

  // ---- 関節に反映 ----
  hips.rotation.set(pose.hp, 0, pose.hr + roll);
  spine.rotation.x = pose.sp;
  rig.upper.rotation.y = pose.tw;
  hips.position.x = pose.sway - pose.fl * 0.12 * Math.cos(theta);
  legL.hip.rotation.set(pose.lhx, 0, pose.lhz);
  legL.knee.rotation.x = pose.lk;
  legL.ankle.rotation.x = -0.3;
  legR.hip.rotation.set(pose.rhx, 0, pose.rhz);
  legR.knee.rotation.x = pose.rk;
  legR.ankle.rotation.x = -0.2;
  // フレア：脚だけを、世界の縦軸のまわりに回す（体は同じ向きのまま）。
  // 腰（前に傾いている）の子である脚の向き = 腰の逆回転 × 縦軸まわりの回転 × 腰の回転 × もとの脚の向き
  // フレア：V の字に開いた脚を、体の向き（前）を軸に傾けて（片方が高く、片方が低く）、縦軸のまわりに回す。
  // 腰の子である脚の向き = 腰の逆回転 × 縦軸まわりの回転 × 傾き × 腰の回転 × もとの脚の向き
  if (pose.fl > 0.01 || Math.abs(theta) > 0.001) {
    qHips.setFromEuler(hips.rotation);
    qYaw.setFromAxisAngle(Y_AXIS, theta);
    qTilt.setFromAxisAngle(Z_AXIS, 1.25 * pose.fl);
    qHipsInv.copy(qHips).invert();
    for (const leg of [legL.hip, legR.hip]) {
      qLeg.setFromEuler(leg.rotation);
      leg.quaternion.copy(qHipsInv).multiply(qYaw).multiply(qTilt).multiply(qHips).multiply(qLeg);
    }
  }
  armL.shoulder.rotation.set(pose.ax, 0, pose.az - roll);
  armL.elbow.rotation.x = pose.ae;
  armR.shoulder.rotation.set(pose.bx, 0, pose.bz - roll);
  armR.elbow.rotation.x = pose.be;
  // 視線：カーソルのほうへ、ゆっくり向く（技の最中は、前を向く）
  const lookOn = look && !stunned && !f.atk && !(show && show.env > 0.3) && !celebrate;
  const ty = lookOn ? THREE.MathUtils.clamp(look.x * 0.9, -0.9, 0.9) : 0;
  const tp = lookOn ? THREE.MathUtils.clamp(-look.y * 0.45, -0.4, 0.4) : 0;
  mem.lookY += (ty - mem.lookY) * (1 - Math.exp(-dt * 5));
  mem.lookX += (tp - mem.lookX) * (1 - Math.exp(-dt * 5));
  head.rotation.set(pose.headX + mem.lookX, mem.lookY, 0);

  // ---- 物理：慣性で遅れて揺れる頭・腕・胴（ばね）と、着地のつぶれ ----
  const dtc = Math.min(dt, 1 / 30);
  const ax = (f.vx - mem.prevVx) / Math.max(dtc, 1e-3);
  const ay = (f.vy - mem.prevVy) / Math.max(dtc, 1e-3);
  const fallSpeed = Math.abs(mem.prevVy);
  mem.prevVx = f.vx;
  mem.prevVy = f.vy;
  // 加速の向きと逆へ体の上のほうが遅れる。回転の遠心力は腕を外へ開く
  const kickP = THREE.MathUtils.clamp(ay * -0.0012, -0.5, 0.5) + THREE.MathUtils.clamp(ax * 0.0009, -0.4, 0.4) * f.face;
  const flingR = THREE.MathUtils.clamp(Math.abs(mem.wSpin) * 0.05 + Math.abs(mem.wLeg) * 0.03, 0, 0.45);
  [mem.lagP, mem.lagPV] = springStep(mem.lagP, mem.lagPV + kickP * 60 * dtc, 0, 95, 7, dtc);
  [mem.lagR, mem.lagRV] = springStep(mem.lagR, mem.lagRV, flingR, 70, 6, dtc);
  mem.lagP = THREE.MathUtils.clamp(mem.lagP, -0.5, 0.5);
  // 着地：落ちる速さに応じて、腰が沈んでから戻る
  if (f.onGround && !mem.wasGround) mem.sqV -= THREE.MathUtils.clamp(fallSpeed * 0.9 + 3, 0, 14);
  mem.wasGround = f.onGround;
  [mem.sq, mem.sqV] = springStep(mem.sq, mem.sqV, 0, 160, 11, dtc);
  mem.sq = THREE.MathUtils.clamp(mem.sq, -0.28, 0.1);

  spine.rotation.x += mem.lagP * 0.6;
  head.rotation.x += mem.lagP * 0.9;
  head.rotation.z = mem.lagP * 0.3;
  armL.shoulder.rotation.z += mem.lagR * 0.8 + mem.lagP * 0.25;
  armR.shoulder.rotation.z -= mem.lagR * 0.8 + mem.lagP * 0.25;
  armL.elbow.rotation.x += mem.lagP * 0.5;
  armR.elbow.rotation.x += mem.lagP * 0.5;
  // 着地のつぶれ：ひざと腰が曲がる（足は床に着いたまま、腰が下がる）
  const crouch = -mem.sq * 2.6;
  legL.knee.rotation.x += crouch;
  legR.knee.rotation.x += crouch;
  if (pose.fl < 0.01 && Math.abs(theta) < 0.001) {
    legL.hip.rotation.x -= crouch * 0.5;
    legR.hip.rotation.x -= crouch * 0.5;
  }
  spine.rotation.x += crouch * 0.25;

  // 立っているときは、足を床に着ける。技のあいだは、姿勢で決めた腰の高さ
  if (planted) {
    holder.updateMatrixWorld(true);
    hips.position.y += (rig.hipsY - rig.lowestFoot() - hips.position.y) * 0.6;
  } else {
    hips.position.y += (pose.hy - hips.position.y) * 0.5;
  }
}
