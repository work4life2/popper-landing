import * as THREE from "./vendor/three.module.min.js";

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

/* Language: English lives in the DOM, Chinese in data-zh (see i18n.js). Strings made here go through t(). */
const isZh = () => document.documentElement.lang.startsWith("zh");
const t = (en, zh) => (isZh() ? zh : en);
const onLang = (fn) => document.addEventListener("langchange", fn);

/* Download entries: a URL in window.POPPER_LINKS turns the entry into a link. */
const LINKS = window.POPPER_LINKS ?? {};
$$("[data-dl]").forEach((a) => {
  const url = LINKS[a.dataset.dl];
  const state = $("small[data-soon]", a);
  if (url) a.href = url;
  else a.removeAttribute("href");
  if (state) {
    state.textContent = url ? state.dataset.ready : state.dataset.soon;
    state.dataset.zh = url ? state.dataset.readyZh : state.dataset.soonZh;
  }
});

/* Where the on-air orb sits on the stage (CSS px, viewport space). */
const stageOrb = () => {
  const W = innerWidth, H = innerHeight;
  return { x: W / 2, y: H / 2, r: W < 700 ? W * 0.15 : Math.min(W, H) * 0.105 };
};

/* =========================================================
   AUDIO — tiny WebAudio engine (pops overlap, pitch varies)
   ========================================================= */
const audio = {
  ctx: null,
  on: false,
  buffers: {},
  music: $("#musicBed"),
  analyser: null,
  async init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    const load = async (name, url) => {
      try {
        const buf = await (await fetch(url)).arrayBuffer();
        this.buffers[name] = await this.ctx.decodeAudioData(buf);
      } catch { /* sound is optional */ }
    };
    await load("pop", "assets/sfx-pop.mp3");
    const src = this.ctx.createMediaElementSource(this.music);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    src.connect(this.musicGain).connect(this.analyser).connect(this.master);
  },
  play(name, { rate = 1, gain = 0.8 } = {}) {
    if (!this.on || !this.ctx || !this.buffers[name]) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffers[name];
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(this.master);
    s.start();
  },
  async set(on) {
    this.on = on;
    if (on) {
      await this.init();
      await this.ctx?.resume();
      this.music.play().catch(() => {});
      this.musicGain?.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.8);
    } else if (this.ctx) {
      this.musicGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      setTimeout(() => !this.on && this.music.pause(), 900);
    }
    const btn = $("#soundToggle");
    btn.setAttribute("aria-pressed", String(on));
    this.label();
  },
  label() {
    $("#soundLabel").textContent = this.on ? t("Sound on", "声音 开") : t("Sound off", "声音 关");
  },
};
$("#soundToggle").addEventListener("click", () => audio.set(!audio.on));
onLang(() => audio.label());

/* =========================================================
   CURSOR — the purple dot from the logo, everywhere
   ========================================================= */
const cursor = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2, vx: 0, vy: 0 };
const cursorEl = $("#cursor");
const cursorLabel = $("#cursorLabel");
addEventListener("pointermove", (e) => {
  cursor.tx = e.clientX;
  cursor.ty = e.clientY;
});
document.addEventListener("pointerover", (e) => {
  const t = e.target.closest("[data-cursor]");
  cursorEl.classList.toggle("is-big", !!t);
  if (t) cursorLabel.textContent = t.dataset.cursor;
});
addEventListener("pointerdown", () => gsap.to(cursorEl, { scale: 0.7, duration: 0.15 }));
addEventListener("pointerup", () => gsap.to(cursorEl, { scale: 1, duration: 0.5, ease: "elastic.out(1,0.4)" }));
gsap.ticker.add(() => {
  const px = cursor.x, py = cursor.y;
  cursor.x = lerp(cursor.x, cursor.tx, 0.22);
  cursor.y = lerp(cursor.y, cursor.ty, 0.22);
  cursor.vx = cursor.x - px;
  cursor.vy = cursor.y - py;
  cursorEl.style.transform = `translate3d(${cursor.x}px, ${cursor.y}px, 0)`;
});

/* =========================================================
   SMOOTH SCROLL
   ========================================================= */
let lenis = null;
if (!reduceMotion) {
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 1, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
$$('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    const id = a.getAttribute("href");
    if (id.length < 2) return;
    const el = $(id);
    if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { duration: 1.8 }) : el.scrollIntoView({ behavior: "smooth" });
  }),
);

/* nav hides on the way down */
let lastY = 0;
ScrollTrigger.create({
  onUpdate: (self) => {
    const y = self.scroll();
    $("#nav").classList.toggle("is-hidden", y > 200 && y > lastY);
    lastY = y;
  },
});

/* =========================================================
   THE BLOB — raymarched liquid glass, lives in the headline
   ========================================================= */
