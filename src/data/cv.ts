import type { L10n } from './types';

/**
 * 履歴書・職務経歴書（フルスタック版）をもとにした、サイト内で読める CV の中身。英語・日本語は同じ構造で、言語だけ切り替わる。
 * 電話番号は載せない（公開ページのため）。技術名は翻訳しない。
 */
export interface CvRole {
  org: string;
  role: L10n;
  period: L10n;
  note?: L10n;
  bullets: L10n[];
}

export const cv = {
  name: { en: 'Kentaro Oshimoto', ja: '押本 健太郎' } as L10n,
  title: { en: 'Software Engineer · Full-stack, Frontend-focused', ja: 'ソフトウェアエンジニア · フロントエンド軸のフルスタック' } as L10n,
  contact: [
    { label: { en: 'Tokyo, Japan', ja: '東京' } as L10n },
    { label: { en: 'ken.oshimoto@gmail.com', ja: 'ken.oshimoto@gmail.com' } as L10n, href: 'mailto:ken.oshimoto@gmail.com' },
    { label: { en: 'kenola.xyz', ja: 'kenola.xyz' } as L10n, href: 'https://kenola.xyz' },
    { label: { en: 'github.com/kenola12345', ja: 'github.com/kenola12345' } as L10n, href: 'https://github.com/kenola12345' },
  ],
  summary: {
    en: "Frontend engineer moving into full-stack work. About 3 years building React, Next.js and TypeScript web apps at a Japanese web agency (10+ client projects). In freelance work I built backend pieces myself: an add-to-cart API with Node.js and PostgreSQL, and a reservation system with Node.js and Firebase. I'm now at AXR as a Full Stack Engineer, working on REST API design, relational databases and Docker. Native English and Japanese.",
    ja: 'フロントエンドを軸に、フルスタック開発へ広げているエンジニアです。株式会社ホロンで約 3 年間、React・Next.js・TypeScript の Web アプリケーションを 10 件以上担当し、外部 REST API との連携、物件検索、クリック計測 API、Jest・Vitest・Playwright でのテスト、GitHub Actions での CI/CD、WordPress・ヘッドレス CMS との連携などを実装しました。フリーランスの案件では、Node.js・PostgreSQL のカート追加 API（チェックアウト連携）と、Node.js・Firebase の予約システム（管理機能付き）を、バックエンドとして自分で実装しています。2026 年 11 月からは株式会社 AXR で、REST API 設計・RDB 設計・Docker・認証などのバックエンドを、AI ツールも使いながら学び、実践しています。日英バイリンガルです。',
  } as L10n,
  experience: [
    {
      org: 'AXR',
      role: { en: 'Full Stack Engineer', ja: 'フルスタックエンジニア' },
      period: { en: 'Nov 2026 – Present', ja: '2026年11月 – 現在' },
      note: { en: 'Tokyo, Japan', ja: '東京' },
      bullets: [
        { en: 'Backend work with Node.js, REST API design and Docker development environments, using Claude Code and Cursor to speed up development and code reading.', ja: 'Claude Code・Cursor などを使って開発とコードの読み解きを進め、Node.js、REST API 設計、Docker の開発環境でバックエンド開発に取り組んでいます。' },
        { en: 'Following API requests through the routes, controllers, services and database layer to understand existing code.', ja: '既存のバックエンドコードを、ルート・コントローラー・サービス・DB 層までたどって読み、構造を理解しています。' },
        { en: 'Relational database basics in practice: schema design, relations, foreign keys, SQL, indexes, transactions (ACID).', ja: 'リレーショナルデータベースの基礎（スキーマ設計、リレーション、外部キー、SQL、インデックス、トランザクション/ACID）を実際に触って学んでいます。' },
        { en: 'Still learning backend design: async handling, error handling, input validation, authentication, database connections.', ja: '非同期処理、エラーハンドリング、入力値の検証、認証、DB 接続の管理など、バックエンドの設計を学習中です。' },
        { en: 'Mapping how frontend apps, APIs, backend services and databases depend on each other when starting on an unfamiliar project.', ja: '知らないプロジェクトに入るときは、フロントエンド・API・バックエンド・DB の依存関係を上から順に整理しています。' },
      ],
    },
    {
      org: 'Holon Inc.',
      role: { en: 'Frontend Developer', ja: 'フロントエンドデベロッパー' },
      period: { en: 'Jun 2023 – Oct 2026', ja: '2023年6月 – 2026年10月' },
      note: {
        en: 'Tokyo, Japan — Web development agency specializing in client-facing web applications across real estate, hospitality and e-commerce.',
        ja: '東京 — 不動産・ホスピタリティ・EC 向けのクライアント Web アプリケーション開発を専門とする Web 制作会社（株式会社ホロン）。',
      },
      bullets: [
        { en: 'Built and maintained client web apps in Next.js, React, TypeScript and Astro, including CMS-driven sites on WordPress and headless CMS: 10+ projects, from the first build through release and later updates.', ja: 'Next.js・React・TypeScript・Astro で Web アプリケーション・サイトを実装し、WordPress・ヘッドレス CMS と連携したサイトも開発・運用。10 件以上の案件で、実装から公開、公開後の更新までを担当しました。' },
        { en: 'Housing brand site for a major developer (Next.js SSG, TypeScript): connected external APIs for listings, access rankings, new listings, open houses and sold-out properties, built property search, and built a click-tracking API for property cards. Tests with Jest and Testing Library.', ja: '不動産ブランドサイト（大手デベロッパー）：Next.js（SSG）・TypeScript で物件検索を実装し、物件一覧・アクセスランキング・新着・オープンハウス・完売物件の外部 API と連携。物件カードのクリック計測 API も実装し、Jest・Testing Library でテストを書きました。' },
        { en: 'Resort hotel site in 7 languages (Astro, TypeScript, Tailwind CSS, headless CMS): built the site on a headless CMS, added the forms (reCAPTCHA, validation), moved GTM tags off Universal Analytics, and set up staging and production deploys with GitHub Actions.', ja: 'リゾートホテル公式サイト（7 言語）：Astro・TypeScript・Tailwind CSS・ヘッドレス CMS でコンテンツを管理できる構成で構築。reCAPTCHA 付きフォームとバリデーション、GTM のユニバーサルアナリティクスからの移行、GitHub Actions でのステージング・本番デプロイを担当しました。' },
        { en: 'Condominium and rental sites (EJS, SCSS, Astro): 20+ property pages, a Google Maps property map, and a lineup fed by an external API with a fallback for build failures. Vitest tests.', ja: '分譲マンション・賃貸物件サイト（EJS・SCSS・Astro）：20 ページ以上の物件ページ、Google Maps の物件マップ、ビルド失敗に備えたフォールバック付きの外部 API ラインナップ表示を実装し、Vitest でテストしました。' },
        { en: 'Landing pages (Astro, EJS, Playwright, Netlify): per-clinic pricing generated at build time from URL parameters, redirects for multiple clinics, noindex control, Playwright tests. Built the app landing page from scratch in Astro and TypeScript.', ja: 'ランディングページ（Astro・EJS・Playwright・Netlify）：URL パラメータからクリニックごとの料金をビルド時に生成し、複数クリニックへのリダイレクトと noindex を制御。アプリの LP は Astro・TypeScript でゼロから構築し、GTM・OGP、GitHub Actions・Netlify でのデプロイも設定しました。' },
        { en: 'Reusable components (BEM / SCSS), mobile-first pages built from Figma, Photoshop and Adobe XD designs, SEO setup and accessibility (WCAG best practices). Page load speed improved by up to 30%. Also built 3D and scroll animation with React Three Fiber, GSAP and Framer Motion.', ja: '再利用しやすいコンポーネント構成（BEM/SASS）と、Figma・Photoshop・Adobe XD のデザインのモバイルファースト実装、SEO・アクセシビリティ（WCAG）への対応。読み込み速度を最大 30% 改善し、React Three Fiber・GSAP・Framer Motion で 3D・スクロールアニメーションも実装しました。' },
        { en: 'Mentored 2–3 junior developers with code reviews and best-practice workshops.', ja: '2〜3 名のジュニアデベロッパーを、コードレビューとベストプラクティスの勉強会でメンタリングしました。' },
      ],
    },
    {
      org: 'Freelance',
      role: { en: 'Web Engineer · Contract development', ja: 'Web エンジニア · 受託開発' },
      period: { en: 'Jan 2023 – May 2023', ja: '2023年1月 – 2023年5月' },
      note: { en: 'Tokyo, Japan — E-commerce site and restaurant website.', ja: '東京 — EC サイトとレストラン公式サイト。' },
      bullets: [
        { en: 'E-commerce site for a jade jewelry store (3 engineers, 1 designer): built the product detail pages with React and TypeScript.', ja: '翡翠ジュエリー EC サイト（エンジニア 3 名・デザイナー 1 名）：React・TypeScript で商品詳細ページを実装しました。' },
        { en: 'Wrote an add-to-cart API with Node.js and PostgreSQL and connected it to the checkout flow.', ja: 'Node.js・PostgreSQL でカート追加 API を実装し、チェックアウトまでつなげました。' },
        { en: 'Restaurant website (English / Japanese, sole developer from design to implementation): rebuilt a WordPress site in React.', ja: 'レストラン公式サイト（日本語・英語、設計から実装まで 1 名で担当）：WordPress のサイトを React で作り直しました。' },
        { en: 'Built a reservation system with Node.js and Firebase, including an admin function where the owner blocks unavailable dates.', ja: 'Node.js・Firebase で予約システムを実装し、店舗オーナーが予約できない日を設定する管理機能も作りました。' },
        { en: 'Added an email system for reservation inquiries, which increased the number of reservations.', ja: '予約問い合わせのメール送信を追加し、予約数の増加につなげました。' },
      ],
    },
    {
      org: 'Digital Hearts',
      role: { en: 'Localization (Japanese to English)', ja: '翻訳（日本語→英語）' },
      period: { en: 'Jun 2020 – Oct 2022', ja: '2020年6月 – 2022年10月' },
      bullets: [{ en: 'Translated and localized games and animation from Japanese to English.', ja: 'ゲーム・アニメーションの日英翻訳、ローカライズを担当しました。' }],
    },
    {
      org: 'Willworks',
      role: { en: 'HR division · Internship', ja: 'HR 事業部 · インターン' },
      period: { en: 'Jan 2020 – Apr 2020', ja: '2020年1月 – 2020年4月' },
      bullets: [],
    },
  ] as CvRole[],
  skills: [
    { label: { en: 'Frontend', ja: 'フロントエンド' }, items: 'TypeScript, JavaScript (ES2015+), React, Next.js, Astro, HTML5, CSS3, Tailwind CSS, SCSS, BEM' },
    { label: { en: 'Backend (built in projects)', ja: 'バックエンド（案件で実装）' }, items: 'Node.js (REST API), PostgreSQL, Firebase' },
    { label: { en: 'Currently learning (AXR)', ja: 'バックエンド（学習中）' }, items: 'REST API design, relational database design (schema, indexes, transactions), authentication, backend system design, Docker, Prisma' },
    { label: { en: 'Testing / Delivery', ja: 'テスト・開発プロセス' }, items: 'Jest, Testing Library, Vitest, Playwright, Git, GitHub Actions (CI/CD), Netlify' },
    { label: { en: 'APIs / Web', ja: 'API・Web 全般' }, items: 'REST API integration, Google Maps API, SEO, accessibility (WCAG), performance, multilingual sites (7 languages), GTM, reCAPTCHA' },
    { label: { en: 'CMS', ja: 'CMS' }, items: 'WordPress, headless CMS (CMS-driven sites and content integration)' },
    { label: { en: 'Animation / 3D', ja: 'アニメーション・3D' }, items: 'GSAP, Framer Motion, React Three Fiber (Three.js), Lenis' },
    { label: { en: 'Tools', ja: 'ツール' }, items: 'Figma, Claude Code, Cursor, Vite, webpack, Biome, ESLint' },
    { label: { en: 'Also used', ja: 'そのほか' }, items: 'Vue.js (basic), jQuery, Gulp, Zustand, nanostores, Barba.js, Swiper, Splide' },
  ] as { label: L10n; items: string }[],
  projects: [
    {
      name: { en: 'Photography Portfolio Website', ja: '写真家のポートフォリオサイト' } as L10n,
      stack: 'Astro · React · Tailwind CSS',
      text: { en: 'A responsive portfolio site for a professional photographer: themed photo galleries, an about page and a contact form, with smooth scrolling and GSAP animation.', ja: 'プロカメラマンのためのレスポンシブなポートフォリオサイト。テーマ別のギャラリー、紹介ページ、お問い合わせフォームを、スムーズスクロールと GSAP のアニメーションで構築しました。' } as L10n,
    },
    {
      name: { en: 'Portfolio Website (this site)', ja: 'ポートフォリオサイト（このサイト）' } as L10n,
      stack: 'Astro · React · Three.js · GSAP',
      text: { en: 'Designed in Figma, in English and Japanese, with a 3D breakdancer, a rhythm game and animated transitions.', ja: 'Figma でデザインし、日本語・英語に対応。3D のブレイクダンサー、リズムゲーム、アニメーションを実装しました。' } as L10n,
    },
  ],
  strengths: {
    en: 'Three years of frontend work in React, Next.js and TypeScript, plus backend pieces I built myself in freelance work: the screen, the API and the database. That base started with the Udemy full-stack course I took when moving from localization into engineering. At Holon I handled external API integration, testing and deployment setup. Native in both Japanese and English, comfortable working with designers and overseas members, and I led code reviews and workshops for junior developers. Next, I want to build real backend and database design experience in a team. I am learning REST API design, database design, Docker and authentication at AXR, with AI tools (Claude Code, Cursor). I do not have much experience running a backend in production yet, so I want to keep learning inside a team while contributing to the product.',
    ja: 'フロントエンド（React・Next.js・TypeScript）の約 3 年の実務経験に加えて、フリーランスの案件では、Node.js・PostgreSQL のカート追加 API、Node.js・Firebase の予約システムを自分で実装しました。画面から、API、データベースまでの流れを一通り作った経験です。この土台は、翻訳業からエンジニアへ転向する際に、Udemy のフルスタック開発講座で独学したことから始まっています。ホロンでは、外部 API との連携、テスト、デプロイの設定まで担当してきました。日本語と英語の両方が母語で、デザイナーや海外のメンバーともやり取りができます。ジュニアデベロッパーのコードレビューや勉強会も担当しました。今後は、フロントエンドの経験を活かしながら、バックエンドとデータベース設計の実務経験を積み上げていきたいと考えています。現在は株式会社 AXR で、REST API 設計、DB 設計、Docker、認証などを、AI ツール（Claude Code・Cursor）も使いながら学び、実践しています。バックエンドを本番で運用した経験はまだ多くないため、チームの中で学びながら、プロダクトの改善に貢献したいです。',
  } as L10n,
  education: [
    {
      name: { en: 'Temple University, Japan Campus', ja: 'テンプル大学ジャパンキャンパス' } as L10n,
      text: { en: 'Bachelor of Arts in Economics · Behavioral Economics study', ja: '経済学士（BA）· 行動経済学を学ぶ' } as L10n,
      period: '2020',
    },
    {
      name: { en: 'The Complete Full-Stack Web Development Bootcamp · Udemy (Dr. Angela Yu)', ja: 'The Complete Full-Stack Web Development Bootcamp · Udemy' } as L10n,
      text: {
        en: 'Self-study in full-stack web development (HTML, CSS, JavaScript, Node.js, Express, React, MongoDB, REST APIs). This course was my move from localization into software engineering, and led directly to my freelance full-stack projects.',
        ja: 'HTML・CSS・JavaScript から Node.js・Express・React・MongoDB まで、フルスタック開発を独学で学習。翻訳業からエンジニアへのキャリアチェンジのきっかけとなり、受講後はフリーランスとして Web 開発案件に従事しました。',
      } as L10n,
      period: '2022/11 – 2023/01',
    },
  ],
  languages: {
    en: 'English: Native · Japanese: Native · Born in the United States',
    ja: '日本語（母国語）· 英語（ネイティブレベル・バイリンガル）',
  } as L10n,
  pdf: {
    en: '/resume/Kentaro_Oshimoto_Resume_EN_FullStack.pdf',
    ja: '/resume/Kentaro_Oshimoto_Shokumu_JP_FullStack.pdf',
  } as L10n,
};
