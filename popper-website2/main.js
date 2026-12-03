(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- WebGL dreamy sky ---------- */
  const canvas = $("#sky");
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  let scrollY = 0;
  if (gl) {
    const vs = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
    const fs = `
precision highp float;
uniform vec2 r; uniform float t; uniform vec2 m; uniform float s;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/r; vec2 p=(gl_FragCoord.xy-.5*r)/r.y;
  float T=t*.045; p.y-=s/r.y*.35;
  vec2 q=vec2(fbm(p*1.4+T),fbm(p*1.4-T+3.1));
  vec2 w=vec2(fbm(p*1.2+2.*q+vec2(1.7,9.2)+T*1.3),fbm(p*1.2+2.*q+vec2(8.3,2.8)-T));
  float f=fbm(p*1.1+2.4*w);
  vec3 bg=vec3(.047,.051,.063);
  vec3 vio=vec3(.545,.192,1.);
  vec3 pink=vec3(1.,.48,.85);
  vec3 cyan=vec3(.56,.91,1.);
  vec3 col=bg;
  col=mix(col,vio*.5,smoothstep(.42,1.,f)*.85);
  col=mix(col,pink*.45,smoothstep(.55,1.,w.x)*.35);
  col=mix(col,cyan*.35,smoothstep(.62,1.,q.y)*.28);
  // iridescent ribbon
  float rib=sin(p.x*2.4+f*5.+t*.15)*.5+.5; col+=vec3(.25,.12,.45)*pow(rib,12.)*.35;
  // mouse bloom
  vec2 mm=(m-.5)*vec2(r.x/r.y,1.); float d=length(p-mm*vec2(1.,-1.));
  col+=vio*.18*exp(-d*d*5.);
  // tiny stars
  vec2 g=(gl_FragCoord.xy-vec2(0.,s))/3.; float st=step(.9985,h(floor(g)))*(.5+.5*sin(t*2.+h(floor(g))*40.));
  col+=st*.6;
  // vignette
  col*=1.-.55*pow(length(uv-.5)*1.25,2.);
  gl_FragColor=vec4(col,1.);
}`;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(["r", "t", "m", "s"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    const scale = 0.5; // render at half-res; it's soft anyway
    const resize = () => {
      canvas.width = Math.round(innerWidth * scale);
      canvas.height = Math.round(innerHeight * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    addEventListener("resize", resize);
    const t0 = performance.now();
    const frame = (now) => {
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      gl.uniform2f(U.r, canvas.width, canvas.height);
      gl.uniform1f(U.t, reduced ? 20 : (now - t0) / 1000);
      gl.uniform2f(U.m, mouse.x, mouse.y);
      gl.uniform1f(U.s, scrollY * scale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduced) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ---------- cursor glow ---------- */
  const glow = $(".cursor-glow");
  addEventListener("pointermove", (e) => {
    mouse.tx = e.clientX / innerWidth;
    mouse.ty = e.clientY / innerHeight;
    if (glow) glow.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  }, { passive: true });

  /* ---------- nav + parallax ---------- */
  const nav = $("#nav");
  const parallax = $$("[data-parallax]");
  const onScroll = () => {
    scrollY = window.scrollY;
    nav.classList.toggle("scrolled", scrollY > 40);
    if (reduced) return;
    for (const el of parallax) {
      const rect = el.parentElement.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const k = parseFloat(el.dataset.parallax);
      el.style.transform = `translate3d(0, ${(rect.top + rect.height / 2 - innerHeight / 2) * -k}px, 0)`;
    }
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- reveal ---------- */
  $$(".hero .reveal").forEach((el, i) => el.style.setProperty("--d", `${0.15 + i * 0.12}s`));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
  $$(".reveal, .flow li").forEach((el) => io.observe(el));
  $$(".feature-list .reveal, .flow .reveal, .pillars .reveal").forEach((el) => {
    el.style.setProperty("--d", `${[...el.parentElement.children].indexOf(el) * 0.12}s`);
  });

  /* ---------- tilt ---------- */
  if (!reduced && matchMedia("(hover: hover)").matches) {
    $$("[data-tilt]").forEach((el) => {
      const base = getComputedStyle(el).transform === "none" ? "" : getComputedStyle(el).transform;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `${base} rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    });
  }

  const zh = () => document.documentElement.lang === "zh-CN";
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const LINKS = window.POPPER_LINKS || {};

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
      const state = $(".get-state", el);
      if (state) {
        const d = state.dataset;
        state.textContent = url ? (zh() ? d.readyZh : d.ready) : (zh() ? d.soonZh : d.soon);
      }
      const qr = $(".dl-qr", el);
      if (qr) {
        qr.dataset.label = zh() ? "即将上线" : "Coming soon";
        if (url && os === "desktop" && !qr.childElementCount) qr.innerHTML = qrSvg(url);
      }
    });
    $$("[data-dl-link]").forEach((a) => {
      const url = LINKS[a.dataset.dlLink];
      a.classList.toggle("soon", !url);
      if (url) a.href = url; else a.removeAttribute("href");
      a.dataset.soonLabel = zh() ? "即将上线" : "soon";
    });
  };
  // qrcode.js is a deferred script listed before this one, so it has already run.
  applyLinks();

  /* ---------- hero tips & gifts ---------- */
  const tipStream = $("#tipStream");
  const names = ["0x7a…f3", "luna.eth", "0xC0…ffee", "bubbl.sol", "mira_stan", "0x91…2b", "nightowl.eth", "degen.bnb"];
  const TIPS = {
    en: ["+1 USDC", "+5 USDC", "+0.02 SOL", "+20 USDC", "🌹 Rose", "🚀 Rocket", "🪙 Golden Bitcoin", "+0.01 ETH", "♥ ×12"],
    zh: ["+1 USDC", "+5 USDC", "+0.02 SOL", "+20 USDC", "🌹 玫瑰", "🚀 火箭", "🪙 黄金比特币", "+0.01 ETH", "♥ ×12"],
  };
  const spawnTip = () => {
    if (!tipStream || document.hidden) return;
    const el = document.createElement("div");
    el.className = "tip";
    el.style.setProperty("--dx", `${-10 - Math.random() * 60}px`);
    el.innerHTML = `<i></i>${pick(TIPS[zh() ? "zh" : "en"])}`;
    tipStream.appendChild(el);
    el.addEventListener("animationend", () => el.remove());
  };
  if (!reduced) setInterval(spawnTip, 1100);
  else spawnTip();

  const live = $("[data-count-live]");
  let viewers = 12400;
  setInterval(() => {
    viewers += Math.round((Math.random() - 0.35) * 60);
    if (live) live.textContent = `${(viewers / 1000).toFixed(1)}k`;
  }, 1800);

  /* ---------- live chat (danmu) ---------- */
  const chat = $("#chat");
  const LINES = {
    en: ["why'd you add here?", "gm from Lisbon", "that entry was clean", "what's your stop?", "just bought the same 🫡",
      "chart on screen pls", "W stream", "funding flipped, careful", "how do I set a limit order?", "pop pop pop 🫧", "who else is in?"],
    zh: ["为什么在这里加仓？", "早上好，来自上海", "这个入场点漂亮", "止损设在哪？", "刚刚跟买了 🫡",
      "能共享一下图表吗", "主播太强了", "资金费率翻了，小心", "限价单怎么挂？", "冲冲冲 🫧", "还有谁上车了？"],
  };
  const GIFTS = {
    en: ["a Rose 🌹", "a Rocket 🚀", "a Golden Bitcoin 🪙", "5 USDC", "0.05 SOL"],
    zh: ["一朵玫瑰 🌹", "一枚火箭 🚀", "一枚黄金比特币 🪙", "5 USDC", "0.05 SOL"],
  };
  const pushChat = () => {
    if (!chat || document.hidden) return;
    const L = zh() ? "zh" : "en";
    const el = document.createElement("div");
    const gift = Math.random() < 0.22;
    el.className = "chat-msg" + (gift ? " tipmsg" : "");
    el.innerHTML = gift
      ? `<span class="addr">${pick(names)}</span><span>${L === "zh" ? "送出" : "sent"} <b>${pick(GIFTS[L])}</b></span>`
      : `<span class="addr">${pick(names)}</span><span>${pick(LINES[L])}</span>`;
    chat.appendChild(el);
    while (chat.children.length > 9) chat.firstElementChild.remove();
  };
  for (let i = 0; i < 6; i++) pushChat();
  if (!reduced) setInterval(pushChat, 1400);

  /* ---------- reel: auto drift + drag ---------- */
  const reel = $("#reel");
  const track = $(".reel-track", reel);
  if (track) {
    track.append(...[...track.children].map((n) => { const c = n.cloneNode(true); c.setAttribute("aria-hidden", "true"); return c; }));
    let x = 0, v = reduced ? 0 : -0.45, dragging = false, lastX = 0, dragV = 0, hover = false;
    const half = () => track.scrollWidth / 2;
    reel.addEventListener("pointerenter", () => (hover = true));
    reel.addEventListener("pointerleave", () => (hover = false));
    reel.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".mint")) return;
      dragging = true; lastX = e.clientX; dragV = 0; reel.classList.add("dragging"); reel.setPointerCapture(e.pointerId);
    });
    reel.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dragV = e.clientX - lastX; x += dragV; lastX = e.clientX;
    });
    const end = () => { dragging = false; reel.classList.remove("dragging"); };
    reel.addEventListener("pointerup", end);
    reel.addEventListener("pointercancel", end);
    const tick = () => {
      if (!dragging) { dragV *= 0.94; x += dragV + (hover ? v * 0.25 : v); }
      const w = half();
      if (w > 0) { if (x <= -w) x += w; if (x > 0) x -= w; }
      track.style.transform = `translate3d(${x}px,0,0)`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  // "Buy the same" on a sample post opens the web app.
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".mint") || !LINKS.web) return;
    window.open(LINKS.web, "_blank", "noopener");
  });

  /* ---------- manifesto reveal (word by word in EN, character by character in 中文) ---------- */
  const man = $("#manifesto");
  let words = [];
  const updateMan = () => {
    if (!man) return;
    const r = man.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
    const on = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle("on", i < on));
  };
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
    words = $$(".w", man);
    updateMan();
  };
  wrapMan();
  addEventListener("scroll", updateMan, { passive: true });

  /* ---------- language switch ---------- */
  document.addEventListener("langchange", () => {
    applyLinks();
    wrapMan();
    if (chat) { chat.textContent = ""; for (let i = 0; i < 6; i++) pushChat(); }
  });
})();
