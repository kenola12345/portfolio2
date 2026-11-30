import type { Rig } from './stickman';

/** 観客：拍に合わせて、膝で弾みながら、ときどき両手を上げる */
export function poseCrowd(rig: Rig, t: number, beat: number, seed: number) {
  const { hips, spine, head, armL, armR, legL, legR } = rig;
  const phase = (beat + seed * 0.37) * Math.PI * 2;
  const bounce = Math.sin(phase);
  const handsUp = Math.sin(t * 0.5 + seed * 1.9) > 0.35;
  hips.position.y = 0.9 + bounce * 0.05;
  hips.rotation.set(0, 0, 0);
  spine.rotation.x = 0.05;
  head.rotation.set(Math.sin(phase * 0.5) * 0.1, Math.sin(phase * 0.5 + seed) * 0.3, 0);
  legL.hip.rotation.set(-0.15, 0, -0.1);
  legL.knee.rotation.x = 0.35 + bounce * 0.1;
  legR.hip.rotation.set(0.1, 0, 0.1);
  legR.knee.rotation.x = 0.3 - bounce * 0.1;
  if (handsUp) {
    armL.shoulder.rotation.set(-2.9 + bounce * 0.15, 0, -0.3);
    armR.shoulder.rotation.set(-2.9 - bounce * 0.15, 0, 0.3);
    armL.elbow.rotation.x = -0.2;
    armR.elbow.rotation.x = -0.2;
  } else {
    armL.shoulder.rotation.set(-0.5 + bounce * 0.2, 0, -0.2);
    armR.shoulder.rotation.set(-0.5 - bounce * 0.2, 0, 0.2);
    armL.elbow.rotation.x = -1.2;
    armR.elbow.rotation.x = -1.2;
  }
}
