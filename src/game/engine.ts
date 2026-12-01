/**
 * アリーナ（3D 対戦格闘）の、描画を持たない対戦エンジン。ルールと数値は、アーケード筐体のゲーム（home/arcade-game.ts）と同じ：
 * 足場の上で戦い、ダメージ（%）が溜まるほど遠くへ吹き飛ばされ、画面外に出たら 1 ストック失う。攻撃は弱（速い・短い）と強（遅い・長い・大きく飛ばす）。
 * CPU 3 人 → ボスの順に勝ち抜く。ストックは 3 つで、挑戦の間ずっと続く。
 *
 * 座標は論理単位（横 240 くらい。床の高さ y = 168）で、60 フレーム/秒の固定刻みで進める。3D への変換は、描画側が行う。
 */

export const STAGE = { x0: 40, x1: 200, y: 168 };
export interface Platform {
  x0: number;
  x1: number;
  y: number;
}

/** ステージの形（空中の足場の配置）。ラウンドごとに変わる。足場は下からすり抜けられ、「下」で降りられる */
export const LAYOUTS: { name: string; plats: Platform[]; color: string }[] = [
  { name: 'MIDDLE', plats: [{ x0: 94, x1: 146, y: 118 }], color: '#e8742a' },
  {
    name: 'SIDES',
    plats: [
      { x0: 50, x1: 98, y: 124 },
      { x0: 142, x1: 190, y: 124 },
    ],
    color: '#3d9f6a',
  },
  {
    name: 'BATTLEFIELD',
    plats: [
      { x0: 50, x1: 96, y: 128 },
      { x0: 144, x1: 190, y: 128 },
      { x0: 96, x1: 144, y: 92 },
    ],
    color: '#f2e23a',
  },
  { name: 'FLAT', plats: [], color: '#5b8def' },
];
/** この外に出たらやられる */
const BLAST = { left: -60, right: 300, top: -110, bottom: 300 };

export type InputKey = 'left' | 'right' | 'jump' | 'down' | 'light' | 'heavy';
export type SoundName = 'jump' | 'light' | 'heavy' | 'hit' | 'smash' | 'ko' | 'round' | 'win' | 'over';
type MoveKind = 'light' | 'heavy';

/** いる場所（床・足場・空中）と、弱・強で、出るブレイクダンスの技が変わる。当たり判定と数値は、弱・強のまま */
export type Area = 'floor' | 'platform' | 'air';
export type MoveName = 'windmill' | 'flare' | 'headspin' | 'freeze' | 'airflare' | 'airwindmill';
export const MOVE_BY_AREA: Record<Area, Record<MoveKind, MoveName>> = {
  floor: { light: 'windmill', heavy: 'flare' },
  platform: { light: 'windmill', heavy: 'flare' }, // 足場でも、床と同じ技
  air: { light: 'airflare', heavy: 'airwindmill' },
};
export type Phase = 'intro' | 'fight' | 'clear' | 'over' | 'won';

interface Input {
  left: boolean;
  right: boolean;
  jump: boolean;
  down: boolean;
  light: boolean;
  heavy: boolean;
}
const noInput = (): Input => ({ left: false, right: false, jump: false, down: false, light: false, heavy: false });

/** 攻撃 2 種。startup = 発生まで / active = 持続 / recovery = 硬直（フレーム）。reach = 届く距離 */
export const MOVES = {
  light: { startup: 4, active: 4, recovery: 9, reach: 15, hitH: 10, yOff: 15, dmg: 4, base: 1.7, scale: 0.02, stun: 12, stop: 3 },
  heavy: { startup: 13, active: 5, recovery: 21, reach: 27, hitH: 12, yOff: 11, dmg: 12, base: 3.1, scale: 0.05, stun: 22, stop: 7 },
} as const;

/**
 * 技ごとの当たり判定：見た目に合わせた大きさ。ダンサーの手足の先（bone_304・404・106・206）が、技のあいだに動く範囲を測った値
 *   reach = 体の中心から、手足の先がいちばん遠くへ出る距離 / yMin〜yMax = 足もとから、手足の先がある高さ（すべて、ゲームの座標。モデル 1 = 約 14.8）
 * 以前は、弱・強ごとの 1 つの箱（胸の高さ）だったので、床をはう技では、足のあるところに当たり判定がなかった
 */
