import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

/**
 * サイト全体の動き：なめらかなスクロール（Lenis）と、文字・画像のゆるやかな出現（GSAP）。
 * 動きを減らす設定のときは、どちらも使わない（最初から、すべて見えている）。
 */
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduce) {
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  // アリーナのあいだは、ページを動かさない
  new MutationObserver(() => (document.documentElement.hasAttribute('data-in-arena') ? lenis.stop() : lenis.start())).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-in-arena'],
  });

  // 文字が出てから、フォントの読み込みで、行の折り返しや高さが変わって、ガタッとずれないように：
  // フォントが揃ってから、出現の動きを始める（遅くても 1.2 秒で始める）。始める前の要素は、透明のまま
  const startReveals = () => {
    document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
      const delay = parseFloat(el.style.getPropertyValue('--d')) || 0;
      ScrollTrigger.create({
        trigger: el,
        start: 'top 90%',
        once: true,
        onEnter: () =>
          // force3D: true … 動きの最後に、3D の変形を外すと、文字が 1px ほど動いて見えるので、そのままにする（clearProps もしない）
          gsap.to(el, { opacity: 1, y: 0, duration: 1, delay, ease: 'power3.out', force3D: true }),
      });
    });
    ScrollTrigger.refresh();
  };
  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    startReveals();
  };
  void document.fonts.ready.then(go);
  window.setTimeout(go, 1200);

  // ---- アコーディオン（<details>）：開くときも閉じるときも、高さとふわっとした出現でなめらかに ----
  // スクリプトが動かないときは、素の <details> のまま開閉する
  document.querySelectorAll<HTMLDetailsElement>('.exp details').forEach((d) => {
    const summary = d.querySelector('summary');
    const body = d.querySelector<HTMLElement>('.bullets');
    if (!summary || !body) return;
    if (d.open) d.classList.add('is-open');
    let tween: gsap.core.Tween | null = null;
    summary.addEventListener('click', (e) => {
      e.preventDefault();
      tween?.kill();
      body.style.overflow = 'hidden';
      if (!d.open) {
        d.open = true;
        d.classList.add('is-open');
        tween = gsap.fromTo(
          body,
          { height: 0, opacity: 0 },
          { height: 'auto', opacity: 1, duration: 0.55, ease: 'power3.out', onComplete: () => void body.style.removeProperty('overflow') },
        );
      } else {
        d.classList.remove('is-open');
        tween = gsap.to(body, {
          height: 0,
          opacity: 0,
          duration: 0.4,
          ease: 'power3.inOut',
          onComplete: () => {
            d.open = false;
            gsap.set(body, { clearProps: 'height,opacity,overflow' });
          },
        });
      }
    });
  });
} else {
  document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
    el.style.opacity = '1';
    el.style.transform = 'none';
  });
}
