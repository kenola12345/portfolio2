import * as THREE from 'three';

/**
 * スクロールに合わせて切り替わる、舞台の「状態」。ページの各セクションに data-scene="名前" を付けると、
 * そのセクションが画面の中央に来たときに、この状態になる。間はなめらかにつなぐ。
 * 舞台（シーン）は作り直さず、カメラの位置・見る先・キャラの位置と大きさだけを動かす。
 */
export interface SceneState {
  cam: THREE.Vector3;
  look: THREE.Vector3;
  /** キャラの位置（x）と大きさ */
  charX: number;
  charScale: number;
  /** キャラの体の向き（ラジアン） */
  charYaw: number;
  /** セクションの中を進むにつれて、カメラが動く量（x, y, z） */
  drift: [number, number, number];
}

const s = (
  cam: [number, number, number],
  look: [number, number, number],
  charX: number,
  charScale = 1,
  charYaw = 0.32,
  drift: [number, number, number] = [0, 0, 0],
): SceneState => ({
  cam: new THREE.Vector3(...cam),
  look: new THREE.Vector3(...look),
  charX,
  charScale,
  charYaw,
  drift,
});

/** 広い画面（横長）。文字の置き場所に合わせて、キャラは右・左・奥へ動く */
export const wideStates: Record<string, SceneState> = {
  hero: s([0, 1.4, 5.3], [0, 1.05, 0], 0),
  about: s([0.6, 1.45, 5.4], [0.3, 1.1, 0], 1.7, 1, 0.1),
  experience: s([-0.8, 1.5, 6], [-0.9, 1.1, 0], -4.5, 0.95, 0.6, [1.4, 0.2, 0]),
  projects: s([0, 2.4, 8.8], [0, 0.9, 0], -4.6, 0.8, 0.5, [-0.8, 0, 0.6]),
  skills: s([0, 1.8, 7.6], [0, 1.0, 0], 4.8, 0.85, -0.25, [0.9, 0.1, 0]),
  arena: s([0.4, 1.5, 5.4], [0.2, 1.1, 0], 2.6, 1.1, -0.2),
  detail: s([0, 1.8, 8.4], [0, 1.0, 0], 5.2, 0.8, -0.3),
  contact: s([0, 1.1, 8.6], [0, 1.5, 0], 0, 0.9, 0),
};

/** 狭い画面（縦長）：文字が全幅に載るので、キャラは上のほうへ小さく */
export const narrowStates: Record<string, SceneState> = {
  hero: s([0, 1.5, 8.6], [0, 0.05, 0], 0),
  about: s([0, 1.6, 9.6], [0, -0.35, 0], 0, 0.8, 0.1),
  experience: s([0, 1.6, 10], [0, -0.4, 0], 0, 0.75, 0.5, [0.8, 0, 0]),
  projects: s([0, 1.8, 11], [0, -0.5, 0], 0, 0.7, 0.4, [-0.6, 0, 0]),
  skills: s([0, 1.8, 11], [0, -0.5, 0], 0, 0.7, -0.2, [0.6, 0, 0]),
  arena: s([0, 1.6, 9.6], [0, -0.3, 0], 0, 0.8, 0),
  detail: s([0, 1.8, 11], [0, -0.6, 0], 0, 0.7, -0.2),
  contact: s([0, 1.4, 10.4], [0, -0.2, 0], 0, 0.75, 0),
};
