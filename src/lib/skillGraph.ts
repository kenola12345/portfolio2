import { albums } from '../data/albums';
import { skillGroups, tagAliases } from '../data/skillMap';
import type { L10n, Lang } from '../data/types';

/**
 * スキルの星座のデータを作る（ビルド時に 1 回）。
 * - 項目の表示名は、スキル一覧の表記のまま（実践項目は日本語訳も一覧から引く）。
 * - 線は「同じ制作実績・職歴のタグに、いっしょに出てくる技術」同士につなぐ（実際の使われ方）。
 * - 位置は、グループごとの中心へ寄せながら、文字どうしが重ならないように押し合う簡単な計算で決める。
 */
export interface SkillNode {
  id: string;
  label: L10n;
  group: string;
  /** 星座の中での位置（%） */
  x: number;
  y: number;
  /** どの制作実績・職歴で使ったか */
  usedIn: L10n[];
}
export interface SkillEdge {
  a: string;
  b: string;
}

const skillsAlbum = albums.find((a) => a.slug === 'skills');
const jaOf = new Map<string, string>();
skillsAlbum?.tracks.forEach((t) => t.bullets?.forEach((b) => jaOf.set(b.en, b.ja)));

const W = 1000;
const H = 720;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

let cache: { nodes: SkillNode[]; edges: SkillEdge[] } | null = null;

export function buildSkillGraph() {
  if (cache) return cache;
  const rand = rng(7);

  const nodes = skillGroups.flatMap((g) =>
    g.items.map((name) => ({
      id: name,
      label: { en: name, ja: jaOf.get(name) ?? name } as L10n,
      group: g.id,
      x: 0,
      y: 0,
      usedIn: [] as L10n[],
    })),
  );
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // 使われ方：制作実績と職歴のタグから
  const edgeKeys = new Set<string>();
  const edges: SkillEdge[] = [];
  for (const album of albums) {
    if (album.slug !== 'projects' && album.slug !== 'work') continue;
    for (const track of album.tracks) {
      const ids = Array.from(new Set((track.tags ?? []).map((t) => tagAliases[t] ?? t).filter((t) => byId.has(t))));
      ids.forEach((id) => byId.get(id)!.usedIn.push(track.title));
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = [ids[i], ids[j]].sort().join('|');
          if (edgeKeys.has(key)) continue;
          edgeKeys.add(key);
          edges.push({ a: ids[i], b: ids[j] });
        }
      }
    }
  }

  // 配置
  const groupOf = new Map(skillGroups.map((g) => [g.id, g]));
  const boxes = nodes.map((n) => {
    const g = groupOf.get(n.group)!;
    return {
      n,
      w: (n.label.en.length * 7.3 + 42) / 1.2,
      h: 27,
      cx: g.center[0] * W + (rand() - 0.5) * 120,
      cy: g.center[1] * H + (rand() - 0.5) * 90,
      tx: g.center[0] * W,
      ty: g.center[1] * H,
    };
  });
  for (let iter = 0; iter < 3000; iter++) {
    for (const b of boxes) {
      b.cx += (b.tx - b.cx) * 0.003;
      b.cy += (b.ty - b.cy) * 0.003;
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = (a.w + b.w) / 2 + 14 - Math.abs(a.cx - b.cx);
        const oy = (a.h + b.h) / 2 + 14 - Math.abs(a.cy - b.cy);
        if (ox > 0 && oy > 0) {
          // 重なりが小さい向きへ、押し離す
          if (ox < oy) {
            const s = (a.cx < b.cx ? -1 : 1) * ox * 0.5;
            a.cx += s;
            b.cx -= s;
          } else {
            const s = (a.cy < b.cy ? -1 : 1) * oy * 0.5;
            a.cy += s;
            b.cy -= s;
          }
        }
      }
    }
    for (const b of boxes) {
      b.cx = Math.min(W - b.w / 2 - 6, Math.max(b.w / 2 + 6, b.cx));
      b.cy = Math.min(H - 20, Math.max(20, b.cy));
    }
  }
  boxes.forEach((b) => {
    b.n.x = +((b.cx / W) * 100).toFixed(2);
    b.n.y = +((b.cy / H) * 100).toFixed(2);
  });

  cache = { nodes, edges };
  return cache;
}

export const skillViewBox = { w: W, h: H };
export type { Lang };
