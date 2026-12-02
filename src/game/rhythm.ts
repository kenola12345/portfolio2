/**
 * リズムゲームの中身：自分で作った曲（Web Audio で、ドラムとベースを鳴らす。音源ファイルなし＝権利の心配なし）と、
 * その曲から作る譜面（4 レーン）、判定、スコア。ダンサーは、コンボがつながるほど、大きな技を見せる（scene 側が、view.level を見る）。
 * 時計は、音の時計（AudioContext）に合わせる。だから、描画が遅れても、譜面と音はずれない。
 */
import { getAudio, isMuted } from './sound';

/** 遊べる曲（public/audio の mp3）。名前は、画面の文言（neon.arena.tracks）から */
export const TRACKS = [
  { id: 'old-school', file: 'oldschool-hip-hop.mp3' },
  { id: 'stylish', file: 'stylish-hip-hop.mp3' },
  { id: 'chill', file: 'chill-hip-hop.mp3' },
] as const;
export type TrackId = (typeof TRACKS)[number]['id'];
export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];
/** 難易度ごとに、曲が決まっている */
export const TRACK_FOR: Record<Level, TrackId> = { easy: 'chill', medium: 'old-school', hard: 'stylish' };
/** 難易度：音符の多さ（1 秒あたりの上限）、音符どうしの最小の間隔、判定のきびしさ、音符が落ちる速さ */
const LEVEL_CFG: Record<
  Level,
  {
    perSec: number;
    gap: number;
    win: { perfect: number; great: number; ok: number };
    travel: number;
    /** 長押しにする最小の長さ（秒）と、長押しどうしの最小の間隔（秒）。Infinity = 長押しなし */
    holdMin: number;
    holdSpacing: number;
    /** 同時押し（和音）にする音符の割合（いちばん強い音から） */
    chord: number;
    /** ライフの減りやすさ（1 = 標準） */
    drain: number;
  }
> = {
  easy: { perSec: 1.6, gap: 0.3, win: { perfect: 0.075, great: 0.13, ok: 0.2 }, travel: 1.9, holdMin: 0.7, holdSpacing: 7, chord: 0, drain: 0.7 },
  medium: { perSec: 2.8, gap: 0.2, win: { perfect: 0.055, great: 0.1, ok: 0.16 }, travel: 1.6, holdMin: 0.7, holdSpacing: 4, chord: 0.1, drain: 1 },
  hard: { perSec: 3.9, gap: 0.14, win: { perfect: 0.045, great: 0.085, ok: 0.13 }, travel: 1.3, holdMin: 0.7, holdSpacing: 2.4, chord: 0.3, drain: 1.25 },
};
/** 曲のうち、遊ぶ長さ（秒）と、頭につける無音のカウントイン（秒）、最後のフェードアウト（秒） */
const PLAY_SECONDS = 90;
const COUNT_IN = 3;
const FADE = 3;

export const BPM = 104;
export const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const BARS = 34;
/** 譜面が始まる前の、前奏（小節） */
const LEAD_BARS = 2;
export const LANES = 4;
/** コンボによる、点数の倍率：10 コンボごとに 1 倍ずつ上がって、4 倍まで（1x 2x 3x 4x） */
export const multiplier = (combo: number) => Math.min(4, 1 + Math.floor(combo / 10));
/** 音符が、画面の上から判定の線まで落ちる秒数 */

export type Judge = 'perfect' | 'great' | 'ok' | 'miss';
export interface Note {
  t: number;
  lane: number;
  /** 頭（押す瞬間）の判定が済んだか */
  judged: boolean;
  /** 長押し（サステイン）の長さ（秒）。0 = 普通の音符 */
  len: number;
  /** 長押しの状態：on = 押している最中、done = 最後まで押せた、broke = 途中で離した */
  hold?: 'on' | 'done' | 'broke';
  /** 長押しの得点を、ここまで数えた時刻 */
  tick?: number;
}
type Voice = 'kick' | 'snare' | 'hat' | 'bass' | 'stab';
interface Hit {
  t: number;
  voice: Voice;
  /** ベースの音の高さ（Hz） */
  freq?: number;
  done: boolean;
}

