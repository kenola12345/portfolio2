/**
 * アーケードゲームのランキング（Firebase の Firestore に保存）。
 * 設定（PUBLIC_FIREBASE_*）がないときは無効になり、ゲームだけが遊べる。
 * Firebase は重いので、ランキングを使うときまで読み込まない。
 */
export interface Entry {
  name: string;
  score: number;
  /** クリアまでの時間（ミリ秒） */
  /** 正確さ（0〜100 の整数、%）*/
  accuracy: number;
  /** 最大コンボ */
  maxCombo: number;
}

const env = import.meta.env;
const config = {
  apiKey: env.PUBLIC_FIREBASE_API_KEY,
  projectId: env.PUBLIC_FIREBASE_PROJECT_ID,
  appId: env.PUBLIC_FIREBASE_APP_ID,
};

/** 難易度ごとに、別のランキング */
export type BoardLevel = 'easy' | 'medium' | 'hard';
const collectionOf = (lv: BoardLevel) => `leaderboard_${lv}`;
const mockKey = (lv: BoardLevel) => `arcade-leaderboard-mock-${lv}`;
/** 開発中だけ、?lbmock を付けると Firebase の代わりにブラウザ内の保存で試せる */
const useMock = () => import.meta.env.DEV && new URLSearchParams(location.search).has('lbmock');

export const NAME_MAX = 12;
export const leaderboardEnabled = () => useMock() || Boolean(config.apiKey && config.projectId && config.appId);

/** 前後の空白を除き、空白の連続を 1 つにし、制御文字を消して、12 文字までにする */
export function cleanName(raw: string): string {
  return Array.from(raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim())
    .slice(0, NAME_MAX)
    .join('');
}

/** 点数が高い順、同点なら正確さが高い順 */
const byRank = (a: Entry, b: Entry) => b.score - a.score || b.accuracy - a.accuracy;

let dbPromise: Promise<{
  db: import('firebase/firestore/lite').Firestore;
  fs: typeof import('firebase/firestore/lite');
}> | null = null;

function getDb() {
  dbPromise ??= (async () => {
    const [{ initializeApp, getApps }, fs] = await Promise.all([import('firebase/app'), import('firebase/firestore/lite')]);
    const app = getApps()[0] ?? initializeApp(config);
    return { db: fs.getFirestore(app), fs };
  })();
  return dbPromise;
}

function readMock(lv: BoardLevel): Entry[] {
  try {
    return (JSON.parse(localStorage.getItem(mockKey(lv)) ?? '[]') as Partial<Entry>[]).filter(
      (e): e is Entry => typeof e.accuracy === 'number' && typeof e.maxCombo === 'number', // 古い形式の記録は、読み飛ばす
    );
  } catch {
    return [];
  }
}

export async function submitScore(entry: Entry, lv: BoardLevel): Promise<void> {
  const name = cleanName(entry.name);
  if (!name) throw new Error('name');
  if (useMock()) {
    localStorage.setItem(mockKey(lv), JSON.stringify([...readMock(lv), { ...entry, name }]));
    return;
  }
  const { db, fs } = await getDb();
  await fs.addDoc(fs.collection(db, collectionOf(lv)), {
    name,
    score: entry.score,
    accuracy: entry.accuracy,
    maxCombo: entry.maxCombo,
    createdAt: fs.serverTimestamp(),
  });
}

/** 上位 10 件。同点の並びをそろえるため、点数の上位 50 件を取ってから、時間で並べ直す */
export async function topEntries(lv: BoardLevel, count = 10): Promise<Entry[]> {
  if (useMock()) return readMock(lv).sort(byRank).slice(0, count);
  // 設定がないときは、記録がないものとして空のランキングを見せる
  if (!leaderboardEnabled()) return [];
  const { db, fs } = await getDb();
  const snap = await fs.getDocs(fs.query(fs.collection(db, collectionOf(lv)), fs.orderBy('score', 'desc'), fs.limit(50)));
  return snap.docs
    .map((d) => d.data())
    .filter((d) => typeof d.name === 'string' && typeof d.score === 'number' && typeof d.accuracy === 'number')
    .map((d) => ({ name: String(d.name), score: Number(d.score), accuracy: Number(d.accuracy), maxCombo: Number(d.maxCombo ?? 0) }))
    .sort(byRank)
    .slice(0, count);
}