const blob = (() => {
  const canvas = $("#blob");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  } catch {
    $("#dotSlot").classList.add("no-gl");
    return null;
  }
  const dpr = Math.min(devicePixelRatio, innerWidth > 1600 ? 1.25 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uRes: { value: new THREE.Vector2() },
    uCenter: { value: new THREE.Vector2() },
    uRadius: { value: 60 },
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector3(9, 9, 0) },
    uHover: { value: 0 },
    uWobble: { value: 0 },
    uMainR: { value: 0 },
    uBurst: { value: 0 },
    uBurstR: { value: 0 },
    uSat: { value: 1 },
    uAlpha: { value: 1 },
    uGlass: { value: 0 },
    uTilt: { value: new THREE.Vector2() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec2 uRes, uCenter, uTilt;
      uniform float uRadius, uTime, uHover, uWobble, uMainR, uBurst, uBurstR, uSat, uAlpha, uGlass;
      uniform vec3 uMouse;

      float smin(float a, float b, float k){
        float h = clamp(0.5 + 0.5*(b-a)/k, 0., 1.);
        return mix(b, a, h) - k*h*(1.-h);
      }
      vec3 dropDir(float i){
        float a = i*2.39996 + 0.4;
        float z = 1. - (i+0.5)/5.;
        float r = sqrt(1. - z*z);
        return normalize(vec3(cos(a)*r, sin(a)*r, z*0.6));
      }
      float map(vec3 q){
        float t = uTime;
        float w = 0.03 + uWobble*0.16;
        float disp = sin(q.x*3.1 + t*1.3)*sin(q.y*2.7 + t*1.1)*sin(q.z*2.9 + t*0.9) * w;
        disp += sin(q.x*6.0 - t*2.0 + q.y*4.0) * 0.012;
        float d = length(q) - uMainR + disp;

        // orbiting satellites that bud off and melt back in
        for (int i = 0; i < 4; i++){
          float fi = float(i);
          float sp = 0.35 + fi*0.11;
          float a = t*sp + fi*1.7;
          float rr = 1.02 + 0.42*(0.5 + 0.5*sin(t*0.55 + fi*2.1));
          vec3 c = vec3(cos(a)*rr, sin(a*1.13)*rr*0.75, sin(a)*0.55) * uMainR;
          float s = (0.13 + 0.05*sin(fi*3.1)) * uSat * uMainR;
          d = smin(d, length(q - c) - s, 0.32*uMainR*uSat + 0.0005);
        }
        // cursor droplet — stretches toward the pointer like goo
        if (uHover > 0.001){
          d = smin(d, length(q - uMouse) - 0.2*uHover, 0.55);
        }
        // pop burst
        if (uBurstR > 0.001){
          for (int i = 0; i < 10; i++){
            float fi = float(i);
            vec3 dir = dropDir(fi);
            float dist = uBurst * (2.2 + 0.9*fract(sin(fi*12.9)*43758.5));
            float s = uBurstR * (0.6 + 0.6*fract(sin(fi*7.7)*9631.3));
            d = smin(d, length(q - dir*dist) - s, 0.12);
          }
        }
        return d;
      }
      vec3 calcNormal(vec3 p){
        vec2 e = vec2(0.0015, 0.);
        return normalize(vec3(
          map(p+e.xyy) - map(p-e.xyy),
          map(p+e.yxy) - map(p-e.yxy),
          map(p+e.yyx) - map(p-e.yyx)));
      }
      // studio environment: soft boxes + a horizon band
      vec3 env(vec3 r){
        vec3 col = vec3(0.04, 0.02, 0.09);
        col += vec3(0.55, 0.42, 1.0) * smoothstep(0.2, 1.0, r.y) * 0.35;
        float box1 = smoothstep(0.82, 0.97, dot(r, normalize(vec3(0.55, 0.75, 0.45))));
        float box2 = smoothstep(0.9, 0.99, dot(r, normalize(vec3(-0.7, 0.2, 0.5))));
        float ring = smoothstep(0.25, 0.0, abs(r.y + 0.2)) * 0.12;
        col += vec3(1.0) * box1 * 1.6 + vec3(0.75, 0.6, 1.0) * box2 * 0.7 + vec3(0.6, 0.3, 1.0) * ring;
        return col;
      }
      vec3 irid(float x){ return 0.5 + 0.5*cos(6.2831*(x + vec3(0.0, 0.33, 0.67))); }

      void main(){
        vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
        float ext = max(2.3, uBurst*3.3 + 1.2);
        if (uHover > 0.001) ext = max(ext, length(uMouse.xy) + 0.8);
        if (length(p) > ext + 0.6){ discard; }

        vec3 ro = vec3(p, 4.0);
        vec3 rd = vec3(0., 0., -1.);
        float t = 0.;
        float minD = 1e9;
        bool hit = false;
        for (int i = 0; i < 80; i++){
          vec3 pos = ro + rd*t;
          float d = map(pos);
          minD = min(minD, d);
          if (d < 0.001){ hit = true; break; }
          t += d * 0.9;
          if (t > 8.) break;
        }
        vec3 violet = vec3(0.522, 0.176, 0.992);
        if (!hit){
          float glow = exp(-max(minD, 0.)*5.0) * 0.38 * uMainR;
          gl_FragColor = vec4(violet*glow, glow) * uAlpha;
          return;
        }
        vec3 pos = ro + rd*t;
        vec3 n = calcNormal(pos);
        vec3 v = -rd;
        // tilt the world a little with the pointer — highlights slide across the glass
        vec3 nt = normalize(n + vec3(uTilt*0.35, 0.));
        float ndv = clamp(dot(nt, v), 0., 1.);
        float fres = pow(1. - ndv, 3.0);
        vec3 r = reflect(-v, nt);

        vec3 deep = vec3(0.16, 0.02, 0.42);
        vec3 body = mix(deep, violet, smoothstep(-0.4, 0.9, nt.y*0.5 + nt.z*0.7));
        // fake subsurface — light pooling at the bottom
        body += vec3(0.55, 0.25, 1.0) * smoothstep(0.2, -0.9, nt.y) * 0.35 * ndv;
        vec3 col = body;
        col += env(r) * (0.25 + fres*0.9);
        col += irid(fres*1.3 + nt.x*0.25 + uTime*0.03) * fres * 0.45;
        float spec = pow(max(dot(r, normalize(vec3(0.5, 0.7, 0.5))), 0.), 90.);
        col += vec3(1.) * spec * 2.2;
        col += vec3(0.85, 0.75, 1.0) * fres * 0.6;
        // thin bright glass rim, like the film's sphere
        col += vec3(1.0, 0.95, 1.0) * pow(1. - ndv, 7.) * (0.8 + uGlass*1.6);
        col = mix(col, col * vec3(0.92, 0.85, 1.08), uGlass*0.5);
        col = col / (1. + col*0.35);
        gl_FragColor = vec4(col, 1.) * uAlpha;
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  const state = {
    get slot() { return document.getElementById("dotSlot"); },
    transition: 0, // 0 = in the headline, 1 = centre stage
    swell: 1,
    visible: true,
    hover: 0,
    wobble: 0,
    tilt: new THREE.Vector2(),
  };

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    uniforms.uRes.value.set(innerWidth * dpr, innerHeight * dpr);
  }
  addEventListener("resize", resize);
  resize();

  const clock = new THREE.Clock();
  function frame() {
    if (!state.visible) return;
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;
    const r = state.slot.getBoundingClientRect();
    const a = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    const b = stageOrb();
    const k = smooth(state.transition);
    const cx = lerp(a.x, b.x, k), cy = lerp(a.y, b.y, k), rad = lerp(a.r, b.r, k) * state.swell;
    uniforms.uCenter.value.set(cx * dpr, (innerHeight - cy) * dpr);
    uniforms.uRadius.value = rad * dpr;
    // satellites tuck in as the dot becomes the on-air orb
    uniforms.uSat.value = 1 - k;
    uniforms.uGlass.value = k;

    // pointer in blob space
    const mx = (cursor.x - cx) / rad, my = -(cursor.y - cy) / rad;
    const md = Math.hypot(mx, my);
    const wantHover = finePointer && state.transition < 0.05 && md < 3.4 && md > 0.6 ? smooth(clamp((3.4 - md) / 1.6, 0, 1)) : 0;
    state.hover = lerp(state.hover, wantHover, 0.08);
    const stretch = Math.min(md, 2.1) / Math.max(md, 0.0001);
    uniforms.uMouse.value.set(mx * stretch * 0.92, my * stretch * 0.92, 0.25);
    uniforms.uHover.value = state.hover;
    const speed = Math.hypot(cursor.vx, cursor.vy);
    state.wobble = lerp(state.wobble, clamp(speed / 40, 0, 1) * (1 - k), 0.06);
    uniforms.uWobble.value = state.wobble;
    state.tilt.lerp(new THREE.Vector2(clamp(mx / 6, -0.5, 0.5), clamp(my / 6, -0.5, 0.5)), 0.05);
    uniforms.uTilt.value.copy(state.tilt).multiplyScalar(1 - k);

    renderer.render(scene, camera);
  }
  gsap.ticker.add(frame);

  function pop() {
    audio.play("pop", { rate: 0.9 + Math.random() * 0.2 });
    const tl = gsap.timeline();
    tl.to(uniforms.uMainR, { value: 1.18, duration: 0.12, ease: "power2.out" })
      .set(uniforms.uBurstR, { value: 0.3 })
      .to(uniforms.uMainR, { value: 0.0, duration: 0.18, ease: "power3.in" })
      .to(uniforms.uBurst, { value: 1, duration: 0.9, ease: "expo.out" }, "<")
      .to(uniforms.uBurstR, { value: 0, duration: 0.9, ease: "power2.in" }, "<")
      .set(uniforms.uBurst, { value: 0 })
      .to(uniforms.uMainR, { value: 1, duration: 1.4, ease: "elastic.out(1, 0.38)" }, "-=0.35");
    return tl;
  }
  // appear: born from nothing with a pop
  function appear() {
    uniforms.uMainR.value = 0;
    uniforms.uBurstR.value = 0.26;
    uniforms.uBurst.value = 0.05;
    gsap.timeline()
      .to(uniforms.uBurst, { value: 0.9, duration: 1.1, ease: "expo.out" })
      .to(uniforms.uBurstR, { value: 0, duration: 1.0, ease: "power2.in" }, "<")
      .to(uniforms.uMainR, { value: 1, duration: 1.6, ease: "elastic.out(1, 0.35)" }, "<0.1")
      .set(uniforms.uBurst, { value: 0 });
  }

  document.addEventListener("click", (e) => e.target.closest("#dotSlot") && pop());
  return { state, uniforms, pop, appear, canvas };
})();
if (!blob) $("#dotSlot").classList.add("no-gl");

// No entry screen: the hero plays as soon as the fonts are ready.
(document.fonts?.ready ?? Promise.resolve()).then(() =>
  requestAnimationFrame(() => {
    ScrollTrigger.refresh();
    heroIntro();
  }),
);

/* =========================================================
   HERO intro + the dot's walk to centre stage
   ========================================================= */
gsap.set(".hero__meta, .hero__foot", { autoAlpha: 0, y: 20 });
gsap.set("#heroRoom", { autoAlpha: 0, y: 90 });
gsap.set("#heroRoom img", { scale: 1.18 });
function heroIntro() {
  document.documentElement.classList.add("is-ready");
  const tl = gsap.timeline();
  tl.fromTo(".hero__title .word", { yPercent: 110 }, { yPercent: 0, duration: 1.3, ease: "expo.out", stagger: 0.07 })
    .add(() => blob?.appear(), 0.45)
    .to("#heroRoom", { autoAlpha: 1, y: 0, duration: 1.6, ease: "expo.out" }, 0.25)
    .to("#heroRoom img", { scale: 1, duration: 2.4, ease: "expo.out", clearProps: "transform" }, 0.25)
    .to(".hero__meta, .hero__foot", { autoAlpha: 1, y: 0, duration: 1, ease: "expo.out", stagger: 0.1 }, 0.6);
}

// hero scroll: the dot leaves the sentence and takes centre stage
ScrollTrigger.create({
  trigger: ".hero",
  start: "top top",
  end: "bottom top",
  scrub: true,
  onUpdate: (self) => {
    if (blob) blob.state.transition = self.progress;
  },
});
gsap.to(".hero__title", { yPercent: -30, opacity: 0, filter: "blur(12px)", ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "70% top", scrub: true } });
// Explicit start values and no immediate render: these elements are hidden until the intro runs, and a plain
// .to() would record that hidden state as the place to come back to when you scroll up again.
gsap.fromTo(".hero__foot, .hero__meta", { opacity: 1 }, { opacity: 0, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".hero", start: "10% top", end: "40% top", scrub: true } });
// the room is faded on its inner layer, so the intro (outer) and the scroll (inner) never fight over one element
gsap.fromTo(".hero__room-clip", { opacity: 1, y: 0, scale: 1 }, { opacity: 0, y: -110, scale: 0.94, ease: "none", immediateRender: false, scrollTrigger: { trigger: ".hero", start: "8% top", end: "62% top", scrub: true } });

// captions over the stage
const caps = $$(".cap");
const capRanges = [[0.03, 0.2], [0.26, 0.52], [0.62, 0.84]];
ScrollTrigger.create({
  trigger: ".portal",
  start: "top top",
  end: "bottom bottom",
  scrub: true,
  onUpdate: (self) => {
    const p = self.progress;
    caps.forEach((c, i) => {
      const [a, b] = capRanges[i];
      const local = clamp((p - a) / (b - a), 0, 1);
      const o = local < 0.2 ? local / 0.2 : local > 0.8 ? (1 - local) / 0.2 : 1;
      c.style.opacity = o;
      const base = i === 2 && innerWidth > 900 ? "translateY(-50%) " : "";
      c.style.transform = `${base}translateY(${(0.5 - local) * 60}px)`;
      c.style.filter = `blur(${(1 - o) * 10}px)`;
    });
  },
});