/** 曲と譜面を作る（毎回同じ。乱数は使わない） */
function compose() {
  const hits: Hit[] = [];
  const notes: Note[] = [];
  const bassLine = [55, 55, 65.4, 49, 55, 73.4, 65.4, 82.4]; // A の音階（ミニマルなループ）
  const step = BEAT / 2;
  for (let bar = 0; bar < BARS; bar++) {
    const phrase = Math.floor(bar / 4);
    const fill = bar % 4 === 3 && bar >= LEAD_BARS + 2;
    const chart = bar >= LEAD_BARS && bar < BARS - 1;
    for (let s = 0; s < 8; s++) {
      const t = bar * BAR + s * step;
      const kick = s === 0 || s === 3 || (bar % 2 === 1 && s === 5);
      const snare = s === 2 || s === 6;
      const bassHit = (s === 0 || s === 3 || s === 4 || s === 7) && phrase >= 1;
      const hatAccent = s === 1 || s === 5;
      hits.push({ t, voice: 'hat', done: false });
      if (kick) hits.push({ t, voice: 'kick', done: false });
      if (snare) hits.push({ t, voice: 'snare', done: false });
      if (bassHit) hits.push({ t, voice: 'bass', freq: bassLine[(bar * 2 + (s >> 2)) % bassLine.length] * (phrase >= 4 && s >= 4 ? 2 : 1), done: false });
      if (phrase >= 2 && hatAccent) hits.push({ t, voice: 'stab', freq: 220, done: false });
      if (!chart) continue;
      // 譜面：曲の音に合わせて 1 つずつ（同じ瞬間に 2 つは置かない）
      let lane = -1;
      if (fill && s >= 4) lane = [1, 2, 3, 1][s - 4]; // 4 小節目の後半は、スネアの連打
      else if (kick) lane = 0;
      else if (snare) lane = 1;
      else if (phrase >= 2 && hatAccent) lane = 2;
      else if (bassHit && phrase >= 1 && s === 7) lane = 3;
      if (lane >= 0) notes.push({ t, lane, judged: false, len: 0 });
    }
  }
  return { hits, notes, length: BARS * BAR };
}

/**
 * 曲から譜面を作る：低音（キック）・中音（スネア）・高音（ハイハット）の、音の立ち上がりを探して、レーンに割り当てる。
 * 多すぎるときは、しきい値を上げて、1 秒に 3 つほどまで減らす。同じ瞬間に 2 つは置かない。
 */
