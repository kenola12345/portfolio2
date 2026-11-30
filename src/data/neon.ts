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
  },
  contact: {
    eyebrow: { en: '02 / Contact', ja: '02 / 連絡先' },
  },
} satisfies Record<string, Record<string, L10n>>;
