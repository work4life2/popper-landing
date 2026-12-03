(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const LOGO = '<svg><use href="#logo"/></svg>';
  const LINKS = window.POPPER_LINKS || {};

  /* ---------- web-app links come from config ---------- */
  if (LINKS.web?.url) $$("[data-link=web]").forEach((a) => (a.href = LINKS.web.url));

  /* ---------- boot sequence ---------- */
  const boot = $("#boot");
  const bootLines = [
    "> popper :: init",
    "> wallet ............... ok",
    "> social graph ......... ok",
    "> networks: bsc / ethereum / robinhood / solana",
    "> ready.",
  ];
  function finishBoot() {
    if (boot.classList.contains("done")) return;
    boot.classList.add("done");
    document.body.classList.remove("booting");
    startReveal();
  }
  let booted = false;
  try { booted = !!sessionStorage.getItem("popper-booted"); sessionStorage.setItem("popper-booted", "1"); } catch {}
  if (reduce || booted) {
    boot.remove();
    startReveal();
  } else {
    document.body.classList.add("booting");
    let i = 0;
    const log = $("#bootLog"), bar = $("#bootBar");
    const step = () => {
      if (i < bootLines.length) {
        log.textContent += bootLines[i] + "\n";
        bar.style.width = ((i + 1) / bootLines.length) * 100 + "%";
        i++;
        setTimeout(step, 200);
      } else setTimeout(finishBoot, 240);
    };
    step();
    boot.addEventListener("click", finishBoot);
  }

  /* ---------- reveal on scroll ---------- */
  function startReveal() {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal").forEach((el) => {
      const sibs = [...el.parentElement.children].filter((s) => s.classList.contains("reveal"));
      el.style.transitionDelay = sibs.indexOf(el) * 90 + "ms";
      io.observe(el);
    });
  }

  /* ---------- nav ---------- */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 30);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  $("#burger").addEventListener("click", () => nav.classList.toggle("open"));
  $$(".nav-links a").forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));

  /* ---------- cursor glow ---------- */
  const glow = $("#cursorGlow");
  if (matchMedia("(pointer: fine)").matches && !reduce) {
    addEventListener("pointermove", (e) => { glow.style.transform = `translate(${e.clientX - 260}px, ${e.clientY - 260}px)`; }, { passive: true });
  } else glow.remove();

  /* ---------- hero canvas: rising bubbles + data rain ---------- */
  const cv = $("#popCanvas"), ctx = cv.getContext("2d");
  let W, H, parts = [], drops = [];
  const COLORS = ["138,47,255", "0,240,255", "255,43,214"];
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    parts = Array.from({ length: Math.round(W / 22) }, () => newPart(true));
    drops = Array.from({ length: Math.round(W / 40) }, () => ({ x: rand(0, W), y: rand(-H, H), v: rand(2, 6), l: rand(20, 90) }));
  }
  function newPart(init) {
    return { x: rand(0, W), y: init ? rand(0, H) : H + 20, r: rand(1, 4.5), v: rand(.2, 1.1), a: rand(.2, .9), c: pick(COLORS), w: rand(0, Math.PI * 2), ring: Math.random() < .18 };
  }
  let heroVisible = true;
  new IntersectionObserver(([e]) => (heroVisible = e.isIntersecting)).observe(cv);
  function draw() {
    requestAnimationFrame(draw);
    if (!heroVisible) return;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    for (const d of drops) {
      d.y += d.v * 3; if (d.y > H) { d.y = -d.l; d.x = rand(0, W); }
      const g = ctx.createLinearGradient(d.x, d.y, d.x, d.y + d.l);
      g.addColorStop(0, "rgba(0,240,255,0)"); g.addColorStop(1, "rgba(0,240,255,.35)");
      ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y + d.l); ctx.stroke();
    }
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.y -= p.v; p.w += .02; p.x += Math.sin(p.w) * .3;
      if (p.y < -20) parts[i] = newPart(false);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      if (p.ring) { ctx.strokeStyle = `rgba(${p.c},${p.a})`; ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineWidth = 1; }
      else { ctx.fillStyle = `rgba(${p.c},${p.a})`; ctx.shadowColor = `rgba(${p.c},1)`; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0; }
    }
  }
  if (!reduce) { resize(); addEventListener("resize", resize); draw(); }

  /* ---------- floating logo pops (decorative) ---------- */
  const hudPops = $("#hudPops");
  function floatPop(container) {
    const el = document.createElement("div");
    el.className = "pop-float";
    el.innerHTML = LOGO;
    el.style.left = rand(55, 85) + "%";
    el.style.setProperty("--dx", rand(-60, 30) + "px");
    el.style.setProperty("--rot", rand(-40, 40) + "deg");
    if (Math.random() < .4) el.style.color = pick(["#00f0ff", "#ff2bd6", "#e6ff3a"]);
    container.appendChild(el);
    setTimeout(() => el.remove(), 2300);
  }
  if (!reduce) setInterval(() => floatPop(hudPops), 900);

  /* ---------- ticker: product facts only ---------- */
  function renderTicker() {
    const words = ["BSC", "Ethereum", "Robinhood", "Solana", "Perps", "Real-trade feed", "Weekly Top Trades", "Groups", "Live sessions", "Trading is content", "Email / Google sign-in", "Web · iOS · Android"];
    const html = words.map((w, i) => `<div class="ticker-item">${LOGO}${i % 3 === 1 ? `<i>${w}</i>` : i % 3 === 2 ? `<b>${w}</b>` : w}</div>`).join("");
    $("#ticker").innerHTML = html + html;
  }

  /* ---------- phone: real app screens synced with feature list ---------- */
  const slides = $$(".feed-slide"), items = $$("#featureList li"), dotsWrap = $("#phoneDots");
  dotsWrap.innerHTML = slides.map((_, i) => `<button aria-label="Screen ${i + 1}"></button>`).join("");
  const dots = $$("button", dotsWrap);
  let cur = 0, timer;
  function show(n) {
    n = (n + slides.length) % slides.length;
    if (n === cur && slides[n].classList.contains("is-on")) return;
    const prev = slides[cur];
    prev.classList.remove("is-on"); prev.classList.add("is-out");
    setTimeout(() => prev.classList.remove("is-out"), 750);
    cur = n;
    slides[cur].classList.add("is-on");
    items.forEach((li, i) => li.classList.toggle("is-on", i === cur));
    dots.forEach((d, i) => d.classList.toggle("is-on", i === cur));
  }
  dots[0].classList.add("is-on");
  const restart = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => show(cur + 1), 3800); };
  items.forEach((li, i) => li.addEventListener("click", () => { show(i); restart(); }));
  dots.forEach((d, i) => d.addEventListener("click", () => { show(i); restart(); }));
  $("#phoneScreen").addEventListener("click", () => { show(cur + 1); restart(); });
  restart();

  /* ---------- confirm terminal (principles, not data) ---------- */
  const term = $("#term");
  const termScript = () => [
    '<span class="c">&gt;</span> popper confirm --preview',
    '  network ......... <span class="ok">shown ✓</span>',
    '  fees ............ <span class="ok">shown ✓</span>',
    '  asset ........... <span class="ok">chain + contract ✓</span>',
    '  execution ....... <span class="y">waiting for you</span>',
    '<span class="v">&gt; nothing goes through until you confirm.</span>',
  ];
  let tl = 0, termOn = false;
  function termTick() {
    const lines = termScript();
    // type one line per tick, hold the full block for a few ticks, then replay
    term.innerHTML = lines.slice(0, tl).join("\n") + '\n<span class="cursor-blink">_</span>';
    tl = tl >= lines.length + 4 ? 0 : tl + 1;
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !termOn) { termOn = true; if (reduce) { tl = 99; termTick(); } else setInterval(termTick, 650); }
  }).observe(term);

  /* ---------- downloads ---------- */
  const ua = navigator.userAgent;
  const os = /android/i.test(ua) ? "android" : (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) ? "ios" : "desktop";
  function qrSvg(url) {
    if (typeof qrcode !== "function") return "";
    const q = qrcode(0, "M");
    q.addData(url); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  function renderDownloads() {
    $$(".dl").forEach((card) => {
      const p = card.dataset.platform, cfg = LINKS[p] || {};
      const ok = !!cfg.url;
      const btn = $(".dl-btn", card);
      card.classList.toggle("is-soon", !ok);
      card.classList.toggle("is-yours", os === p);
      $(".dl-status", card).textContent = ok
        ? (os === p ? "● FOR THIS DEVICE" : "● AVAILABLE")
        : "○ COMING SOON";
      $(".dl-label", btn).textContent = ok ? (cfg.label || "Open") : "Coming soon";
      const meta = cfg.meta || "";
      $(".dl-meta", card).textContent = ok ? meta : "Leave your phone handy — it's on the way.";
      if (ok) { btn.href = cfg.url; btn.removeAttribute("aria-disabled"); btn.tabIndex = 0; }
      else { btn.removeAttribute("href"); btn.setAttribute("aria-disabled", "true"); btn.tabIndex = -1; }
      const qr = $(".dl-qr", card);
      if (ok) {
        if (qr.dataset.url !== cfg.url) { qr.innerHTML = qrSvg(cfg.url); qr.dataset.url = cfg.url; }
        qr.title = "Scan to open on your phone";
      } else {
        qr.innerHTML = `<div class="qr-locked mono"><svg><use href="#logo"/></svg><span>SOON</span></div>`;
        qr.dataset.url = "";
      }
    });
  }

  renderDownloads();
  renderTicker();
})();
