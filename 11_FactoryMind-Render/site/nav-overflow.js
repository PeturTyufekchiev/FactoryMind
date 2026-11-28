(() => {
  const styles = document.createElement('style');
  styles.id = 'factorymind-nav-overflow-styles';
  styles.textContent = `
    .nav-scroll-fallback{position:relative;display:flex;flex:1;flex-direction:column;min-height:100px}
    .nav-scroll-fallback>nav{flex:1;min-height:100px;overflow-y:auto;scrollbar-width:thin;padding-bottom:54px;overscroll-behavior:contain}
    .nav-scroll-fallback.has-more-below:after,.nav-scroll-fallback.has-more-above:before{content:"";position:absolute;left:0;right:0;height:58px;z-index:1;pointer-events:none}
    .nav-scroll-fallback.has-more-below:after{bottom:0;background:linear-gradient(transparent,var(--sidebar) 72%)}
    .nav-scroll-fallback.has-more-above:before{top:0;background:linear-gradient(var(--sidebar),transparent 88%)}
    .nav-scroll-fallback .nav-scroll-cue{position:absolute;z-index:2;left:50%;display:flex;align-items:center;justify-content:center;gap:7px;min-height:32px;padding:5px 12px;transform:translateX(-50%);border:1px solid color-mix(in srgb,var(--cyan) 44%,var(--border));border-radius:999px;background:color-mix(in srgb,var(--sidebar) 92%,var(--cyan) 8%);color:var(--text);font:600 10px/1 Inter,ui-sans-serif,system-ui,sans-serif;white-space:nowrap;box-shadow:0 5px 18px #0002;cursor:pointer}
    .nav-scroll-fallback .nav-scroll-cue:hover{border-color:var(--cyan);color:var(--cyan)}
    .nav-scroll-fallback .nav-scroll-cue-down{bottom:7px}
    .nav-scroll-fallback .nav-scroll-cue-up{top:7px}
    .nav-scroll-fallback .nav-scroll-cue[hidden]{display:none!important}
    @media(prefers-reduced-motion:reduce){.nav-scroll-fallback>nav{scroll-behavior:auto}}
  `;
  document.head.append(styles);

  const refreshers = new WeakMap();
  const english = () => document.documentElement.lang === 'en';

  function scan() {
    const nav = document.querySelector('.sidebar > nav[aria-label]');
    if (!nav) return;
    const currentWrapper = nav.parentElement;
    if (currentWrapper?.classList.contains('nav-scroll-wrap')) return;
    if (currentWrapper?.classList.contains('nav-scroll-fallback')) {
      refreshers.get(nav)?.();
      return;
    }

    const wrapper = document.createElement('div');
    wrapper.className = 'nav-scroll-fallback';
    nav.before(wrapper);
    wrapper.append(nav);
    const up = document.createElement('button');
    const down = document.createElement('button');
    for (const button of [up, down]) {
      button.type = 'button';
      button.className = 'nav-scroll-cue';
    }
    up.classList.add('nav-scroll-cue-up');
    down.classList.add('nav-scroll-cue-down');
    wrapper.append(up, down);

    const update = () => {
      const canScrollUp = nav.scrollTop > 2;
      const canScrollDown = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 2;
      wrapper.classList.toggle('has-more-above', canScrollUp);
      wrapper.classList.toggle('has-more-below', canScrollDown);
      up.hidden = !canScrollUp;
      down.hidden = !canScrollDown;
      up.setAttribute('aria-label', english() ? 'Scroll navigation to top' : 'Превърти менюто нагоре');
      const upText = `${english() ? 'Back to top' : 'Към началото'}  ⌃`;
      if (up.textContent !== upText) up.textContent = upText;
      down.setAttribute('aria-label', english() ? 'Scroll navigation down' : 'Превърти менюто надолу');
      const downText = `${english() ? 'More sections' : 'Още секции'}  ⌄`;
      if (down.textContent !== downText) down.textContent = downText;
    };
    refreshers.set(nav, update);
    nav.addEventListener('scroll', update, { passive: true });
    up.addEventListener('click', () => nav.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    down.addEventListener('click', () => nav.scrollBy({ top: Math.max(180, Math.floor(nav.clientHeight * 0.65)), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    new ResizeObserver(update).observe(nav);
    update();
  }

  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', scan);
})();