/* =========================================================
   GOING LIVE — the scroll-driven stage that replaced the film.
   1) the dot is on air: a voice waveform around it, signal ripples on a tilted plane
   2) the audience pours in as a disk of particles while the counter climbs
   3) the orb opens as a liquid-glass portal into the room, and the camera pushes through
   Everything is a pure function of scroll progress, so it scrubs both ways.
   ========================================================= */
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

const stage = (() => {
  const wrap = $("#stage"), canvas = $("#stageGL");
  const roomEl = $("#stageRoom"), ui = $("#stageUI");
  const badge = $("#stageBadge"), countBox = $("#stageCountBox"), countEl = $("#stageCount"), viewersEl = $("#stageViewers");
  const S = { p: 0, ps: 0, seen: false, hold: false, level: 0, wasOpen: false };
  new IntersectionObserver(([e]) => (S.seen = e.isIntersecting)).observe(wrap);

  /* ---------- the streamer's voice: 32 bands, from the music when sound is on, synthesised otherwise ---------- */
  const BANDS = 32;
  const lv = new Float32Array(BANDS);
  const specData = new Uint8Array(BANDS * 4);
  let fbuf = null;
  const voice = (time) => {
    let sum = 0;
    const live = audio.on && audio.analyser;
    if (live) {
      fbuf ??= new Uint8Array(audio.analyser.frequencyBinCount);
      audio.analyser.getByteFrequencyData(fbuf);
    }
    // speech-like envelope: phrases, syllables, breaths
    const talk = Math.max(0, Math.sin(time * 1.3) + 0.6 * Math.sin(time * 3.1 + 1) + 0.4 * Math.sin(time * 7.3)) / 1.4;
    const syll = 0.55 + 0.45 * Math.sin(time * 11);
    for (let i = 0; i < BANDS; i++) {
      const n = 0.5 + 0.5 * Math.sin(i * 1.7 + time * (4 + (i % 5)));
      const synth = (0.16 + talk * syll * 0.95) * (0.25 + 0.75 * n * n) * (1 - (i / BANDS) * 0.45);
      const target = live ? Math.max(Math.pow(fbuf[2 + i * 2] / 255, 1.6), synth * 0.25) : synth;
      lv[i] = lerp(lv[i], target, target > lv[i] ? 0.4 : 0.14);
      sum += lv[i];
      specData[i * 4] = Math.round(clamp(lv[i], 0, 1) * 255);
    }
    S.level = sum / BANDS;
  };

  /* ---------- WebGL ---------- */
  let gl = null;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    const dpr = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const img = new THREE.TextureLoader().load("assets/img/live.jpg");
    img.minFilter = img.magFilter = THREE.LinearFilter;
    img.generateMipmaps = false;
    const spec = new THREE.DataTexture(specData, BANDS, 1, THREE.RGBAFormat);
    spec.minFilter = spec.magFilter = THREE.LinearFilter;

    const U = {
      uRes: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector2(1, 1) },
      uPar: { value: new THREE.Vector2() },
      uR: { value: 100 }, uDpr: { value: dpr }, uTime: { value: 0 }, uCorner: { value: 1 },
      uThru: { value: 0 }, uOpen: { value: 0 }, uReveal: { value: 0 }, uWobble: { value: 0 }, uLens: { value: 1 }, uRim: { value: 1 },
      uWave: { value: 0 }, uRip: { value: 0 }, uHaze: { value: 0 }, uSin: { value: 0.31 }, uRoll: { value: -0.2 },
      uShockR: { value: 0 }, uShockA: { value: 0 }, uOrbR: { value: 1 },
      uImgAspect: { value: 768 / 1376 }, uFocus: { value: 0.54 }, uZoom: { value: 1 }, uBlur: { value: 0 }, uExpo: { value: 1 }, uShade: { value: 0 }, uOut: { value: 0 },
      uJoin: { value: 0 }, uWarp: { value: 0 }, uFade: { value: 1 }, uSpread: { value: 1 }, uCos: { value: 0.95 }, uLevel: { value: 0 },
      uImg: { value: img }, uSpec: { value: spec },
    };

    const COMMON = /* glsl */ `
      precision highp float;
      uniform vec2 uRes, uC, uBox;
      uniform float uR, uDpr, uTime, uCorner, uSin, uRoll, uOrbR;
      const float PI = 3.14159265, TAU = 6.2831853;
      const vec3 VIOLET = vec3(0.522, 0.176, 0.992), HI = vec3(0.663, 0.439, 1.0), PAPER = vec3(0.957, 0.949, 0.933), INK = vec3(0.047, 0.051, 0.063), LIVE = vec3(1.0, 0.302, 0.427);
      float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
    `;

    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: COMMON + /* glsl */ `
          uniform float uThru, uOpen, uReveal, uWobble, uLens, uRim, uWave, uRip, uHaze, uShockR, uShockA, uImgAspect, uFocus, uZoom, uBlur, uExpo, uShade, uOut, uLevel;
          uniform vec2 uPar;
          uniform sampler2D uImg, uSpec;

          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          // the stream, cover-fitted to the portal's rectangle (u: -.5 .. .5 across the box, y up)
          vec3 photo(vec2 u){
            float ab = uBox.x / uBox.y;
            float sy = 1.;
            if (ab > uImgAspect) { sy = uImgAspect / ab; u.y *= sy; } else u.x *= ab / uImgAspect;
            u /= uZoom;
            u += vec2(.5, .5 + (uFocus - .5) * (1. - sy)) + uPar;
            return texture2D(uImg, clamp(u, 0.002, 0.998)).rgb;
          }

          void main(){
            vec2 q = gl_FragCoord.xy - uC;
            float rn = length(q) / uR;
            vec3 col = vec3(0.);

            // violet air around the orb, breathing with the voice
            col += VIOLET * uHaze * (0.15 + 0.25*uLevel) * (exp(-rn*0.6) + 0.3*exp(-rn*0.14));

            // --- signal ripples on a tilted plane through the orb ---
            if (uRip > 0.001) {
              vec2 pr = rot(-uRoll) * q / uR;
              float rr = length(vec2(pr.x, pr.y / uSin));
              float ph = rr*1.5 - uTime*1.8;
              float fw = fwidth(ph);
              float x = fract((ph - PI*0.5) / TAU + 0.5) - 0.5;          // distance to the nearest crest, in cycles
              float px = abs(x) * TAU / max(fw, 1e-4);                   // ...in pixels
              float line = smoothstep(1.6*uDpr, 0., px) * smoothstep(2.2, 0.8, fw);
              float swell = (0.5 + 0.5*cos(x*TAU)) * 0.1;
              float env = exp(-rr*0.19) * smoothstep(1.0, 2.1, rr);
              // the far half of the plane passes behind the orb
              float behind = step(0., pr.y) * (1. - smoothstep(uOrbR*0.97, uOrbR*1.03, rn));
              col += mix(HI, PAPER, line*0.35) * (line*0.85 + swell) * env * uRip * (1. - behind);
            }

            // --- the voice: a ring of bars around the orb ---
            if (uWave > 0.001) {
              float a2 = atan(q.x, q.y);                                  // 0 at the top, mirrored left/right
              float N = 128.;
              float fa = (a2 + PI) / TAU * N;
              float idx = floor(fa), f = fract(fa);
              float m = abs((idx + .5) / N * 2. - 1.);
              float lev = texture2D(uSpec, vec2(m*0.94 + 0.03, .5)).r;
              float inner = uOrbR + 0.3;
              float h = 0.05 + lev*0.95;
              float rad = rn - inner;
              float aa = 1.5*uDpr / uR;
              float bar = smoothstep(0., aa, rad) * smoothstep(h + aa, h, rad) * smoothstep(0.33, 0.25, abs(f - .5));
              vec3 bc = mix(PAPER, HI, clamp(rad / 0.6, 0., 1.));
              col += bc * bar * uWave;
              col += VIOLET * uWave * lev * 0.55 * exp(-max(rad, 0.)*5.) * step(-0.05, rad);
              col += PAPER * 0.3 * uWave * smoothstep(1.3*uDpr, 0., abs(rn - inner + 0.07) * uR);
            }

            // --- the portal: circle → rounded card → past the screen ---
            float inside = 0.;
            if (uOpen > 0.001) {
              float ang = atan(q.y, q.x);
              float wob = (sin(ang*2. + uTime*1.4) + .5*sin(ang*3. - uTime*1.9) + .25*sin(ang*5. + uTime*2.3)) * uWobble;
              float d = sdBox(q, uBox, uCorner) + wob;
              float aa = 1.2*uDpr;
              inside = smoothstep(aa, -aa, d);
              float edge = smoothstep(-uR*0.55, 0., d);                   // 0 deep inside → 1 at the glass rim
              vec2 u = q / (2.*uBox);
              u *= 1. - edge*edge*0.07*uLens;                             // the rim bends the picture like thick glass
              float ca = edge*0.01*uLens + uBlur*0.012;
              vec3 ph = vec3(0.);
              for (int i = 0; i < 8; i++) {                                // radial blur while we push through
                float s = 1. - uBlur * float(i) / 8. * 0.38;
                ph.r += photo(u * s * (1. + ca)).r;
                ph.g += photo(u * s).g;
                ph.b += photo(u * s * (1. - ca)).b;
              }
              ph = ph / 8. * uExpo;
              float vy = u.y + .5;
              ph = mix(ph, INK, smoothstep(0.52, 0.0, vy) * 0.9 * uShade);
              ph = mix(ph, INK, smoothstep(0.76, 1.0, vy) * 0.42 * uShade);
              // before the picture clears, the inside is the orb's own violet glass
              vec3 glass = mix(vec3(0.16, 0.02, 0.42), VIOLET, smoothstep(-1., 1., q.y / max(uBox.y, 1.)));
              glass += PAPER * pow(max(0., 1. - length(q/uBox - vec2(-0.3, 0.38))), 6.) * 0.5;
              float n = noise(q / uR * 1.7 + uTime*0.2) * 0.75 + noise(q / uR * 5. - uTime*0.3) * 0.25;
              float front = uReveal*2.1 - length(q / uBox)*0.9 - n*0.45;
              float rv = smoothstep(0., 0.16, front);
              vec3 interior = mix(glass, ph, rv);
              interior += mix(HI, PAPER, 0.5) * smoothstep(0.09, 0., abs(front - 0.03)) * 0.7 * step(0.001, uReveal) * (1. - uReveal);
              // stepping through: the picture gives way to a tunnel of light
              float lr = length(q) / length(uRes);
              vec2 dir = q / max(length(q), 1e-3);                       // direction, not angle: no seam where atan wraps
              float depth = log(lr + 0.02);
              float streak = noise(dir*5.5 + depth*0.55 - uTime*0.7) * noise(dir*19. + 7. - depth*0.9 + uTime*1.1);
              vec3 tunnel = VIOLET * (0.16 + 1.25*streak) * smoothstep(0., 0.45, lr) + mix(HI, PAPER, 0.6) * exp(-lr*6.5) * 1.3 + HI * streak * streak * 1.9;
              tunnel *= 1. - 0.35*smoothstep(0.25, 0.6, lr);
              interior = mix(interior, tunnel, uThru);
              interior += HI * pow(edge, 5.) * 0.5 * uRim;
              interior += PAPER * smoothstep(2.6*uDpr, 0., abs(d)) * 0.9 * uRim;
              interior = mix(interior, INK, uOut);
              col = mix(col, interior, inside * uOpen);
              col += VIOLET * (1. - inside) * exp(-max(d, 0.) / (uR*0.75)) * 0.6 * uOpen * uRim;
            }

            // the pop: a shock ring leaving the orb
            col += HI * (smoothstep(uR*0.05, 0., abs(length(q) - uShockR)) + 0.25*smoothstep(uR*0.5, 0., abs(length(q) - uShockR))) * uShockA * (1. - inside);

            float al = clamp(max(inside * uOpen, max(col.r, max(col.g, col.b))), 0., 1.);
            gl_FragColor = vec4(col, al);
          }`,
      }),
    );
    quad.frustumCulled = false;
    scene.add(quad);

    /* the audience */
    const COUNT = innerWidth < 700 ? 5000 : 13000;
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 4));
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: U, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: COMMON + /* glsl */ `
          uniform float uJoin, uWarp, uFade, uSpread, uCos, uLevel;
          attribute vec4 aSeed;
          varying vec3 vCol;
          varying float vA;
          void main(){
            // a seat in the disk: banded like the rows of an arena
            float r = 1.85 + 5.2 * pow(aSeed.x, 1.45) * uSpread;
            float rowed = floor(r*2.4 + .5) / 2.4;
            r = mix(r, rowed, 0.7 * step(0.35, aSeed.w));
            // each viewer joins at its own moment, spiralling in from far out
            float local = clamp((uJoin*1.3 - aSeed.y) / 0.3, 0., 1.);
            float e = 1. - pow(1. - local, 3.);
            float ang = aSeed.z*TAU + uTime*(0.5 / pow(r, 1.25)) - (1. - e)*2.8;
            float rad = r * (1. + (1. - e)*(2.2 + 3.*aSeed.w));
            float lift = (aSeed.w - .5) * 0.26 * sqrt(r) + sin(uTime*1.3 + aSeed.z*40.) * 0.03 * (1. + uLevel*4.);
            vec3 P = vec3(cos(ang)*rad, lift, sin(ang)*rad);
            // pushing through: the crowd streaks past the camera
            float warp = uWarp*uWarp;
            P.xz *= 1. + warp*(3. + 12.*aSeed.y);
            P.y *= 1. + warp*10.;
            // look at the disk from a little above, rolled a few degrees
            vec3 Q = vec3(P.x, P.y*uCos - P.z*uSin, P.y*uSin + P.z*uCos);
            Q.xy = rot(uRoll) * Q.xy;
            float persp = 1. / (1. - clamp(Q.z, -9., 9.)*0.05);
            vec2 scr = uC + Q.xy * uR * persp;
            gl_Position = vec4(scr / uRes * 2. - 1., 0., 1.);
            float big = step(0.985, aSeed.y);
            gl_PointSize = (1.9 + 3.0*aSeed.w*aSeed.w + big*4.) * uDpr * persp * (uR / (105.*uDpr)) * (1. + warp*2.);
            // whatever is behind the orb / the portal is hidden by it
            float d = sdBox(scr - uC, uBox, uCorner);
            float occl = (Q.z < 0. && d < 0.) ? 0. : 1.;
            float tw = 0.7 + 0.3*sin(uTime*(1.5 + aSeed.x*3.) + aSeed.z*90.);
            vA = e * uFade * occl * tw * (0.5 + 0.5*smoothstep(-6., 6., Q.z)) * (1. - warp*0.7);
            vCol = aSeed.z < 0.62 ? PAPER : (aSeed.z < 0.94 ? HI : LIVE);
            vCol = mix(vCol, PAPER, big);
          }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec3 vCol;
          varying float vA;
          void main(){
            float d = length(gl_PointCoord - .5);
            if (d > .5) discard;
            float a = smoothstep(.5, .05, d) * vA;
            gl_FragColor = vec4(vCol * a * 1.25, a * 0.7);
          }`,
      }),
    );
    points.frustumCulled = false;
    scene.add(points);

    const resize = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      renderer.setSize(w, h, false);
      U.uRes.value.set(w * dpr, h * dpr);
    };
    resize();
    addEventListener("resize", resize);
    gl = { renderer, scene, camera, U, dpr, spec };
  } catch {
    wrap.classList.add("no-gl");
  }

  /* ---------- everything on the stage, from scroll progress ---------- */
  const par = { x: 0, y: 0 };
  let shownCount = -1;
  const frame = (time) => {
    S.ps = Math.abs(S.p - S.ps) < 0.0004 ? S.p : lerp(S.ps, S.p, 0.16);
    const p = S.ps;
    const W = wrap.clientWidth, H = wrap.clientHeight, o = stageOrb();
    const mobile = W < 700;

    const k1 = easeIO(clamp((p - 0.56) / 0.11, 0, 1));   // orb → card
    const k2 = easeIO(clamp((p - 0.83) / 0.13, 0, 1));   // card → through the screen
    const open = ss(0.545, 0.575, p);
    const swell = 1 + 0.3 * ss(0.535, 0.6, p);

    // the blob is the orb until the portal takes over
    if (blob) {
      blob.state.swell = swell * (1 + S.level * 0.05 * ss(0, 0.05, p));
      blob.uniforms.uAlpha.value = 1 - ss(0.555, 0.59, p);
      const vis = p < 0.6;
      if (vis !== blob.state.visible) {
        blob.state.visible = vis;
        blob.canvas.style.visibility = vis ? "visible" : "hidden";
      }
    }
    if (!S.seen) { S.hold = false; return; }
    voice(time);

    const top = wrap.getBoundingClientRect().top;
    const cx = o.x, cy = o.y - Math.max(top, 0);
    const r0 = o.r * swell;
    const cardH = H * (mobile ? 0.3 : 0.37), cardW = (cardH * 9) / 16;
    const hw = lerp(lerp(r0, cardW, k1), W * 0.64, k2);
    const hh = lerp(lerp(r0, cardH, k1), H * 0.64, k2);
    const corner = lerp(lerp(r0, 6, k1), 0, k2);

    // pointer leans the whole scene a little
    par.x = lerp(par.x, finePointer ? cursor.x / innerWidth - 0.5 : 0, 0.05);
    par.y = lerp(par.y, finePointer ? cursor.y / innerHeight - 0.5 : 0, 0.05);
    const elev = 0.32 + par.y * 0.16;

    /* HUD */
    const hudOut = 1 - ss(0.52, 0.56, p);
    badge.style.opacity = ss(0.015, 0.06, p) * hudOut;
    badge.style.setProperty("--badge-y", `${cy + o.r * 2.45}px`);
    countBox.style.opacity = ss(0.2, 0.25, p) * hudOut;
    countBox.style.setProperty("--count-y", `${cy + o.r * 2.45 + 30}px`);
    const joinLin = clamp((p - 0.22) / 0.3, 0, 1);
    const n = Math.round(1 + 12407 * Math.pow(joinLin, 1.8)) + (joinLin >= 1 ? Math.round(Math.sin(time * 0.9) * 6 + Math.sin(time * 2.3) * 3) : 0);
    if (n !== shownCount) { shownCount = n; countEl.textContent = n.toLocaleString("en-US"); viewersEl.textContent = n.toLocaleString("en-US"); }

    /* the room's UI rides on the portal's rectangle */
    const roomOn = open > 0.01;
    roomEl.style.visibility = roomOn ? "visible" : "hidden";
    if (roomOn) {
      roomEl.style.width = `${hw * 2}px`;
      roomEl.style.height = `${hh * 2}px`;
      roomEl.style.transform = `translate3d(${cx - hw}px, ${cy - hh}px, 0)`;
      roomEl.style.borderRadius = `${corner}px`;
      ui.style.opacity = ss(0.635, 0.695, p) * (1 - ss(0.83, 0.875, p));
    }
    S.hold = p > 0.66 && p < 0.85;
    if (open > 0.5 && !S.wasOpen && S.p > S.ps) audio.play("pop", { rate: 0.8, gain: 0.9 });
    S.wasOpen = open > 0.5;

    if (!gl) return;
    const { U, dpr } = gl;
    gl.spec.needsUpdate = true;
    U.uTime.value = time;
    U.uC.value.set(cx * dpr, (H - cy) * dpr);
    U.uR.value = o.r * dpr;
    U.uOrbR.value = swell;
    U.uBox.value.set(hw * dpr, hh * dpr);
    U.uCorner.value = corner * dpr;
    U.uSin.value = Math.sin(elev);
    U.uCos.value = Math.cos(elev);
    U.uRoll.value = -0.2 + par.x * 0.14;
    U.uLevel.value = S.level;
    U.uHaze.value = ss(0, 0.08, p) * (1 - 0.7 * k1);
    U.uWave.value = ss(0, 0.05, p) * (1 - ss(0.5, 0.555, p));
    U.uRip.value = ss(0.01, 0.09, p) * (1 - ss(0.56, 0.68, p));
    U.uOpen.value = open;
    U.uReveal.value = clamp((p - 0.575) / 0.085, 0, 1);
    U.uWobble.value = (o.r * 0.05 * (1 - k1) + 0.8 * k1 * (1 - k2)) * dpr;
    U.uLens.value = 1 - 0.8 * k1;
    U.uRim.value = 1 - 0.75 * k2;
    U.uShade.value = ss(0.6, 0.68, p) * (1 - k2);
    U.uZoom.value = 1.1 - 0.1 * k1 + 0.12 * k2;
    U.uBlur.value = Math.min(1, k2 * 2);
    U.uThru.value = ss(0.06, 0.5, k2);
    U.uExpo.value = 1 + 0.5 * k2;
    U.uOut.value = ss(0.915, 0.985, p);
    U.uPar.value.set(-par.x * 0.012 * (1 - k2), par.y * 0.012 * (1 - k2));
    const sh = clamp((p - 0.555) / 0.1, 0, 1);
    U.uShockR.value = o.r * dpr * (1 + (1 - Math.pow(1 - sh, 3)) * 9);
    U.uShockA.value = sh > 0 && sh < 1 ? (1 - sh) * 0.9 : 0;
    U.uJoin.value = joinLin;
    U.uWarp.value = k2;
    U.uFade.value = 1 - ss(0.9, 0.97, p);
    U.uSpread.value = Math.min(1, (W * 0.5) / (o.r * 6.2));
    gl.renderer.render(gl.scene, gl.camera);
  };
  gsap.ticker.add(frame);

  ScrollTrigger.create({
    trigger: ".portal",
    start: "top top",
    end: "bottom bottom",
    scrub: true,
    onUpdate: (self) => (S.p = self.progress),
    onRefresh: (self) => (S.p = S.ps = self.progress),
  });

  /* ---------- life inside the room while the card holds: comments fly, hearts rise ---------- */
  const danmaku = $("#danmaku"), hearts = $("#hearts");
  const HEART = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2 0 3.6 1 5.4 3 1.8-2 3.4-3 5.4-3 3.7 0 5.7 3.9 4.2 7.3C19.500 16.4 12 21 12 21z"/></svg>`;
  const HUES = ["#a970ff", "#ff4d6d", "#f4f2ee", "#852dfd", "#c9a6ff"];
  let di = 0, lane = 0;
  setInterval(() => {
    if (!S.hold || document.visibilityState !== "visible") return;
    const m = MSGS[di++ % MSGS.length];
    const el = document.createElement("span");
    el.className = "dm";
    el.innerHTML = `<b>${m.who}</b>${t(...m.text)}`;
    danmaku.appendChild(el);
    const w = danmaku.clientWidth;
    lane = (lane + 1 + (di % 2)) % 4;
    gsap.fromTo(el, { x: w + 10, y: lane * 36 }, { x: -el.offsetWidth - 20, duration: 5 + Math.random() * 2.5, ease: "none", onComplete: () => el.remove() });
  }, 850);
  setInterval(() => {
    if (!S.hold || document.visibilityState !== "visible" || reduceMotion) return;
    const el = document.createElement("span");
    el.className = "heart";
    el.style.color = HUES[Math.floor(Math.random() * HUES.length)];
    el.innerHTML = HEART;
    hearts.appendChild(el);
    const rise = hearts.clientHeight, sway = 14 + Math.random() * 18;
    gsap.fromTo(el, { xPercent: -50, y: 0, scale: 0.2, opacity: 0, rotate: (Math.random() - 0.5) * 30 }, { y: -rise * 0.15, scale: 0.8 + Math.random() * 0.6, opacity: 1, duration: 0.35, ease: "back.out(3)" });
    gsap.to(el, { y: -rise, duration: 2.6 + Math.random(), ease: "power1.out", delay: 0.3 });
    gsap.to(el, { x: `+=${sway}`, duration: 0.7 + Math.random() * 0.4, ease: "sine.inOut", yoyo: true, repeat: 5 });
    gsap.to(el, { opacity: 0, duration: 0.9, delay: 2, onComplete: () => el.remove() });
  }, 300);

  return { S };
})();