export const HITBOX: Record<MoveName, { reach: number; yMin: number; yMax: number }> = {
  windmill: { reach: 16, yMin: 0, yMax: 19 },
  flare: { reach: 17.5, yMin: 0, yMax: 22 },
  airflare: { reach: 15.5, yMin: 1, yMax: 25 },
  airwindmill: { reach: 16.5, yMin: 0, yMax: 28 },
  headspin: { reach: 16, yMin: 4, yMax: 22 },
  freeze: { reach: 12, yMin: 3, yMax: 25 },
};

export interface Fighter {
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  onGround: boolean;
  jumps: number;
  percent: number;
  stocks: number;
  hitstun: number;
  invuln: number;
  drop: number;
  respawn: number;
  out: boolean;
  atk: { kind: MoveKind; t: number; hit: boolean; move: MoveName } | null;
  prev: Input;
  color: string;
  kbMul: number;
  dmgMul: number;
  flash: number;
  ai: { next: number; hold: Input } | null;
}

interface Opponent {
  name: string;
  stocks: number;
  react: number;
  aggr: number;
  color: string;
  scale: number;
  kbMul: number;
  dmgMul: number;
  layout: number;
}

export const OPPONENTS: Opponent[] = [
  { name: 'CPU 1', stocks: 2, react: 26, aggr: 0.45, color: '#d9453d', scale: 1, kbMul: 1, dmgMul: 0.9, layout: 0 },
  { name: 'CPU 2', stocks: 2, react: 17, aggr: 0.62, color: '#e8ecf6', scale: 1, kbMul: 1, dmgMul: 1, layout: 1 },
  { name: 'CPU 3', stocks: 2, react: 11, aggr: 0.78, color: '#7157ff', scale: 1, kbMul: 0.95, dmgMul: 1.1, layout: 2 },
  { name: 'BOSS', stocks: 3, react: 7, aggr: 0.9, color: '#f2b134', scale: 1.28, kbMul: 0.72, dmgMul: 1.35, layout: 3 },
];

export interface Fx {
  /** 当たり・やられの火花（論理座標） */
  type: 'hit' | 'ko';
  x: number;
  y: number;
  color: string;
  strong: boolean;
}

export interface EngineEvents {
  onSound?: (name: SoundName) => void;
  onFx?: (fx: Fx) => void;
  /** 得点・ライフ・ラウンドなどの表示を更新するとき */
  onHud?: () => void;
  /** 技が当たったとき（名前・ダメージ・打ったのが自分か） */
  onMove?: (move: MoveName, damage: number, byPlayer: boolean) => void;
  /** クリアまたはゲームオーバーになったとき。timeMs はゲーム内の時間 */
  onEnd: (result: 'won' | 'over', score: number, timeMs: number) => void;
}

export interface Engine {
  /** 1 フレーム（1/60 秒）進める */
  step: () => void;
  reset: () => void;
  setInput: (key: InputKey, down: boolean) => void;
  readonly view: {
    phase: Phase;
    phaseT: number;
    round: number;
    roundName: string;
    score: number;
    frame: number;
    hitstop: number;
    shake: number;
    plats: Platform[];
    accent: string;
    player: Fighter;
    cpu: Fighter;
  };
}

