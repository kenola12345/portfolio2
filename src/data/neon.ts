import type { L10n } from './types';

/** NEON GRID デザインだけで使う文言（ナビ・ヒーロー・見出し）。プロフィールや実績の中身は artist.ts / albums.ts のまま使う */
export const neon = {
  nav: {
    home: { en: 'Home', ja: 'ホーム' },
    about: { en: 'About', ja: '紹介' },
    experience: { en: 'Experience', ja: '経歴' },
    projects: { en: 'Projects', ja: '制作実績' },
    skills: { en: 'Skills', ja: 'スキル' },
    contact: { en: 'Contact', ja: '連絡先' },
    label: { en: 'Main', ja: 'メイン' },
    menu: { en: 'Menu', ja: 'メニュー' },
    lang: { en: '日本語', ja: 'EN' },
    langLabel: { en: 'Switch to Japanese', ja: 'Switch to English' },
  },
  hero: {
    role: { en: 'Software Engineer / Full Stack Developer', ja: 'ソフトウェアエンジニア / フルスタックデベロッパー' },
    line: {
      en: 'Building interactive digital experiences and intelligent software.',
      ja: 'インタラクティブなデジタル体験と、知的なソフトウェアをつくります。',
    },
    projects: { en: 'View Projects', ja: '制作実績を見る' },
    about: { en: 'About Me', ja: '自己紹介' },
    scroll: { en: 'Scroll', ja: 'スクロール' },
    location: { en: 'Tokyo, Japan', ja: '日本・東京' },
  },
  about: {
    eyebrow: { en: '01 / About', ja: '01 / 紹介' },
    title: { en: 'About', ja: '紹介' },
    full: { en: 'Full story', ja: '詳しい自己紹介' },
    photoAlt: { en: 'Kentaro Oshimoto smiling at a restaurant table', ja: 'レストランのテーブルで笑顔の押本健太郎' },
  },
  experience: {
    eyebrow: { en: '02 / Experience', ja: '02 / 経歴' },
    present: { en: 'Present', ja: '現在' },
    details: { en: 'Responsibilities and achievements', ja: '担当内容と成果' },
    education: { en: 'Education', ja: '学歴' },
  },
  projects: {
    eyebrow: { en: '03 / Projects', ja: '03 / 制作実績' },
    details: { en: 'Details', ja: '詳細' },
    anonymous: { en: 'Anonymous', ja: '匿名' },
    visit: { en: 'Visit site', ja: 'サイトを見る' },
  },
  detail: {
    back: { en: 'Back to projects', ja: '制作実績へ戻る' },
    project: { en: 'Project', ja: '制作実績' },
    overview: { en: 'Overview', ja: '概要' },
    problem: { en: 'Problem and motivation', ja: '課題と動機' },
    contribution: { en: 'My contribution', ja: '担当' },
    implementation: { en: 'Technical implementation', ja: '技術的な実装' },
    architecture: { en: 'Architecture', ja: 'アーキテクチャ' },
    technologies: { en: 'Technologies', ja: '使用技術' },
    screenshots: { en: 'Screenshots', ja: 'スクリーンショット' },
    challenges: { en: 'Challenges and solutions', ja: '課題と解決' },
    challenge: { en: 'Challenge', ja: '課題' },
    solution: { en: 'Solution', ja: '解決' },
    links: { en: 'Links', ja: 'リンク' },
    prev: { en: 'Previous', ja: '前へ' },
    next: { en: 'Next', ja: '次へ' },
    nav: { en: 'Other projects', ja: 'ほかの制作実績' },
  },
  skills: {
    eyebrow: { en: '04 / Skills', ja: '04 / スキル' },
    hint: {
      en: 'Hover or focus a technology to see where it connects.',
      ja: '技術にカーソルを合わせる（フォーカスする）と、つながりが見えます。',
    },
    usedIn: { en: 'Used in', ja: '使った案件' },
    group: { en: 'Group', ja: 'グループ' },
    notListed: { en: 'Not tied to a listed project.', ja: '掲載している案件とは結びついていません。' },
    map: { en: 'Skills map', ja: 'スキルの星座' },
  },
  arena: {
    eyebrow: { en: '05 / Arena', ja: '05 / アリーナ' },
    title: { en: 'The Arena', ja: 'アリーナ' },
    text: {
      en: 'A small platform fighter. Beat three CPU opponents, then the boss. You get three lives for the whole run, and a win goes on the leaderboard with your clear time.',
      ja: '小さな対戦格闘ゲームです。CPU 3 人を倒し、最後にボスと戦います。ライフは 3 つで、最後まで続きます。クリアすると、クリアタイムといっしょにランキングに載せられます。',
    },
    enter: { en: 'Enter the Arena', ja: 'アリーナに入る' },
    label: { en: 'The Arena: platform fighting game', ja: 'アリーナ：対戦格闘ゲーム' },
    round: { en: 'ROUND', ja: 'ラウンド' },
    fight: { en: 'FIGHT!', ja: 'ファイト！' },
    ko: { en: 'K.O.', ja: 'K.O.' },
    you: { en: 'YOU', ja: 'あなた' },
    noWebgl: { en: 'The Arena needs WebGL, which is not available in this browser.', ja: 'アリーナには WebGL が必要ですが、このブラウザでは使えません。' },
    left: { en: 'Move left', ja: '左へ移動' },
    right: { en: 'Move right', ja: '右へ移動' },
    jump: { en: 'Jump', ja: 'ジャンプ' },
    down: { en: 'Drop through platform', ja: '足場から降りる' },
    speed: { en: 'SPEED', ja: 'スピード' },
    power: { en: 'POWER', ja: 'パワー' },
    hint: {
      en: 'Floor: windmill and flare · Platform: headspin and freeze · Air: air flare and air windmill',
      ja: '床：ウィンドミル・フレア ／ 足場：ヘッドスピン・フリーズ ／ 空中：エアフレア・エアウィンドミル',
    },
  },
  contact: {
    eyebrow: { en: '06 / Contact', ja: '06 / 連絡先' },
  },
} satisfies Record<string, Record<string, L10n>>;

/** アリーナの技の名前（ブレイクダンスの技） */
export const moveNames = {
  windmill: { en: 'WINDMILL', ja: 'ウィンドミル' },
  flare: { en: 'FLARE', ja: 'フレア' },
  headspin: { en: 'HEADSPIN', ja: 'ヘッドスピン' },
  freeze: { en: 'ONE-HAND FREEZE', ja: '片手フリーズ' },
  airflare: { en: 'AIR FLARE', ja: 'エアフレア' },
  airwindmill: { en: 'AIR WINDMILL', ja: 'エアウィンドミル' },
} satisfies Record<string, L10n>;