/* =========================================================
   MANIFESTO — words (or, in Chinese, characters) light up as you read.
   *word* marks a highlight. Re-split whenever the language changes.
   ========================================================= */
(() => {
  const el = $("#manifesto");
  let units = [];
  const split = () => {
    const raw = (isZh() ? el.dataset.textZh : el.dataset.textEn).trim();
    const parts = [];
    raw.split(/(\*[^*]+\*)/).forEach((chunk) => {
      if (!chunk) return;
      const hl = chunk.startsWith("*");
      const text = hl ? chunk.slice(1, -1) : chunk;
      // CJK: one unit per character; Latin: one unit per word
      const tokens = /[\u3400-\u9fff]/.test(text) ? [...text] : text.split(/(\s+)/);
      tokens.forEach((tk) => {
        if (/^\s+$/.test(tk)) parts.push(" ");
        else if (tk) parts.push(`<span class="w${hl ? " hl" : ""}">${tk}</span>`);
      });
    });
    el.innerHTML = parts.join("");
    units = $$(".w", el);
  };
  split();
  onLang(split);
  gsap.ticker.add(() => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    // 0 when the paragraph's top is at 80% of the screen, 1 when its bottom reaches 45%
    const start = innerHeight * 0.8, end = innerHeight * 0.45;
    const p = clamp((start - r.top) / (start - end + r.height), 0, 1);
    const n = units.length;
    units.forEach((u, i) => (u.style.opacity = 0.14 + 0.86 * clamp(p * n * 1.15 - i, 0, 1)));
  });
  $$(".stat__num").forEach((n) => {
    const to = parseFloat(n.dataset.count), dec = +n.dataset.dec;
    const o = { v: 0 };
    gsap.to(o, {
      v: to, duration: 2.2, ease: "expo.out",
      scrollTrigger: { trigger: n, start: "top 88%" },
      onUpdate: () => (n.textContent = o.v.toFixed(dec)),
    });
  });
})();