function chartFromAudio(buf: AudioBuffer, seconds: number, lv: Level) {
  const { perSec, gap, holdMin, holdSpacing, chord } = LEVEL_CFG[lv];
  const sr = buf.sampleRate;
  const ch = buf.getChannelData(0);
  const other = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch;
  const hop = 512;
  const frames = Math.floor((Math.min(buf.duration, seconds) * sr) / hop);
  const band = [new Float32Array(frames), new Float32Array(frames), new Float32Array(frames)];
  // 1 次のフィルターで、3 つの帯域に分ける（低 〜150Hz / 中 / 高 5kHz〜）
  const aLow = 1 - Math.exp((-2 * Math.PI * 150) / sr);
  const aHigh = 1 - Math.exp((-2 * Math.PI * 5000) / sr);
  let lo = 0;
  let hi = 0;
  for (let f = 0; f < frames; f++) {
    let e0 = 0, e1 = 0, e2 = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      const x = (ch[i] + other[i]) * 0.5;
      lo += aLow * (x - lo);
      hi += aHigh * (x - hi);
      const high = x - hi;
      const mid = x - lo - high;
      e0 += lo * lo;
      e1 += mid * mid;
      e2 += high * high;
    }
    band[0][f] = Math.sqrt(e0 / hop);
    band[1][f] = Math.sqrt(e1 / hop);
    band[2][f] = Math.sqrt(e2 / hop);
  }
  const fps = sr / hop;
  type On = { t: number; band: number; v: number; len: number };
  const detect = (mult: number) => {
    const out: On[] = [];
    band.forEach((e, b) => {
      const flux = new Float32Array(frames);
      for (let i = 1; i < frames; i++) {
        let m = 0;
        const from = Math.max(0, i - 8);
        for (let j = from; j < i; j++) m += e[j];
        flux[i] = Math.max(0, e[i] - m / Math.max(1, i - from));
      }
      const win = Math.round(fps);
      let last = -9;
      for (let i = 3; i < frames - 3; i++) {
        let mean = 0;
        const from = Math.max(0, i - win);
        const to = Math.min(frames, i + win);
        for (let j = from; j < to; j++) mean += flux[j];
        mean /= to - from;
        const v = flux[i];
        if (v < mean * mult || v < 0.004) continue;
        let peak = true;
        for (let j = i - 3; j <= i + 3; j++) if (flux[j] > v) peak = false;
        if (!peak || i - last < Math.max(0.2, gap) * fps) continue;
        last = i;
        // 音が伸びている長さ（低音・中音だけ）：頭の音量の半分より大きい間、続くとみなす
        let len = 0;
        if (b < 2 && holdMin < Infinity) {
          let peak = e[i];
          for (let j = i; j < Math.min(frames, i + 4); j++) peak = Math.max(peak, e[j]);
          let j = i + 1;
          while (j < frames && j - i < 1.8 * fps && e[j] >= peak * 0.5) j++;
          len = (j - i) / fps;
        }
        out.push({ t: (i * hop) / sr, band: b, v: v / (mean + 1e-6), len });
      }
    });
    return out.sort((a, b) => a.t - b.t);
  };
  let ons: On[] = [];
  for (const mult of [1.2, 1.4, 1.8, 2.3, 3, 4, 5.5]) {
    ons = detect(mult);
    // 近すぎる音符（難易度ごとの間隔より短い）は、強いほうだけ
    const merged: On[] = [];
    for (const o of ons) {
      const prev = merged[merged.length - 1];
      if (prev && o.t - prev.t < gap) {
        if (o.v > prev.v) merged[merged.length - 1] = o;
      } else merged.push(o);
    }
    ons = merged;
    if (ons.length / Math.min(buf.duration, seconds) <= perSec) break;
  }
  const notes: Note[] = [];
  const busy = [-9, -9, -9, -9]; // 各レーンが、長押しで塞がっている時刻（その間は、同じレーンに置かない）
  const strengths = ons.map((o) => o.v).sort((x, y) => x - y);
  const chordAt = strengths[Math.floor(strengths.length * (1 - chord))] ?? Infinity; // この強さ以上は、和音にする
  let lastLow = -9;
  let lastHold = -99;
  const endOfSong = Math.min(buf.duration, seconds) + COUNT_IN;
  const place = (t: number, want: number, lenWanted: number) => {
    // 長押しは、曲が終わる手前（余白 0.4 秒）までに終える。足りなければ、普通の音符にする
    const room = endOfSong - 0.4 - t;
    const len = lenWanted > 0 && room >= 0.4 ? Math.min(lenWanted, room) : 0;
    // 塞がっているレーンなら、空いているレーンへ（なければ置かない）
    const order = [want, ...[0, 1, 2, 3].filter((l) => l !== want)];
    const lane = order.find((l) => t >= busy[l] + 0.12);
    if (lane === undefined) return -1;
    notes.push({ t, lane, judged: false, len });
    if (len > 0) busy[lane] = t + len;
    return lane;
  };
  for (let k = 0; k < ons.length; k++) {
    const o = ons[k];
    let lane = o.band;
    if (o.band === 0) {
      lane = o.t - lastLow < 0.6 && notes.length && notes[notes.length - 1].lane === 0 ? 3 : 0; // 続くキックは、右のレーンへ
      lastLow = o.t;
    }
    const t = o.t + COUNT_IN;
    let len = 0;
    // 長押し：音が伸びている長さと、次の音符までの空きの、長いほう（ただし、次の音符の手前で終える）
    // 間隔があいたら、低音・中音の音符を長押しにする（そのあいだ、ほかのレーンの音符は続く＝押しながら、別の指で叩く）
    if (o.band < 2 && holdMin < Infinity && t - lastHold >= holdSpacing) {
      len = Math.min(Math.max(o.len - 0.1, holdMin + 0.2), 1.4);
      lastHold = t + len;
    }
    const placed = place(t, lane, len);
    // 和音：強い音は、離れたレーンにもう 1 つ（同じ瞬間）
    if (placed >= 0 && len === 0 && o.v >= chordAt && chord > 0) place(t, (placed + 2) % 4, 0);
  }
  return { notes, length: Math.min(buf.duration, seconds) + COUNT_IN };
}

