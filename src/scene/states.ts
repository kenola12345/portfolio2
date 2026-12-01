import * as THREE from 'three';
import type { ShowName } from './dancer';

/**
 * スクロールに合わせて切り替わる、世界の「状態」。ページの各セクションに data-scene="名前" を付けると、
 * そのセクションが画面の中央に来たときに、この状態になる。間はなめらかにつなぐ。
 * 世界（シーン）は作り直さず、カメラの位置・見る先と、ダンサーが見せる技だけが変わる。
 * 文字の置き場所に合わせて、ダンサーが画面の右・左・奥に見えるように、カメラを横へずらす。
 */
export interface SceneState {
  cam: THREE.Vector3;
  look: THREE.Vector3;
  /** ダンサーが、くり返し見せる技（なければ、トップロックで待つ） */
  move: ShowName | null;
  /** セクションの中を進むにつれて、カメラが動く量（x, y, z） */
  drift: [number, number, number];
  /** ダンサーが、この節で立つ場所（舞台の x）。節が変わると、ここへ歩いていく。カメラと見る先は、ダンサーからの相対 */
  x: number;
}

const s = (
  cam: [number, number, number],
  look: [number, number, number],
  move: ShowName | null = null,
  drift: [number, number, number] = [0, 0, 0],
  x = 0,
): SceneState => ({ cam: new THREE.Vector3(...cam), look: new THREE.Vector3(...look), move, drift, x });

/** 広い画面（横長） */
export const wideStates: Record<string, SceneState> = {
  hero: s([0, 1.5, 5.8], [0, 1.1, 0], 'elbowspin', [0, 0, 0], 0),
  about: s([-3.0, 2.1, 6.2], [-1.4, 1.8, 0], 'windmill', [0.6, 0, 0], 2.6),
  experience: s([3.2, 2.1, 6.2], [4.4, 1.8, 0], 'headspin', [-0.8, 0.1, 0], -2.6),
  projects: s([0, 3.4, 12], [0, 1.4, 0], 'flare', [0.8, 0, 0.4], 0),
  skills: s([-3.2, 2.2, 6.8], [-2.2, 1.8, 0], 'airflare', [0.7, 0, 0], 2.6),
  arena: s([-2.2, 2.0, 7.4], [-0.9, 1.7, 0], 'airwindmill', [0, 0, 0], 0),
  detail: s([3.8, 2.6, 10], [1.9, 1.6, 0], null, [0, 0, 0], 0),
  contact: s([-3.2, 2.2, 6.8], [-2.2, 1.8, 0], 'freeze', [0, 0, 0], 2.6),
};

/** 狭い画面（縦長）：文字が全幅に載るので、ダンサーは上のほうへ小さく */
export const narrowStates: Record<string, SceneState> = {
  hero: s([0, 1.8, 8.2], [0, 0.95, 0], 'elbowspin'),
  about: s([0, 2.6, 13.5], [0, 0.1, 0], 'windmill'),
  experience: s([0, 2.6, 13.5], [0, 0.1, 0], 'headspin'),
  projects: s([0, 2.8, 14.5], [0, 0.0, 0], 'flare'),
  skills: s([0, 2.8, 14.5], [0, 0.0, 0], 'airflare'),
  arena: s([0, 2.6, 13], [0, 0.3, 0], 'airwindmill'),
  detail: s([0, 2.8, 14.5], [0, 0.0, 0], null),
  contact: s([0, 2.6, 11], [0, 0.6, 0], 'freeze'),
};