export function createEngine(events: EngineEvents): Engine {
  const input = noInput();
  let player!: Fighter;
  let cpu!: Fighter;
  let round = 0;
  let score = 0;
  let phase: Phase = 'intro';
  let phaseT = 0;
  let hitstop = 0;
  let shake = 0;
  let frame = 0;
  let plats: Platform[] = LAYOUTS[0].plats;
  let accent: string = LAYOUTS[0].color;
  const rand = Math.random;

  function makeFighter(color: string, scale = 1): Fighter {
    return {
      x: 120,
      y: STAGE.y,
      w: Math.round(12 * scale),
      h: Math.round(22 * scale),
      scale,
      vx: 0,
      vy: 0,
      face: 1,
      onGround: true,
      jumps: 2,
      percent: 0,
      stocks: 3,
      hitstun: 0,
      invuln: 0,
      drop: 0,
      respawn: 0,
      out: false,
      atk: null,
      prev: noInput(),
      color,
      kbMul: 1,
      dmgMul: 1,
      flash: 0,
      ai: null,
    };
  }

  function place(f: Fighter, x: number, face: 1 | -1) {
    f.x = x;
    f.y = STAGE.y;
    f.vx = 0;
    f.vy = 0;
    f.face = face;
    f.onGround = true;
    f.jumps = 2;
    f.hitstun = 0;
    f.atk = null;
  }

  function startRound() {
    const o = OPPONENTS[round];
    const c = makeFighter(o.color, o.scale);
    c.stocks = o.stocks;
    c.kbMul = o.kbMul;
    c.dmgMul = o.dmgMul;
    c.ai = { next: 0, hold: noInput() };
    cpu = c;
    plats = LAYOUTS[o.layout].plats;
    accent = LAYOUTS[o.layout].color;
    player.percent = 0;
    place(player, 88, 1);
    place(c, 152, -1);
    player.invuln = 0;
    phase = 'intro';
    phaseT = 0;
    events.onSound?.('round');
    events.onHud?.();
  }

  function reset() {
    player = makeFighter('#5b8def');
    player.stocks = 3;
    round = 0;
    score = 0;
    frame = 0;
    hitstop = 0;
    shake = 0;
    for (const k of Object.keys(input) as InputKey[]) input[k] = false;
    startRound();
  }

  type Box = { x: number; y: number; w: number; h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const platformUnder = (f: Fighter) => plats.find((pl) => Math.abs(f.y - pl.y) <= 0.5 && f.x > pl.x0 && f.x < pl.x1) ?? null;
  const hurtbox = (f: Fighter): Box => ({ x: f.x - f.w / 2, y: f.y - f.h, w: f.w, h: f.h });

  function hitbox(f: Fighter): Box | null {
    if (!f.atk) return null;
    const m = MOVES[f.atk.kind];
    if (f.atk.t <= m.startup || f.atk.t > m.startup + m.active) return null;
    const hb = HITBOX[f.atk.move];
    const reach = hb.reach * f.scale;
    // 体の中心から、前へ reach の長さ（手足が回るので、後ろには出さない）
    const x = f.face > 0 ? f.x : f.x - reach;
    return { x, y: f.y - hb.yMax * f.scale, w: reach, h: (hb.yMax - hb.yMin) * f.scale };
  }

  function tryHit(att: Fighter, def: Fighter) {
    if (!att.atk || att.atk.hit || def.out || def.respawn > 0 || def.invuln > 0) return;
    const box = hitbox(att);
    if (!box || !overlap(box, hurtbox(def))) return;
    const m = MOVES[att.atk.kind];
    att.atk.hit = true;
    def.percent += m.dmg * att.dmgMul;
    const kb = (m.base + def.percent * m.scale) * def.kbMul;
    def.vx = att.face * kb;
    def.vy = -(kb * 0.45 + 0.9);
    def.onGround = false;
    def.face = (att.face * -1) as 1 | -1;
    def.hitstun = Math.round(m.stun + kb * 2.5);
    def.atk = null;
    def.flash = 6;
    hitstop = Math.max(hitstop, m.stop);
    shake = att.atk.kind === 'heavy' ? 5 : 2;
    events.onFx?.({ type: 'hit', x: def.x, y: def.y - def.h * 0.55, color: '#ffffff', strong: att.atk.kind === 'heavy' });
    events.onMove?.(att.atk.move, Math.round(m.dmg * att.dmgMul), att === player);
    events.onSound?.(kb > 5.5 ? 'smash' : att.atk.kind === 'heavy' ? 'heavy' : 'hit');
  }

  function control(f: Fighter, inp: Input) {
    const pressed = (k: InputKey) => inp[k] && !f.prev[k];
    const canAct = f.hitstun <= 0 && !f.atk && f.respawn <= 0 && !f.out;
    if (canAct) {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const accel = f.onGround ? 0.45 : 0.13;
      const max = f.onGround ? 1.55 : 1.35;
      if (dir) {
        f.vx += dir * accel;
        f.vx = Math.max(-max, Math.min(max, f.vx));
        f.face = dir > 0 ? 1 : -1;
      }
      if (inp.down && f.onGround && platformUnder(f)) {
        f.drop = 14;
        f.onGround = false;
        f.vy = Math.max(f.vy, 1);
      }
      if (pressed('jump') && f.jumps > 0) {
        f.vy = f.onGround ? -4.7 : -4.2;
        f.jumps--;
        f.onGround = false;
        events.onSound?.('jump');
      }
      const area: Area = !f.onGround ? 'air' : platformUnder(f) ? 'platform' : 'floor';
      if (pressed('light')) f.atk = { kind: 'light', t: 0, hit: false, move: MOVE_BY_AREA[area].light };
      else if (pressed('heavy')) f.atk = { kind: 'heavy', t: 0, hit: false, move: MOVE_BY_AREA[area].heavy };
      if (f.atk) events.onSound?.(f.atk.kind === 'heavy' ? 'heavy' : 'light');
    }
    f.prev = { ...inp };
  }

  function physics(f: Fighter) {
    if (f.respawn > 0 || f.out) return;
    if (f.invuln > 0) f.invuln--;
    if (f.drop > 0) f.drop--;
    if (f.flash > 0) f.flash--;
    if (f.atk) {
      f.atk.t++;
      const m = MOVES[f.atk.kind];
      if (f.atk.t >= m.startup + m.active + m.recovery) f.atk = null;
      if (f.onGround) f.vx *= 0.6;
    }
    if (f.hitstun > 0) f.hitstun--;
    if (f.onGround && f.hitstun <= 0) f.vx *= 0.8;
    else f.vx *= f.onGround ? 0.9 : 0.992;
    if (Math.abs(f.vx) < 0.02) f.vx = 0;
    f.vy = Math.min(f.vy + 0.23, 5.4);
    const prevY = f.y;
    f.x += f.vx;
    f.y += f.vy;
    f.onGround = false;
    if (f.vy >= 0) {
      for (const p of [STAGE, ...plats]) {
        if (p !== STAGE && f.drop > 0) continue;
        const over = f.x + f.w / 2 > p.x0 && f.x - f.w / 2 < p.x1;
        if (over && prevY <= p.y + 0.5 && f.y >= p.y) {
          f.y = p.y;
          f.vy = 0;
          f.onGround = true;
          f.jumps = 2;
          break;
        }
      }
    }
  }

  function aiInput(c: Fighter, p: Fighter, o: Opponent): Input {
    const brain = c.ai!;
    if (frame < brain.next) {
      const held = { ...brain.hold };
      brain.hold.jump = false;
      brain.hold.light = false;
      brain.hold.heavy = false;
      return held;
    }
    brain.next = frame + Math.max(3, Math.round(o.react * (0.6 + rand() * 0.8)));
    const h = noInput();
    const dx = p.x - c.x;
    const dist = Math.abs(dx);
    const toward = dx > 0 ? 'right' : 'left';
    const away = dx > 0 ? 'left' : 'right';
    const overStage = c.x > STAGE.x0 - 2 && c.x < STAGE.x1 + 2;
    if (!overStage || c.y > STAGE.y + 6) {
      const center = (STAGE.x0 + STAGE.x1) / 2;
      h[c.x < center ? 'right' : 'left'] = true;
      if (c.vy > 0.5 && c.jumps > 0 && c.y > STAGE.y - 4) h.jump = true;
      brain.hold = h;
      return h;
    }
    const lm = HITBOX.windmill.reach * c.scale + 6;
    const hm = HITBOX.flare.reach * c.scale + 6;
    const pm = p.atk ? MOVES[p.atk.kind] : null;
    const playerRecovering = p.hitstun > 0 || (pm && p.atk && p.atk.t > pm.startup + pm.active);
    const edgeRight = c.x > STAGE.x1 - 10;
    const edgeLeft = c.x < STAGE.x0 + 10;
    if (playerRecovering && dist < hm) {
      if (rand() < 0.4 + o.aggr * 0.55) h[dist < lm ? 'light' : 'heavy'] = true;
      else h[toward] = true;
    } else if (dist < lm && rand() < o.aggr) {
      h.light = true;
    } else if (dist < hm && dist >= lm && rand() < o.aggr * 0.55) {
      h.heavy = true;
    } else if (dist > hm + 12) {
      h[toward] = rand() < 0.5 + o.aggr * 0.5;
    } else {
      const r = rand();
      if (r < 0.35) h[toward] = true;
      else if (r < 0.65) h[away] = true;
    }
    if (p.y < c.y - 34 && rand() < 0.35 * o.aggr) h.jump = true;
    const onSoft = c.onGround && !!platformUnder(c);
    if (onSoft && ((p.y > c.y + 20 && rand() < 0.5 + o.aggr * 0.5) || rand() < 0.05)) h.down = true;
    if ((h.right && edgeRight) || (h.left && edgeLeft)) {
      h.right = false;
      h.left = false;
    }
    brain.hold = h;
    return h;
  }

  function checkKO(f: Fighter, isPlayer: boolean) {
    if (f.out || f.respawn > 0) return;
    if (f.x < BLAST.left || f.x > BLAST.right || f.y > BLAST.bottom || f.y < BLAST.top) {
      f.stocks--;
      events.onSound?.('ko');
      shake = 8;
      events.onFx?.({ type: 'ko', x: Math.max(10, Math.min(230, f.x)), y: Math.max(10, Math.min(230, f.y)), color: f.color, strong: true });
      if (!isPlayer) score += 300;
      events.onHud?.();
      f.out = f.stocks <= 0;
      if (!f.out) f.respawn = 70;
      f.atk = null;
    }
  }

  function respawn(f: Fighter) {
    f.percent = 0;
    place(f, 120, f.face);
    f.y = 20;
    f.onGround = false;
    f.invuln = 110;
  }

  const timeMs = () => Math.round((frame * 1000) / 60);

  function step() {
    if (hitstop > 0) {
      hitstop--;
      return;
    }
    if (shake > 0) shake = Math.max(0, shake - 0.5);
    const p = player;
    const c = cpu;
    frame++;
    phaseT++;

    if (phase === 'intro') {
      if (phaseT >= 100) {
        phase = 'fight';
        phaseT = 0;
      }
      return;
    }
    if (phase === 'clear') {
      if (phaseT >= 120) {
        round++;
        if (round >= OPPONENTS.length) {
          score += p.stocks * 500;
          phase = 'won';
          phaseT = 0;
          events.onHud?.();
          events.onSound?.('win');
          events.onEnd('won', score, timeMs());
        } else {
          startRound();
        }
      }
      return;
    }
    if (phase === 'over' || phase === 'won') return;

    const o = OPPONENTS[round];
    control(p, input);
    control(c, aiInput(c, p, o));
    physics(p);
    physics(c);
    tryHit(p, c);
    tryHit(c, p);
    checkKO(p, true);
    checkKO(c, false);
    for (const f of [p, c]) {
      if (f.respawn > 0) {
        f.respawn--;
        if (f.respawn === 0) respawn(f);
      }
    }
    for (const [a, b] of [
      [p, c],
      [c, p],
    ] as const) {
      if (a.onGround && !a.atk && a.hitstun <= 0 && Math.abs(a.vx) < 0.3 && a.respawn <= 0) a.face = b.x >= a.x ? 1 : -1;
    }
    if (c.out) {
      score += 500;
      events.onHud?.();
      phase = 'clear';
      phaseT = 0;
      events.onSound?.('win');
    } else if (p.out) {
      phase = 'over';
      phaseT = 0;
      events.onSound?.('over');
      events.onEnd('over', score, timeMs());
    }
  }

  reset();

  return {
    step,
    reset,
    setInput: (key, down) => {
      input[key] = down;
    },
    get view() {
      return { phase, phaseT, round, roundName: OPPONENTS[Math.min(round, OPPONENTS.length - 1)].name, score, frame, hitstop, shake, plats, accent, player, cpu };
    },
  };
}
