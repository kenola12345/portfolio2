/** 表示言語 */
export type Lang = 'en' | 'ja';

/** 英日両方の文言。画面に出る文字列はすべてこの形で持つ */
export type L10n = Record<Lang, string>;

/** アルバムの種別ラベル（音楽アプリの ALBUM / EP / SINGLE に合わせる） */
export type AlbumType = 'ALBUM' | 'EP' | 'SINGLE';

export type AlbumSlug = 'projects' | 'work' | 'skills' | 'contact';

/** トラック = アルバム内の 1 項目（プロジェクト 1 件、職歴 1 件など） */
export interface Track {
  /** #アンカーと Now Playing の識別に使う */
  slug: string;
  title: L10n;
  /** トラックリストの「再生時間」列に出す文字（年・在籍期間・件数など）。未確定なら省略 */
  meta?: L10n;
  /** 技術名など。翻訳しない */
  tags?: string[];
  /** 一覧の 1 行に出す、ごく短い説明（なければ description） */
  summary?: L10n;
  description?: L10n;
  bullets?: L10n[];
  /** width / height は実寸。開閉アニメーションが画像の高さを先に知るために必須 */
  images?: { src: string; alt: L10n; width: number; height: number }[];
  /** ホームのスライダーのカードに使う画像。守秘のためスクリーンショットを載せない案件で使う（なければ images の 1 枚目） */
  cover?: { src: string; alt: L10n };
  links?: { label: L10n; href: string }[];
  /** true のとき、この案件の上では、専用のカーソル（点と点線の輪）を出す（ホバーできるマウスだけ） */
  cursor?: boolean;
  /** 何枚目のディスクか（1 から）。省略は 1。アルバムに discs があるときだけ使う */
  disc?: number;
  /**
   * 制作実績の詳細ページ用。本人から実際の内容をもらうまで、空のまま（推測で書かない）。
   * 入っている項目だけが、詳細ページに出る
   */
  detail?: ProjectDetail;
}

export interface ProjectDetail {
  /** 課題と動機 */
  problem?: L10n;
  /** 自分の担当 */
  contribution?: L10n;
  /** 技術的な実装（箇条書き） */
  implementation?: L10n[];
  /** アーキテクチャ図 */
  architecture?: { src: string; alt: L10n; width: number; height: number }[];
  /** 困難だったことと、どう解決したか */
  challenges?: { challenge: L10n; solution: L10n }[];
}

/** アルバム = ポートフォリオの 1 セクション。ホームでは 3D レコードとして並ぶ */
export interface Album {
  slug: AlbumSlug;
  type: AlbumType;
  title: L10n;
  /** メタ行に出す年。実際の年が分かるまでは省略する（推測で入れない） */
  year?: number;
  /** ホームでレコードにホバーしたときに出す、何についてのレコードかの一言説明 */
  blurb: L10n;
  /** ヘッダーのグラデーションとホームの光の色 */
  accent: string;
  /** レコード中央ラベルに貼る画像 */
  cover: string;
  /** ディスクが複数あるアルバム（例：Disc 1 = 職歴、Disc 2 = 学歴）。要素の順がディスク番号 */
  discs?: { title: L10n }[];
  linerNotes?: L10n;
  tracks: Track[];
}

export type SocialKind = 'github' | 'linkedin' | 'email';

/** アーティスト = 本人。About ページ（アーティストプロフィール）の内容 */
export interface Artist {
  name: L10n;
  tagline: L10n;
  bio: L10n;
  /** ホームでアーティストのレコードにホバーしたときの一言説明 */
  shelfBlurb: L10n;
  /** 紹介カードの下に並べる短い項目（拠点・言語・学歴など） */
  facts: { label: L10n; value: L10n }[];
  banner: string;
  /** ホームの「Artist」レコードのラベル画像 */
  portrait: string;
  accent: string;
  socials: { kind: SocialKind; label: L10n; href: string }[];
  /** 「人気の曲」に出すトラック */
  popular: { album: AlbumSlug; track: string }[];
}
