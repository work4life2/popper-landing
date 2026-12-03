// EN/中文 toggle. English lives in the DOM; Chinese in data-zh (text) or data-zh-html (markup).
// Buttons: [data-lang-toggle]. Fires "langchange" on document so pages can re-measure (ScrollTrigger.refresh()).
(() => {
  const KEY = 'popper-landing-lang';
  const nodes = () => document.querySelectorAll('[data-zh],[data-zh-html],[data-zh-aria],[data-zh-placeholder]');
  function apply(lang) {
    nodes().forEach((el) => {
      if (el.dataset.zhHtml !== undefined || el.dataset.zh !== undefined) {
        if (el.__en === undefined) {
          // Drop inline styles an in-flight entrance tween left on children (e.g. gsap.from opacity:0).
          const c = el.cloneNode(true);
          c.querySelectorAll('[style]').forEach((n) => n.removeAttribute('style'));
          el.__en = c.innerHTML;
        }
        el.innerHTML = lang === 'zh' ? (el.dataset.zhHtml ?? el.dataset.zh) : el.__en;
      }
      if (el.dataset.zhAria !== undefined) {
        if (el.__enAria === undefined) el.__enAria = el.getAttribute('aria-label') || '';
        el.setAttribute('aria-label', lang === 'zh' ? el.dataset.zhAria : el.__enAria);
      }
      if (el.dataset.zhPlaceholder !== undefined) {
        if (el.__enPh === undefined) el.__enPh = el.getAttribute('placeholder') || '';
        el.setAttribute('placeholder', lang === 'zh' ? el.dataset.zhPlaceholder : el.__enPh);
      }
    });
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-lang-toggle]').forEach((b) => {
      b.setAttribute('aria-pressed', String(lang === 'zh'));
      b.querySelectorAll('[data-lang]').forEach((s) => s.classList.toggle('is-on', s.dataset.lang === lang));
    });
    try { localStorage.setItem(KEY, lang); } catch {}
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
  }
  let lang = 'en';
  try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem(KEY) || 'en'; } catch {}
  const init = () => {
    document.querySelectorAll('[data-lang-toggle]').forEach((b) =>
      b.addEventListener('click', () => { lang = lang === 'zh' ? 'en' : 'zh'; apply(lang); }));
    apply(lang);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
