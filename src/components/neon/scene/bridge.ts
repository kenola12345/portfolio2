import type { Engine, Fx } from '../arena/engine';

/**
 * 3D の舞台（scene/index.ts）と、アリーナの操作・画面（arena/）をつなぐ。
 * 舞台は常に 1 つで、アリーナに入るときだけ、エンジンを渡して「アリーナの状態」にする。
 */
export interface ArenaHost {
  engine: Engine;
  /** 経過秒ぶん、エンジンを進める（固定刻みで） */
  tick: (dt: number) => void;
}

export const bridge: {
  ready: boolean;
  enter: (host: ArenaHost) => void;
  exit: () => void;
  fx: (fx: Fx) => void;
} = {
  ready: false,
  enter: () => {},
  exit: () => {},
  fx: () => {},
};
