(() => {
  const { gsap, ScrollTrigger, Lenis } = window;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const zh = () => document.documentElement.lang === "zh-CN";
  const LINKS = window.POPPER_LINKS || {};

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (Lenis && gsap && !reduced) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 1, smoothWheel: true });
    if (ScrollTrigger) lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const el = $(a.getAttribute("href"));
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.6 }) : el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  });

  /* ---------- nav ---------- */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- hero entrance: the one orchestrated moment ---------- */
  let introDone = false;
  const intro = () => {
    if (introDone) return;
    introDone = true;
    if (!gsap || reduced) return;
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.from(".hero__title .word", { yPercent: 115, duration: 1.3, stagger: 0.09 })
      .from(".hero__title .onair", { scale: 0, duration: 0.9, ease: "back.out(2.4)" }, "-=0.75")
      .from(".stage .cast", { clipPath: "inset(100% 0 0 0)", duration: 1.4 }, 0.25)
      .from(".stage .cast > img", { scale: 1.18, duration: 2 }, 0.25)
      .from(".hero__meta, .hero__foot > *, .stage__cap", { opacity: 0, y: 16, duration: 1, stagger: 0.07 }, 0.6);
  };

  /* ---------- scroll reveal (headings and frames) ---------- */
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$(".rise").forEach((el) => io.observe(el));
  $$(".rows .rise, .flow .rise, .pillars .rise, .dl-list .rise").forEach((el) => {
    el.style.setProperty("--d", `${[...el.parentElement.children].indexOf(el) * 0.09}s`);
  });

  /* ---------- download entries (web / iOS / Android) ---------- */
  const os = document.documentElement.dataset.os;
  const mineKey = os === "ios" ? "ios" : os === "android" ? "android" : "web";
  const qrSvg = (url) => {
    if (typeof qrcode !== "function") return "";
    const q = qrcode(0, "M");
    q.addData(url);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  };
  const applyLinks = () => {
    $$("[data-dl]").forEach((el) => {
      const key = el.dataset.dl;
      const url = LINKS[key];
      el.classList.toggle("ready", !!url);
      el.classList.toggle("soon", !url);
      el.classList.toggle("mine", key === mineKey && !!url);
      if (url) { el.href = url; el.removeAttribute("aria-disabled"); }
      else { el.removeAttribute("href"); el.setAttribute("aria-disabled", "true"); }
      const state = el.matches(".get-state") ? el : $(".get-state", el);
      if (state) {
        const d = state.dataset;
        state.textContent = url ? (zh() ? d.readyZh : d.ready) : (zh() ? d.soonZh : d.soon);
      }
      const qr = $(".dl__qr", el);
      if (qr && url && os === "desktop" && !qr.childElementCount) qr.innerHTML = qrSvg(url);
    });
    $$("[data-dl-link]").forEach((a) => {
      const url = LINKS[a.dataset.dlLink];
      a.classList.toggle("soon", !url);
      if (url) a.href = url; else a.removeAttribute("href");
      a.dataset.soonLabel = zh() ? "即将上线" : "soon";
    });
  };
  applyLinks();

  /* ---------- hero stream: tips, viewers, timecode ---------- */
  const names = ["0x7a…f3", "luna.eth", "0xC0…ffee", "bubbl.sol", "mira_stan", "0x91…2b", "nightowl.eth", "degen.bnb"];
  const TIPS = {
    en: ["+1 USDC", "+5 USDC", "+0.02 SOL", "+20 USDC", "Rose 🌹", "Rocket 🚀", "Golden Bitcoin", "+0.01 ETH"],
    zh: ["+1 USDC", "+5 USDC", "+0.02 SOL", "+20 USDC", "玫瑰 🌹", "火箭 🚀", "黄金比特币", "+0.01 ETH"],
  };
  const tipStream = $("#tipStream");
  const spawnTip = () => {
    if (!tipStream || document.hidden) return;
    const el = document.createElement("div");
    el.className = "tip";
    el.style.setProperty("--dx", `${-8 - Math.random() * 56}px`);
    el.innerHTML = `<i></i>${pick(TIPS[zh() ? "zh" : "en"])}`;
    tipStream.appendChild(el);
    el.addEventListener("animationend", () => el.remove());
  };
  if (!reduced) { setTimeout(spawnTip, 1800); setInterval(spawnTip, 1500); }

  let viewers = 12400;
  let secs = 42 * 60 + 17;
  const pad = (n) => String(n).padStart(2, "0");
  if (!reduced) setInterval(() => {
    secs++;
    const tc = $("#timecode");
    if (tc) tc.textContent = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
    if (secs % 2) return;
    viewers += Math.round((Math.random() - 0.35) * 60);
    const live = $("[data-count-live]");
    if (live) live.textContent = `${(viewers / 1000).toFixed(1)}k`;
  }, 1000);

  /* ---------- live chat ---------- */
  const chat = $("#chat");
  const LINES = {
    en: ["why'd you add here?", "gm from Lisbon", "that entry was clean", "what's your stop?", "just bought the same 🫡",
      "chart on screen pls", "W stream", "funding flipped, careful", "how do I set a limit order?", "who else is in?"],
    zh: ["为什么在这里加仓？", "早上好，来自上海", "这个入场点漂亮", "止损设在哪？", "刚刚跟买了 🫡",
      "能共享一下图表吗", "主播太强了", "资金费率翻了，小心", "限价单怎么挂？", "还有谁上车了？"],
  };
  const GIFTS = {
    en: ["a Rose 🌹", "a Rocket 🚀", "a Golden Bitcoin", "5 USDC", "0.05 SOL"],
    zh: ["一朵玫瑰 🌹", "一枚火箭 🚀", "一枚黄金比特币", "5 USDC", "0.05 SOL"],
  };
  const pushChat = () => {
    if (!chat || document.hidden) return;
    const L = zh() ? "zh" : "en";
    const el = document.createElement("div");
    const gift = Math.random() < 0.2;
    el.className = "chat-msg" + (gift ? " gift" : "");
    el.innerHTML = gift
      ? `<span class="addr">${pick(names)}</span><span>${L === "zh" ? "送出" : "sent"} <b>${pick(GIFTS[L])}</b></span>`
      : `<span class="addr">${pick(names)}</span><span>${pick(LINES[L])}</span>`;
    chat.appendChild(el);
    while (chat.children.length > 8) chat.firstElementChild.remove();
  };
  for (let i = 0; i < 6; i++) pushChat();
  if (!reduced) setInterval(pushChat, 1500);

  /* ---------- feed reel: slow drift + drag ---------- */
  const reel = $("#reel");
  const track = $(".reel__track", reel);
  if (track) {
    track.append(...[...track.children].map((n) => { const c = n.cloneNode(true); c.setAttribute("aria-hidden", "true"); return c; }));
    let x = 0, dragging = false, lastX = 0, dragV = 0, hover = false, moved = 0;
    const v = reduced ? 0 : -0.45;
    const half = () => (track.scrollWidth + 16) / 2;
    reel.addEventListener("pointerenter", () => (hover = true));
    reel.addEventListener("pointerleave", () => (hover = false));
    reel.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true; lastX = e.clientX; dragV = 0; moved = 0;
    });
    addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dragV = e.clientX - lastX; x += dragV; lastX = e.clientX; moved += Math.abs(dragV);
      if (moved > 6) reel.classList.add("dragging");
    });
    const end = () => { dragging = false; reel.classList.remove("dragging"); };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    // "Buy the same" on a sample post opens the web app (unless the press was a drag).
    reel.addEventListener("click", (e) => {
      if (!e.target.closest(".same") || moved > 6 || !LINKS.web) return;
      window.open(LINKS.web, "_blank", "noopener");
    });
    const tick = () => {
      if (!dragging) { dragV *= 0.94; x += dragV + (hover ? v * 0.2 : v); }
      const w = half();
      if (w > 0) { while (x <= -w) x += w; while (x > 0) x -= w; }
      track.style.transform = `translate3d(${x}px,0,0)`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- manifesto: lights up word by word (EN) / character by character (中文) ---------- */
  const man = $("#manifesto");
  let units = [];
  const wrapMan = () => {
    if (!man) return;
    const wrap = (node) => {
      for (const c of [...node.childNodes]) {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+|[　-〿一-鿿＀-￯])/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) frag.append(part);
            else { const s = document.createElement("span"); s.className = "w"; s.textContent = part; frag.append(s); }
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && !c.classList.contains("w")) wrap(c);
      }
    };
    wrap(man);
    units = $$(".w", man);
    updateMan();
  };
  const updateMan = () => {
    if (!man || reduced) return;
    const r = man.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) return;
    const start = innerHeight * 0.82, end = innerHeight * 0.4;
    const p = clamp((start - r.top) / (start - end + r.height), 0, 1);
    const n = units.length;
    units.forEach((u, i) => (u.style.opacity = 0.14 + 0.86 * clamp(p * n * 1.15 - i, 0, 1)));
  };
  wrapMan();
  if (gsap) gsap.ticker.add(updateMan); else addEventListener("scroll", updateMan, { passive: true });

  /* ---------- parallax on the stage image ---------- */
  if (gsap && ScrollTrigger && !reduced) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.fromTo(".cast--stage > img", { yPercent: -5, scale: 1.12 }, { yPercent: 5, scale: 1.12, ease: "none", scrollTrigger: { trigger: ".cast--stage", start: "top bottom", end: "bottom top", scrub: true } });
  }

  /* ---------- language switch (i18n.js fires this once on load, too) ---------- */
  document.addEventListener("langchange", () => {
    applyLinks();
    wrapMan();
    if (chat) { chat.textContent = ""; for (let i = 0; i < 6; i++) pushChat(); }
    if (tipStream) tipStream.textContent = "";
    intro();
    if (ScrollTrigger) ScrollTrigger.refresh();
  });
  // Fallback if i18n.js failed to load.
  addEventListener("load", () => setTimeout(intro, 50));
})();
