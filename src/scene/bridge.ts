import type { ShowName } from './dancer';

/**
 * 3D の舞台（scene/index.ts）と、リズムゲームの操作・画面（components/site/Arena.astro）をつなぐ。
 * 舞台は常に 1 つで、ゲームに入るときだけ、ゲームを渡して「ゲームの状態」にする。
 */
export interface ArenaHost {
  /** ダンサーが見せる技（コンボが続くほど大きな技。null = トップロックだけ） */
  readonly move: ShowName | null;
  /** ラジオの脈打ち（0〜1。叩いた直後が強い） */
  readonly pulse: number;
  /** 1 フレームぶん、ゲームを進める */
  tick: (dt: number) => void;
}

export const bridge: {
  ready: boolean;
  enter: (host: ArenaHost) => void;
  exit: () => void;
} = {
  ready: false,
  enter: () => {},
  exit: () => {},
};
