import type { L10n } from './types';

/**
 * スキルの星座の「グループ分け」。項目の名前は、albums.ts の Skills と、制作実績・職歴の技術タグにある表記のままで、
 * ここで決めるのは「どのグループに置くか」と色・おおよその位置だけ（新しい技術は足さない）。
 * center は星座の中での位置（0〜1）。
 */
export interface SkillGroup {
  id: string;
  title: L10n;
  color: string;
  center: [number, number];
  items: string[];
}

export const skillGroups: SkillGroup[] = [
  {
    id: 'frontend',
    title: { en: 'Frontend', ja: 'フロントエンド' },
    color: '#4d84ff',
    center: [0.27, 0.5],
    items: [
      'JavaScript (ES2015+)', 'TypeScript', 'HTML5', 'CSS3', 'SCSS (Sass)', 'JSX / TSX', 'EJS',
      'React', 'Next.js', 'Astro', 'Zustand', 'nanostores', 'GSAP', 'Lenis', 'Three.js (React Three Fiber)',
      'Framer Motion', 'Barba.js', 'Swiper', 'Splide', 'Tailwind CSS', 'BEM', 'Vue.js', 'jQuery', 'WordPress', 'Headless CMS', 'Nilto',
    ],
  },
  {
    id: 'backend',
    title: { en: 'Backend', ja: 'バックエンド' },
    color: '#8b5cf6',
    center: [0.86, 0.36],
    items: ['Node.js', 'REST API design', 'REST API integration'],
  },
  {
    id: 'database',
    title: { en: 'Database', ja: 'データベース' },
    color: '#22d3ee',
    center: [0.84, 0.74],
    items: ['SQL / relational database design', 'PostgreSQL', 'Prisma', 'Firebase'],
  },
  {
    id: 'infrastructure',
    title: { en: 'Infrastructure', ja: 'インフラ' },
    color: '#5eead4',
    center: [0.55, 0.84],
    items: ['Docker', 'GitHub Actions', 'Netlify', 'Railway', 'CI/CD'],
  },
  {
    id: 'ai',
    title: { en: 'AI Development', ja: 'AI 開発' },
    color: '#c4b5fd',
    center: [0.56, 0.5],
    items: ['Claude Code'],
  },
  {
    id: 'tools',
    title: { en: 'Tools and Workflow', ja: 'ツール・ワークフロー' },
    color: '#93a4c8',
    center: [0.6, 0.17],
    items: [
      'Git', 'GitHub', 'Vite', 'webpack', 'Gulp', 'Babel', 'Biome', 'ESLint', 'React DevTools', 'Figma', 'Photoshop', 'Adobe XD',
      'Jest', 'Vitest', 'Testing Library', 'Playwright', 'Google Maps API', 'GTM (Google Tag Manager)', 'reCAPTCHA',
      'Responsive design', 'Performance optimization', 'Core Web Vitals', 'SEO', 'Accessibility (WCAG 2.2)', 'Multilingual sites (7 languages)',
    ],
  },
];

/** 制作実績・職歴のタグの表記が、スキル一覧の表記とちがうものの対応 */
export const tagAliases: Record<string, string> = {
  'React Three Fiber': 'Three.js (React Three Fiber)',
  SCSS: 'SCSS (Sass)',
  SQL: 'SQL / relational database design',
  'REST API': 'REST API design',
  'Google Maps': 'Google Maps API',
};