/* =========================================================
   WORK — horizontal feed with velocity skew + inner parallax
   ========================================================= */
(() => {
  const track = $("#workTrack");
  const cards = $$(".card", track);
  const dist = () => track.scrollWidth - innerWidth;
  // the sketches draw their key lines the first time a card comes into view (checked in the ticker below)
  const drawIn = !reduceMotion;
  if (drawIn) track.classList.add("sk-anim");
  const skew = gsap.quickTo(track, "skewX", { duration: 0.6, ease: "power3" });
  const st = gsap.to(track, {
    x: () => -dist(),
    ease: "none",
    scrollTrigger: {
      trigger: ".work",
      start: "top top",
      end: () => "+=" + dist(),
      pin: ".work__sticky",
      scrub: 0.6,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        skew(clamp(self.getVelocity() / -400, -6, 6));
        const idx = clamp(Math.round(self.progress * (cards.length - 1)) + 1, 1, cards.length);
        $("#workIdx").textContent = String(idx).padStart(2, "0");
      },
    },
  });
  // phones turn gently toward the middle of the screen, like a coverflow
  gsap.ticker.add(() => {
    const vw = innerWidth;
    cards.forEach((card) => {
      const r = card.getBoundingClientRect();
      if (r.right < -200 || r.left > vw + 200) return;
      if (drawIn && !card._in && r.left < vw * 0.88 && r.right > 0 && r.top < innerHeight * 0.9 && r.bottom > 0) { card._in = true; card.classList.add("is-in"); }
      const c = clamp((r.left + r.width / 2 - vw / 2) / vw, -1, 1);
      card.style.transform = `perspective(1400px) rotateY(${c * -16}deg) translateZ(${-Math.abs(c) * 60}px)`;
    });
  });
  // header drifts away as the feed takes over
  gsap.to(".work__head", { opacity: 0, x: -60, ease: "none", scrollTrigger: { trigger: ".work", start: "top top", end: () => "+=" + innerWidth * 0.28, scrub: true } });
  // gentle 3D tilt on hover
  cards.forEach((c) => {
    const box = $(".phone", c);
    c.addEventListener("pointermove", (e) => {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(box, { rotateY: x * 8, rotateX: -y * 8, transformPerspective: 900, duration: 0.6, ease: "power3" });
    });
    c.addEventListener("pointerleave", () => gsap.to(box, { rotateY: 0, rotateX: 0, duration: 0.9, ease: "elastic.out(1,0.5)" }));
  });
  void st;
})();