export interface RhythmView {
  phase: 'ready' | 'play' | 'done';
  now: number;
  notes: readonly Note[];
  combo: number;
  maxCombo: number;
  score: number;
  accuracy: number;
  last: { judge: Judge; at: number } | null;
  pressed: readonly boolean[];
  /** 叩いた瞬間の、光の演出用（レーン・判定・時刻） */
  fx: { lane: number; judge: Judge; at: number }[];
  /** コンボから決まる、ダンサーの「ノリ」の段階（0 = トップロックだけ） */
  level: number;
  length: number;
  /** 音符が上から判定の線まで落ちる秒数（難易度で変わる） */
  travel: number;
  /** ライフ（0〜1）。0 になると、そこで失敗 */
  health: number;
  failed: boolean;
  /** フルコンボ：曲のあいだ、一度もコンボが切れていない（ミスも、的外れな押しも、なし） */
  fullCombo: boolean;
}

export interface RhythmEvents {
  onEnd: (kind: 'won' | 'over', score: number, timeMs: number) => void;
}

export function createRhythm(events: RhythmEvents) {
  let song: { hits: Hit[]; notes: Note[]; length: number } = compose();
  /** 曲の終わり：最後の長押しが終わるまでは、ゲームを終えない */
  let endAt = 0;
  const setEnd = () => {
    endAt = song.notes.reduce((m, n) => Math.max(m, n.t + n.len + 0.5), song.length);
  };
  setEnd();
  let trackBuf: AudioBuffer | null = null;
  let source: AudioBufferSourceNode | null = null;
  const total = () => song.notes.length;
  const view: RhythmView = {
    phase: 'ready',
    now: -1,
    notes: song.notes,
    combo: 0,
    maxCombo: 0,
    score: 0,
    accuracy: 0,
    last: null,
    pressed: [false, false, false, false],
    fx: [],
    level: 0,
    length: song.length,
    travel: LEVEL_CFG.medium.travel,
    health: 0.5,
    failed: false,
    fullCombo: true,
  };
  let drain = 1;
  let win = LEVEL_CFG.medium.win;
  let startAt = 0;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let counts = { perfect: 0, great: 0, ok: 0, miss: 0 };
  const pressed = view.pressed as boolean[];

  const clock = () => {
    const a = getAudio();
    return a ? a.currentTime - startAt - (a.outputLatency || a.baseLatency || 0) : 0;
  };

  // ---- 音（ドラム・ベース・スタブ）----
  function play(h: Hit) {
    const a = getAudio();
    if (!a || !master) return;
    const when = startAt + h.t;
    if (when < a.currentTime - 0.02) return;
    const out = master;
    const env = (g: GainNode, peak: number, len: number) => {
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(peak, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + len);
    };
    if (h.voice === 'kick') {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(42, when + 0.14);
      env(g, 0.9, 0.3);
      o.connect(g).connect(out);
      o.start(when);
      o.stop(when + 0.32);
    } else if (h.voice === 'snare' || h.voice === 'hat') {
      const n = a.createBufferSource();
      n.buffer = noise;
      const f = a.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = h.voice === 'snare' ? 1400 : 7000;
      const g = a.createGain();
      env(g, h.voice === 'snare' ? 0.5 : 0.16, h.voice === 'snare' ? 0.2 : 0.05);
      n.connect(f).connect(g).connect(out);
      n.start(when);
      n.stop(when + 0.25);
      if (h.voice === 'snare') {
        const o = a.createOscillator();
        const og = a.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(220, when);
        o.frequency.exponentialRampToValueAtTime(140, when + 0.1);
        env(og, 0.3, 0.12);
        o.connect(og).connect(out);
        o.start(when);
        o.stop(when + 0.14);
      }
    } else {
      const o = a.createOscillator();
      const f = a.createBiquadFilter();
      const g = a.createGain();
      o.type = h.voice === 'bass' ? 'sawtooth' : 'square';
      o.frequency.value = h.freq ?? 110;
      f.type = 'lowpass';
      f.frequency.value = h.voice === 'bass' ? 420 : 1800;
      env(g, h.voice === 'bass' ? 0.42 : 0.07, h.voice === 'bass' ? 0.24 : 0.09);
      o.connect(f).connect(g).connect(out);
      o.start(when);
      o.stop(when + 0.28);
    }
  }

  function begin() {
    const a = getAudio();
    song.hits.forEach((h) => (h.done = false));
    view.fx.length = 0;
    song.notes.forEach((n) => {
      n.judged = false;
      n.hold = undefined;
      n.tick = undefined;
    });
    counts = { perfect: 0, great: 0, ok: 0, miss: 0 };
    view.combo = view.maxCombo = view.score = view.level = 0;
    view.health = 0.5;
    view.failed = false;
    view.fullCombo = true;
    view.accuracy = 0;
    view.last = null;
    pressed.fill(false);
    view.phase = 'play';
    if (!a) {
      startAt = 0;
      return;
    }
    if (!noise) {
      noise = a.createBuffer(1, a.sampleRate * 0.4, a.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    master?.disconnect();
    master = a.createGain();
    master.gain.value = isMuted() ? 0 : 0.8;
    master.connect(a.destination);
    startAt = a.currentTime + 0.35;
    // 曲のファイルがあるときは、カウントインのあとに流す（最後は、フェードアウト）。なければ、自作のドラムとベース
    source?.stop();
    source = null;
    if (trackBuf) {
      const fade = a.createGain();
      const end = startAt + song.length;
      fade.gain.setValueAtTime(1, end - FADE);
      fade.gain.linearRampToValueAtTime(0, end);
      source = a.createBufferSource();
      source.buffer = trackBuf;
      source.connect(fade).connect(master);
      source.start(startAt + COUNT_IN, 0, song.length - COUNT_IN);
    }
  }

  /** 曲のファイルを読んで、難易度に合う譜面を作る（読んだ曲・作った譜面は覚えておく）。読めなかったら、自作の曲のまま */
  const buffers = new Map<TrackId, Promise<AudioBuffer>>();
  const charts = new Map<string, { notes: Note[]; length: number }>();
  async function load(id: TrackId, lv: Level) {
    win = LEVEL_CFG[lv].win;
    view.travel = LEVEL_CFG[lv].travel;
    drain = LEVEL_CFG[lv].drain;
    const a = getAudio();
    if (!a) return;
    try {
      const file = TRACKS.find((t) => t.id === id)!.file;
      if (!buffers.has(id)) {
        buffers.set(
          id,
          fetch(`${import.meta.env.BASE_URL}audio/${file}`).then(async (r) => {
            if (!r.ok) throw new Error(String(r.status));
            return a.decodeAudioData(await r.arrayBuffer());
          }),
        );
      }
      const buf = await buffers.get(id)!;
      const key = `${id}:${lv}`;
      if (!charts.has(key)) charts.set(key, chartFromAudio(buf, PLAY_SECONDS, lv));
      const chart = charts.get(key)!;
      if (chart.notes.length < 20) throw new Error('chart');
      trackBuf = buf;
      song = { hits: [], notes: chart.notes, length: chart.length };
      (view as { notes: readonly Note[] }).notes = song.notes;
      view.length = song.length;
      setEnd();
    } catch {
      buffers.delete(id);
      trackBuf = null;
      song = compose();
      (view as { notes: readonly Note[] }).notes = song.notes;
      view.length = song.length;
      setEnd();
    }
  }

  /** コンボから決まる、ダンサーの「ノリ」の段階（0 はトップロックだけ） */
  const setLevel = () => {
    view.level = view.combo < 6 ? 0 : view.combo < 14 ? 1 : view.combo < 24 ? 2 : view.combo < 36 ? 3 : view.combo < 50 ? 4 : 5;
  };
  /** ライフを増減（ギターヒーローのように：ミスで大きく減り、正確に叩くと、少しずつ戻る） */
  const heal = (amount: number) => {
    view.health = Math.min(1, Math.max(0, view.health + (amount < 0 ? amount * drain : amount)));
  };
  const judge = (j: Judge, lane: number) => {
    counts[j]++;
    view.last = { judge: j, at: view.now };
    view.fx.push({ lane, judge: j, at: view.now });
    if (view.fx.length > 12) view.fx.shift();
    if (j === 'miss') {
      view.combo = 0;
      view.fullCombo = false;
      heal(-0.08);
    } else {
      view.combo++;
      view.maxCombo = Math.max(view.maxCombo, view.combo);
      const base = j === 'perfect' ? 300 : j === 'great' ? 200 : 100;
      view.score += Math.round(base * multiplier(view.combo));
      heal(j === 'perfect' ? 0.035 : j === 'great' ? 0.022 : 0.006); // 遅い・早いだけの OK は、ほとんど増えない
    }
    const done = counts.perfect + counts.great + counts.ok + counts.miss;
    view.accuracy = done ? (counts.perfect + counts.great * 0.7 + counts.ok * 0.4) / done : 0;
    setLevel();
  };
  /** 音符がないのに押した：コンボが切れて、ライフが減る（判定の数には入れない） */
  const stray = () => {
    view.combo = 0;
    view.fullCombo = false;
    view.last = { judge: 'miss', at: view.now };
    heal(-0.04);
    setLevel();
  };

  return {
    view,
    get total() {
      return total();
    },
    load,
    reset: begin,
    /** レーンを押した瞬間 */
    press(lane: number) {
      if (view.phase !== 'play') return;
      pressed[lane] = true;
      let best: Note | null = null;
      for (const n of song.notes) {
        if (n.judged || n.lane !== lane) continue;
        if (n.t - view.now > win.ok) break;
        if (Math.abs(n.t - view.now) <= win.ok && (!best || Math.abs(n.t - view.now) < Math.abs(best.t - view.now))) best = n;
      }
      if (!best) {
        // 最初の音符が来るまでは、いくら押しても、ペナルティなし（ウォームアップ）
        if (song.notes.length && view.now >= song.notes[0].t - win.ok) stray();
        return;
      }
      best.judged = true;
      if (best.len > 0) best.hold = 'on'; // 長押し：離すまで（最後まで）押し続ける
      const d = Math.abs(best.t - view.now);
      judge(d <= win.perfect ? 'perfect' : d <= win.great ? 'great' : 'ok', lane);
    },
    release(lane: number) {
      pressed[lane] = false;
    },
    /** 毎フレーム：時計を進め、音を先に仕込み、通りすぎた音符をミスにする */
    step() {
      if (view.phase !== 'play') return;
      const a = getAudio();
      view.now = a ? clock() : view.now + 1 / 60;
      if (master) master.gain.value = isMuted() ? 0 : 0.8;
      if (a) {
        const ahead = view.now + 0.6;
        for (const h of song.hits) {
          if (h.done) continue;
          if (h.t > ahead) break;
          h.done = true;
          play(h);
        }
      }
      for (const n of song.notes) {
        if (n.hold === 'on') {
          // 長押し中：頭を叩けた時点で「叩けた」扱い。押している間は、時間に比例して点が入り続ける。
          // 最後まで（8 割以上）押せたら、ボーナス。途中で離しても、ミスにはならない
          const to = Math.min(view.now, n.t + n.len);
          const from = n.tick ?? n.t;
          if (pressed[n.lane] && to > from) view.score += Math.round(200 * (to - from) * multiplier(view.combo));
          n.tick = to;
          if (view.now >= n.t + n.len || !pressed[n.lane]) {
            n.hold = 'done';
            const held = Math.min(1, (to - n.t) / n.len);
            if (held >= 0.8) view.score += Math.round(150 * multiplier(view.combo));
            if (held >= 0.5) {
              heal(0.03 * held);
              view.fx.push({ lane: n.lane, judge: 'perfect', at: view.now });
            }
          }
          continue;
        }
        if (n.judged) continue;
        if (n.t > view.now - win.ok) break;
        n.judged = true;
        judge('miss', n.lane);
      }
      if (view.health <= 0) {
        // ライフが 0：失敗。曲を止めて、結果へ
        view.failed = true;
        view.phase = 'done';
        source?.stop();
        source = null;
        events.onEnd('over', view.score, Math.round(Math.max(view.now, 0) * 1000));
        return;
      }
      if (view.now > endAt) {
        view.phase = 'done';
        events.onEnd(view.accuracy >= 0.5 ? 'won' : 'over', view.score, Math.round(song.length * 1000));
      }
    },
    stop() {
      view.phase = 'ready';
      source?.stop();
      source = null;
      master?.disconnect();
      master = null;
    },
  };
}

export type Rhythm = ReturnType<typeof createRhythm>;
