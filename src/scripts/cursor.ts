/**
 * 専用のカーソル：小さな点と、点線の輪。`data-cursor` を付けた場所（いまは Highdea Tree の案件）の上だけで、ふつうのカーソルの代わりに出る。
 * マウスなど、ホバーできる細かいポインターだけ（タッチでは何もしない）。動きを減らす設定のときは、輪は回さず、遅れずに追いかける。
 * リンクやボタンの上では、輪が少し大きくなる。
 */
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const regions = document.querySelectorAll<HTMLElement>('[data-cursor]');

if (fine && regions.length) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = 'pcursor';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<i class="pcursor__ring"></i><i class="pcursor__dot"></i>';
  document.body.append(el);
  document.documentElement.classList.add('has-cursor');

  let x = -100;
  let y = -100;
  let rx = x;
  let ry = y;
  let raf = 0;
  const draw = () => {
    rx += (x - rx) * (reduce ? 1 : 0.18);
    ry += (y - ry) * (reduce ? 1 : 0.18);
    el.style.setProperty('--x', `${x}px`);
    el.style.setProperty('--y', `${y}px`);
    el.style.setProperty('--rx', `${rx}px`);
    el.style.setProperty('--ry', `${ry}px`);
    raf = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(draw) : 0;
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target instanceof Element ? e.target : null;
      const inside = !!t?.closest('[data-cursor]');
      el.classList.toggle('on', inside);
      el.classList.toggle('link', inside && !!t?.closest('a, button, [role="button"]'));
      if (!inside) return;
      if (!el.dataset.ready) {
        // 最初に入ったときは、輪も点の位置から（画面のすみから飛んでこない）
        rx = e.clientX;
        ry = e.clientY;
        el.dataset.ready = '1';
      }
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(draw);
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => el.classList.remove('on'));
}