/* =========================================================
   MARQUEE — speeds up and flips with your scroll
   ========================================================= */
(() => {
  const m = $("#marquee");
  m.innerHTML += m.innerHTML;
  let x = 0, dir = -1, boost = 0;
  ScrollTrigger.create({
    onUpdate: (self) => {
      dir = self.direction === 1 ? -1 : 1;
      boost = clamp(Math.abs(self.getVelocity()) / 300, 0, 12);
    },
  });
  gsap.ticker.add((_, dt) => {
    boost = lerp(boost, 0, 0.05);
    x += dir * (0.6 + boost) * (dt / 16);
    const w = m.scrollWidth / 2;
    if (x <= -w) x += w;
    if (x > 0) x -= w;
    m.style.transform = `translate3d(${x}px,0,0)`;
  });
})();

/* =========================================================
   FEATURE tiles — small live demos of the product (illustrative data)
   ========================================================= */
const PEOPLE = [
  { n: "zack", c: "#ff6fa5" }, { n: "beibei", c: "#f5a623" }, { n: "rewin", c: "#e5484d" }, { n: "noor", c: "#2ec4b6" },
  { n: "mila", c: "#7c5cff" }, { n: "juno", c: "#3a86ff" }, { n: "kai", c: "#43aa8b" }, { n: "ashu", c: "#4cc9f0" },
];
const ACT = { buy: ["Buy", "买入"], sell: ["Sell", "卖出"], long: ["Long", "做多"], short: ["Short", "做空"], live: ["Live", "直播"] };
const act = (k) => t(...ACT[k]);
/* gifts named in the product copy; amounts are illustrative */
const GIFTS = [
  { n: ["Rose", "玫瑰"], a: "0.01 SOL" }, { n: ["Golden Bitcoin", "黄金比特币"], a: "25 USDT" },
  { n: ["Rose", "玫瑰"], a: "0.002 ETH" }, { n: ["Rose", "玫瑰"], a: "0.004 BNB" },
];
/* what the room is saying */
const MSGS = [
  { who: "zack", text: ["Who else is buying this dip?", "还有谁在抄这个底？"] },
  { who: "beibei", text: ["What’s your entry?", "你的进场价是多少？"] },
  { who: "noor", text: ["Chart looks ready to break out", "这图看着要突破了"] },
  { who: "kai", text: ["Bought the same, thanks", "跟了一笔，谢谢"] },
  { who: "mila", text: ["Why this size?", "为什么是这个仓位？"] },
  { who: "juno", text: ["Share the chart again?", "再共享一下图表？"] },
  { who: "ashu", text: ["First time here, hi", "第一次来，大家好"] },
  { who: "rewin", text: ["Where do you take profit?", "你打算在哪里止盈？"] },
];
const giftHTML = (g, who) => `<i></i>${who ? who + " · " : ""}${t(...g.n)} <small>${g.a}</small>`;

(() => {
  gsap.from(".tile", { y: 80, opacity: 0, duration: 1.2, ease: "expo.out", stagger: 0.1, scrollTrigger: { trigger: ".bento", start: "top 80%" } });

  /* --- chart: a price line drawn left to right; trader dots pop in where they traded --- */
  const cv = $("#chart");
  const ctx = cv.getContext("2d");
  const N = 160;
  let series = [];
  const make = () => {
    series = [];
    let v = 0.35;
    for (let i = 0; i < N; i++) {
      v += (Math.random() - 0.46) * 0.045 + Math.sin(i / 9) * 0.006;
      v = clamp(v, 0.08, 0.95);
      series.push(v);
    }
  };
  make();
  const marks = [
    { i: 22, p: 0, k: "buy" }, { i: 41, p: 1, k: "long" }, { i: 63, p: 3, k: "buy" }, { i: 84, p: 2, k: "sell" },
    { i: 101, p: 4, k: "buy" }, { i: 122, p: 5, k: "long" }, { i: 140, p: 6, k: "sell" },
  ];
  let W = 0, H = 0;
  const dpr = Math.min(devicePixelRatio, 2);
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  addEventListener("resize", size);
  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(cv);
  const born = new Map();
  let start = performance.now();
  gsap.ticker.add(() => {
    if (!visible) return;
    const now = performance.now();
    const T = (now - start) / 1000;
    const DRAW = 6.5, HOLD = 2.6;
    if (T > DRAW + HOLD) { start = now; make(); born.clear(); }
    const prog = clamp(T / DRAW, 0, 1);
    const top = H * 0.12, bot = H * 0.62, left = 28, right = W - 90;
    const X = (i) => left + (i / (N - 1)) * (right - left);
    const Y = (v) => bot - v * (bot - top);
    ctx.clearRect(0, 0, W, H);
    // dotted grid
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let gy = top; gy <= bot + 1; gy += (bot - top) / 4) for (let gx = left; gx <= right; gx += 10) ctx.fillRect(gx, gy, 1.5, 1.5);
    const last = Math.max(1, Math.floor(prog * (N - 1)));
    // area + line
    const grad = ctx.createLinearGradient(0, top, 0, bot);
    grad.addColorStop(0, "rgba(133,45,253,0.35)");
    grad.addColorStop(1, "rgba(133,45,253,0)");
    ctx.beginPath();
    ctx.moveTo(X(0), Y(series[0]));
    for (let i = 1; i <= last; i++) ctx.lineTo(X(i), Y(series[i]));
    ctx.lineTo(X(last), bot);
    ctx.lineTo(X(0), bot);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(X(0), Y(series[0]));
    for (let i = 1; i <= last; i++) ctx.lineTo(X(i), Y(series[i]));
    ctx.strokeStyle = "#a970ff";
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(133,45,253,0.8)";
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // live head
    const hx = X(last), hy = Y(series[last]);
    const pulse = (Math.sin(now / 250) + 1) / 2;
    ctx.fillStyle = `rgba(169,112,255,${0.25 * (1 - pulse)})`;
    ctx.beginPath(); ctx.arc(hx, hy, 6 + pulse * 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
    // trader dots
    ctx.font = "600 11px Satoshi, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    for (const m of marks) {
      if (m.i > last) continue;
      if (!born.has(m)) { born.set(m, now); audio.play("pop", { rate: 1.3 + Math.random() * 0.4, gain: 0.25 }); }
      const age = (now - born.get(m)) / 1000;
      const s = age < 0.6 ? 1 + Math.sin(age / 0.6 * Math.PI) * 0.45 * (1 - age / 0.6) : 1;
      const k = clamp(age / 0.25, 0, 1);
      const x = X(m.i), y = Y(series[m.i]);
      const person = PEOPLE[m.p];
      const up = m.k === "buy" || m.k === "long";
      const r = 13 * s * k;
      // stem
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 30 * k); ctx.stroke();
      // avatar
      ctx.fillStyle = person.c;
      ctx.beginPath(); ctx.arc(x, y - 30 * k, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#131419"; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      if (k > 0.5) ctx.fillText(person.n[0].toUpperCase(), x, y - 30 * k + 0.5);
      // label
      if (age > 0.25) {
        const a = clamp((age - 0.25) / 0.3, 0, 1);
        const label = `${person.n} · ${act(m.k)}`;
        ctx.textAlign = "left";
        const w = ctx.measureText(label).width + 16;
        ctx.globalAlpha = a;
        ctx.fillStyle = up ? "rgba(46,204,113,0.16)" : "rgba(255,92,92,0.16)";
        ctx.beginPath(); ctx.roundRect(x + 18, y - 41 * k, w, 22, 3); ctx.fill();
        ctx.fillStyle = up ? "#4ee38f" : "#ff7a7a";
        ctx.fillText(label, x + 26, y - 30 * k);
        ctx.globalAlpha = 1;
      }
      // the trade point itself
      ctx.fillStyle = up ? "#2ecc71" : "#ff5c5c";
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  });

  /* --- feed: an endless column of trades --- */
  const feed = $("#feed");
  const TOK = ["BTC", "ETH", "SOL", "BNB", "JUP", "CAKE", "LINK", "AAVE"];
  const AMT = ["$5.3K", "$288", "$331", "$12.2K", "$8K", "$4.2K", "$960", "$1.7K"];
  const KINDS = ["buy", "live", "long", "sell", "buy", "live", "short", "long", "buy", "sell"];
  const WATCH = ["3.2K", "962", "1.8K", "12.4K"];
  let list;
  const renderFeed = () => {
    const rows = Array.from({ length: 10 }, (_, i) => {
      const p = PEOPLE[(i * 3) % PEOPLE.length], k = KINDS[i % KINDS.length];
      const what = k === "live" ? `${TOK[(i * 5) % TOK.length]} · ${WATCH[i % WATCH.length]} ${t("watching", "人在看")}` : `${TOK[(i * 5) % TOK.length]} · ${AMT[i % AMT.length]}`;
      return `<div class="trade"><span class="trade__av" style="background:${p.c}">${p.n[0].toUpperCase()}</span><span class="trade__who">${p.n}</span><span class="trade__act ${k === "live" ? "is-live" : k}">${act(k)}</span><span class="trade__what">${what}</span></div>`;
    }).join("");
    feed.innerHTML = `<div class="feed__list">${rows}${rows}</div>`;
    list = feed.firstChild;
  };
  renderFeed();
  onLang(renderFeed);
  let fy = 0;
  gsap.ticker.add((_, dt) => {
    if (!visible && !feed.getBoundingClientRect().height) return;
    fy -= 0.35 * (dt / 16);
    const h = list.scrollHeight / 2;
    if (-fy >= h) fy += h;
    list.style.transform = `translate3d(0,${fy}px,0)`;
  });

  /* --- tips: gifts land in the host's wallet --- */
  const tips = $("#tips");
  let ti = 0;
  const addTip = () => {
    const g = GIFTS[ti % GIFTS.length], who = PEOPLE[(ti * 3 + 1) % PEOPLE.length];
    ti++;
    const d = document.createElement("div");
    d.className = "gift";
    d.innerHTML = giftHTML(g, who.n);
    tips.appendChild(d);
    gsap.from(d, { y: 16, opacity: 0, scale: 0.9, transformOrigin: "0 100%", duration: 0.5, ease: "back.out(2)" });
    while (tips.children.length > 3) tips.firstChild.remove();
  };
  addTip(); addTip(); addTip();
  setInterval(() => document.visibilityState === "visible" && addTip(), 2200);
  onLang(() => { tips.innerHTML = ""; addTip(); addTip(); addTip(); });

  /* --- slide to confirm --- */
  const knob = $(".slide__knob");
  const track = $(".slide");
  const label = $(".slide__label");
  gsap.timeline({ repeat: -1, repeatDelay: 1.2, scrollTrigger: { trigger: track, start: "top 95%" } })
    .to(knob, { x: () => track.clientWidth - knob.offsetWidth - 8, duration: 1.1, ease: "power2.inOut", delay: 0.8 })
    .add(() => { label.textContent = t("Confirmed ✓", "已确认 ✓"); track.style.background = "rgba(46,204,113,0.28)"; })
    .to(knob, { x: 0, duration: 0.5, ease: "power2.inOut", delay: 1.4 })
    .add(() => { label.textContent = t("Slide to confirm", "滑动确认"); track.style.background = ""; });
  const idle = () => (label.textContent = t("Slide to confirm", "滑动确认"));
  idle();
  onLang(idle);
})();

