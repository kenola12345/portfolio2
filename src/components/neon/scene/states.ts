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
}

const s = (cam: [number, number, number], look: [number, number, number], charX: number, charScale = 1): SceneState => ({
  cam: new THREE.Vector3(...cam),
  look: new THREE.Vector3(...look),
  charX,
  charScale,
});

/** 広い画面（横長） */
export const wideStates: Record<string, SceneState> = {
  hero: s([0, 1.4, 5.3], [0, 1.05, 0], 0),
  about: s([0.6, 1.45, 5.4], [0.3, 1.1, 0], 1.7),
  contact: s([0, 1.1, 8.6], [0, 1.5, 0], 0, 0.9),
};

/** 狭い画面（縦長）：文字が全幅に載るので、キャラは上のほうへ小さく */
export const narrowStates: Record<string, SceneState> = {
  hero: s([0, 1.5, 8.6], [0, 0.05, 0], 0),
  about: s([0, 1.6, 9.6], [0, -0.35, 0], 0, 0.8),
  contact: s([0, 1.4, 10.4], [0, -0.2, 0], 0, 0.75),
};