/* =========================================================
   LIVE — the hero's picture-in-picture room and the stage
   (handles, counts, gifts and chat are illustrative)
   ========================================================= */
(() => {
  const visibleNow = () => document.visibilityState === "visible";
  const watch = (el) => {
    const o = { on: false };
    new IntersectionObserver(([e]) => (o.on = e.isIntersecting)).observe(el);
    return o;
  };

  /* on-air clock in the hero */
  const tc = $("#timecode"), tc2 = $("#stageTc");
  let secs = 42 * 60 + 17;
  setInterval(() => {
    secs++;
    const p = (n) => String(n).padStart(2, "0");
    tc.textContent = tc2.textContent = `${p(Math.floor(secs / 3600))}:${p(Math.floor(secs / 60) % 60)}:${p(secs % 60)}`;
  }, 1000);

  /* a gift chip that floats up and fades */
  const floatGift = (box, html, me) => {
    const d = document.createElement("span");
    d.className = "gift" + (me ? " me" : "");
    d.innerHTML = html;
    box.appendChild(d);
    const rise = box.clientHeight || 120;
    gsap.fromTo(d, { y: 10, opacity: 0, scale: 0.8, x: (Math.random() - 0.5) * 16 }, { y: -rise * 0.25, opacity: 1, scale: 1, duration: 0.5, ease: "back.out(2)" });
    gsap.to(d, { y: -rise, opacity: 0, duration: 2.4, delay: 0.5, ease: "power1.in", onComplete: () => d.remove() });
  };

  /* chat: messages arrive in a room */
  const makeChat = (box, start, keep = 2) => {
    let i = start;
    const add = (m = MSGS[i++ % MSGS.length]) => {
      const d = document.createElement("div");
      d.className = "bubble" + (m.me ? " me" : "");
      d.innerHTML = (m.me ? "" : `<b>${m.who}</b>`) + t(...m.text);
      box.appendChild(d);
      gsap.from(d, { y: 16, opacity: 0, scale: 0.9, transformOrigin: m.me ? "100% 100%" : "0 100%", duration: 0.5, ease: "back.out(2)" });
      while (box.children.length > keep) box.firstChild.remove();
    };
    const reset = () => { box.innerHTML = ""; for (let k = 0; k < keep; k++) add(); };
    reset();
    onLang(reset);
    return add;
  };

  /* the hero's room: viewers drift, comments arrive, tips rise */
  const pip = $("#heroRoom"), pipSeen = watch(pip);
  const pipViewers = $("#pipViewers"), pipTips = $("#pipTips");
  const heroMsg = makeChat($("#heroChat"), 3);
  let pv = 12400, gi = 0;
  setInterval(() => {
    if (!pipSeen.on || !visibleNow()) return;
    pv = clamp(pv + Math.round((Math.random() - 0.42) * 60), 11800, 13900);
    pipViewers.textContent = (pv / 1000).toFixed(1) + "K";
  }, 1300);
  setInterval(() => pipSeen.on && visibleNow() && heroMsg(), 2700);
  setInterval(() => {
    if (!pipSeen.on || !visibleNow() || reduceMotion) return;
    const g = GIFTS[gi % GIFTS.length], who = PEOPLE[(gi * 3 + 2) % PEOPLE.length];
    gi++;
    floatGift(pipTips, giftHTML(g, who.n));
  }, 2300);

  /* the stage */
  const room = $("#room"), seen = watch(room);
  const gifts = $("#gifts"), chat = $("#chat"), viewers = $("#roomViewers");
  let rv = 3208;
  setInterval(() => {
    if (!seen.on || !visibleNow()) return;
    rv = clamp(rv + Math.round((Math.random() - 0.4) * 14), 3100, 3900);
    viewers.textContent = rv.toLocaleString("en-US");
  }, 900);

  const addMsg = makeChat(chat, 0);
  setInterval(() => seen.on && visibleNow() && addMsg(), 2400);
  let ri = 1;
  setInterval(() => {
    if (!seen.on || !visibleNow() || reduceMotion) return;
    const g = GIFTS[ri % GIFTS.length], who = PEOPLE[(ri * 5) % PEOPLE.length];
    ri++;
    floatGift(gifts, giftHTML(g, who.n));
  }, 2100);

  /* tap the room: you send a gift */
  let mine = 0;
  room.addEventListener("click", (e) => {
    const g = GIFTS[mine++ % GIFTS.length];
    audio.play("pop", { rate: 1.1 + Math.random() * 0.4, gain: 0.6 });
    floatGift(gifts, giftHTML(g, t("You", "你")), true);
    const r = room.getBoundingClientRect();
    for (let i = 0; i < 9; i++) {
      const s = document.createElement("span");
      s.className = "spark";
      room.appendChild(s);
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
      gsap.fromTo(s, { x: e.clientX - r.left - 4, y: e.clientY - r.top - 4, scale: 0.4 + Math.random() }, { x: `+=${Math.cos(a) * d}`, y: `+=${Math.sin(a) * d - 30}`, scale: 0, opacity: 0, duration: 0.9 + Math.random() * 0.4, ease: "power3.out", onComplete: () => s.remove() });
    }
    if (mine === 1) addMsg({ me: true, text: ["Sent you a Rose 🌹", "送你一朵玫瑰 🌹"] });
  });

  /* entrance + a little depth between the three rooms */
  gsap.from(".live__head > *", { y: 60, opacity: 0, duration: 1.2, ease: "expo.out", stagger: 0.1, scrollTrigger: { trigger: ".live__head", start: "top 82%" } });
  gsap.from(".room", { y: 120, opacity: 0, duration: 1.4, ease: "expo.out", stagger: 0.12, scrollTrigger: { trigger: ".rooms", start: "top 85%" } });
  gsap.from(".live__rows li", { y: 40, opacity: 0, duration: 1.1, ease: "expo.out", stagger: 0.1, scrollTrigger: { trigger: ".live__rows", start: "top 85%" } });
  if (!reduceMotion) {
    $$(".room--side").forEach((el) =>
      gsap.fromTo(el, { yPercent: 9 * +el.dataset.depth }, { yPercent: -9 * +el.dataset.depth, ease: "none", scrollTrigger: { trigger: ".rooms", start: "top bottom", end: "bottom top", scrub: true } }),
    );
  }
})();

/* =========================================================
   PLAYGROUND — pop the bubbles
   ========================================================= */
(() => {
  const section = $("#play");
  const cv = $("#bubbles");
  const ctx = cv.getContext("2d");
  const TICK = ["BTC", "ETH", "SOL", "BNB", "JUP", "CAKE", "LINK", "AAVE", "UNI", "SKY"];
  let W, H, dpr = Math.min(devicePixelRatio, 2);
  let bubbles = [], parts = [], rings = [];
  let popped = 0;
  const mouse = { x: -999, y: -999 };

  const spawn = (initial) => {
    const r = 22 + Math.random() * Math.random() * 70;
    return {
      x: Math.random() * W,
      y: initial ? Math.random() * H : H + r + Math.random() * 200,
      r,
      vy: -(0.25 + Math.random() * 0.6) * (60 / (r + 30)),
      ph: Math.random() * 10,
      hue: Math.random(),
      s: 1,
      tk: TICK[Math.floor(Math.random() * TICK.length)],
    };
  };
  const size = () => {
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(clamp((W * H) / 26000, 14, 46));
    bubbles = Array.from({ length: n }, () => spawn(true));
  };
  size();
  addEventListener("resize", size);

  const popAt = (b) => {
    popped++;
    $("#popCount").textContent = String(popped).padStart(3, "0");
    audio.play("pop", { rate: clamp(1.6 - b.r / 80, 0.7, 1.6), gain: 0.7 });
    const n = 10 + Math.round(b.r / 5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
      parts.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, r: 1 + Math.random() * 3, life: 1 });
    }
    rings.push({ x: b.x, y: b.y, r: b.r, life: 1 });
    const w = document.createElement("span");
    w.className = "pop-word";
    const who = PEOPLE[Math.floor(Math.random() * PEOPLE.length)];
    const watching = Math.round(40 + b.r * b.r * (0.4 + Math.random())).toLocaleString("en-US");
    w.innerHTML = `<i style="background:${who.c}"></i>${who.n} · ${t(`live on ${b.tk}`, `正在播 ${b.tk}`)} <small>${watching}</small>`;
    w.style.left = b.x + "px";
    w.style.top = b.y + "px";
    section.appendChild(w);
    gsap.fromTo(w, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(2)" });
    gsap.to(w, { y: -90, opacity: 0, duration: 1.8, delay: 0.5, ease: "power2.in", onComplete: () => w.remove() });
    Object.assign(b, spawn(false));
  };

  const hitTest = (x, y) => {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(x - b.x, y - b.y) < b.r * 1.08) return b;
    }
  };
  cv.addEventListener("pointerdown", (e) => {
    const r = cv.getBoundingClientRect();
    const b = hitTest(e.clientX - r.left, e.clientY - r.top);
    if (b) popAt(b);
  });
  cv.addEventListener("pointermove", (e) => {
    const r = cv.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  });
  cv.addEventListener("pointerleave", () => (mouse.x = mouse.y = -999));

  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(section);

  const draw = (b, t) => {
    const wob = Math.sin(t * 2 + b.ph) * 0.03;
    const rx = b.r * (1 + wob) * b.s, ry = b.r * (1 - wob) * b.s;
    ctx.save();
    ctx.translate(b.x, b.y);
    // body: clear center, violet edge
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, "rgba(133,45,253,0.04)");
    g.addColorStop(0.72, "rgba(133,45,253,0.12)");
    g.addColorStop(0.93, "rgba(169,112,255,0.55)");
    g.addColorStop(1, "rgba(220,200,255,0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // iridescent rim
    if (ctx.createConicGradient) {
      const c = ctx.createConicGradient(t * 0.4 + b.hue * 6, 0, 0);
      c.addColorStop(0, "rgba(120,220,255,0.55)");
      c.addColorStop(0.33, "rgba(255,120,220,0.35)");
      c.addColorStop(0.66, "rgba(169,112,255,0.6)");
      c.addColorStop(1, "rgba(120,220,255,0.55)");
      ctx.strokeStyle = c;
    } else ctx.strokeStyle = "rgba(200,170,255,0.5)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // highlight
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.38, -ry * 0.42, rx * 0.16, ry * 0.08, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.arc(rx * 0.42, ry * 0.4, Math.max(1, rx * 0.05), 0, Math.PI * 2);
    ctx.fill();
    // ticker in the bigger bubbles
    if (b.r > 34) {
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = `500 ${Math.round(b.r * 0.3)}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.tk, 0, 1);
    }
    ctx.restore();
  };

  gsap.ticker.add((t) => {
    if (!visible) return;
    ctx.clearRect(0, 0, W, H);
    for (const b of bubbles) {
      b.y += b.vy;
      b.x += Math.sin(t * 0.8 + b.ph) * 0.35;
      const d = Math.hypot(mouse.x - b.x, mouse.y - b.y);
      const near = d < b.r + 30;
      b.s = lerp(b.s, near ? 1.12 : 1, 0.15);
      if (d < b.r + 90 && d > 0.1) {
        const f = (1 - d / (b.r + 90)) * 0.6;
        b.x -= ((mouse.x - b.x) / d) * f;
        b.y -= ((mouse.y - b.y) / d) * f;
      }
      if (b.y < -b.r - 20) Object.assign(b, spawn(false));
      draw(b, t);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= 0.04;
      r.r += 3;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(169,112,255,${r.life * 0.7})`;
      ctx.lineWidth = 2 * r.life;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy += 0.15;
      p.vx *= 0.97;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(200,170,255,${p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  gsap.from(".play__ui > *", { y: 60, opacity: 0, duration: 1.2, ease: "expo.out", stagger: 0.1, scrollTrigger: { trigger: section, start: "top 70%" } });
})();

/* =========================================================
   CTA — the logo assembles from thousands of particles
   ========================================================= */
(() => {
  const canvas = $("#logoParticles");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
  } catch { return; }
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);
  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uMouse: { value: new THREE.Vector2(-9999, -9999) },
    uCenter: { value: new THREE.Vector2() },
    uScale: { value: 1 },
    uDpr: { value: dpr },
  };
  let points;

  const img = new Image();
  img.src = "assets/popper-icon.png";
  img.onload = () => {
    const N = 150;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, N, N);
    const d = x.getImageData(0, 0, N, N).data;
    const target = [], scatter = [], color = [], seed = [];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 4;
        const r = d[k], g = d[k + 1], b = d[k + 2];
        const white = r > 200 && g > 200 && b > 200;
        const violet = b > 180 && r > 90 && r < 180 && g < 90;
        if (!white && !violet) continue;
        for (let rep = 0; rep < (violet ? 2 : 1); rep++) {
          target.push(i / N - 0.5 + (Math.random() - 0.5) / N, j / N - 0.5 + (Math.random() - 0.5) / N, 0);
          const a = Math.random() * Math.PI * 2, rr = 0.6 + Math.random() * 1.6;
          scatter.push(Math.cos(a) * rr, Math.sin(a) * rr * 0.7, 0);
          if (violet) color.push(0.62, 0.3, 1.0);
          else color.push(1, 1, 1);
          seed.push(Math.random());
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(target, 3));
    geo.setAttribute("aScatter", new THREE.Float32BufferAttribute(scatter, 3));
    geo.setAttribute("aColor", new THREE.Float32BufferAttribute(color, 3));
    geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime, uAssemble, uScale, uDpr;
        uniform vec2 uMouse, uCenter;
        attribute vec3 aScatter, aColor;
        attribute float aSeed;
        varying vec3 vColor;
        varying float vA;
        void main(){
          float delay = aSeed * 0.35;
          float k = clamp((uAssemble - delay) / (1. - 0.35), 0., 1.);
          k = k*k*(3. - 2.*k);
          vec2 p = mix(aScatter.xy, position.xy, k);
          // breathing drift
          p += vec2(sin(uTime*0.8 + aSeed*30.), cos(uTime*0.7 + aSeed*20.)) * (0.004 + (1.-k)*0.02);
          vec2 world = uCenter + p * uScale;
          // pointer pushes particles away
          vec2 dm = world - uMouse;
          float dist = length(dm);
          float force = smoothstep(120., 0., dist);
          world += normalize(dm + 0.0001) * force * 60. * (0.5 + aSeed);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0., 1.);
          gl_PointSize = (1.8 + aSeed*1.8) * uDpr * (uScale / 420.) * 1.5;
          vColor = aColor;
          vA = 0.35 + 0.65*k;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vColor * a * vA, a * vA);
        }`,
    });
    points = new THREE.Points(geo, mat);
    scene.add(points);
  };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.right = w;
    camera.bottom = h;
    camera.updateProjectionMatrix();
    uniforms.uCenter.value.set(w / 2, h * 0.3);
    uniforms.uScale.value = Math.min(w, h) * 0.42;
  };
  resize();
  addEventListener("resize", resize);

  canvas.parentElement.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    uniforms.uMouse.value.set(e.clientX - r.left, e.clientY - r.top);
  });
  canvas.parentElement.addEventListener("pointerleave", () => uniforms.uMouse.value.set(-9999, -9999));

  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  gsap.to(uniforms.uAssemble, { value: 1, ease: "none", scrollTrigger: { trigger: ".cta", start: "top 90%", end: "top 30%", scrub: 1 } });
  gsap.from(".cta__content > *", { y: 60, opacity: 0, duration: 1.2, stagger: 0.12, ease: "expo.out", scrollTrigger: { trigger: ".cta", start: "top 25%" } });
  gsap.ticker.add((t) => {
    if (!visible || !points) return;
    uniforms.uTime.value = t;
    renderer.render(scene, camera);
  });
})();

/* footer dot bounces in */
gsap.from(".footer__dot", { scale: 0, duration: 1.6, ease: "elastic.out(1,0.3)", scrollTrigger: { trigger: ".footer__mark", start: "top 90%" } });
gsap.from(".footer__mark", { yPercent: 40, opacity: 0, duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: ".footer__mark", start: "top 95%" } });

/* pause offscreen videos */
$$("video[autoplay]").forEach((v) => {
  new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause())).observe(v);
});

/* language switch changes line lengths: re-measure every scroll trigger */
onLang(() => requestAnimationFrame(() => ScrollTrigger.refresh()));
