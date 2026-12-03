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

/* Where the sphere sits in the first frame of the portal film (fractions of the 16:9 frame). */
const FILM_SPHERE = { cx: 0.499, cy: 0.5, r: 0.103 };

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
    $("#soundLabel").textContent = on ? "Sound on" : "Sound off";
  },
};
$("#soundToggle").addEventListener("click", () => audio.set(!audio.on));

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
          d = smin(d, length(q - c) - s, 0.32*uMainR);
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
    transition: 0, // 0 = in headline, 1 = matched to film sphere
    visible: true,
    hover: 0,
    wobble: 0,
    tilt: new THREE.Vector2(),
  };

  function filmSphere() {
    // object-fit: cover math for a 16:9 film
    const W = innerWidth, H = innerHeight;
    const fv = $("#portalVideo");
    const FW = fv.videoWidth || 1600, FH = fv.videoHeight || 894;
    const s = Math.max(W / FW, H / FH);
    const vw = FW * s, vh = FH * s;
    return { x: (W - vw) / 2 + FILM_SPHERE.cx * vw, y: (H - vh) / 2 + FILM_SPHERE.cy * vh, r: FILM_SPHERE.r * vw };
  }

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
    const b = filmSphere();
    const k = smooth(state.transition);
    const cx = lerp(a.x, b.x, k), cy = lerp(a.y, b.y, k), rad = lerp(a.r, b.r, k);
    uniforms.uCenter.value.set(cx * dpr, (innerHeight - cy) * dpr);
    uniforms.uRadius.value = rad * dpr;
    // satellites tuck in as we approach the film's perfect sphere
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
  return { state, uniforms, pop, appear, canvas, filmSphere };
})();
if (!blob) $("#dotSlot").classList.add("no-gl");

/* =========================================================
   FILM — pulled into memory as a Blob: seeking then works on any
   static host (no Range support needed) and scrubbing is instant.
   ========================================================= */
async function loadFilm() {
  const v = $("#portalVideo");
  const url = v.dataset.src;
  try {
    const res = await fetch(url);
    const reader = res.body.getReader();
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    v.src = URL.createObjectURL(new Blob(chunks, { type: "video/mp4" }));
  } catch {
    v.src = url;
  }
  await new Promise((r) => {
    if (v.readyState >= 2) return r();
    v.addEventListener("loadeddata", r, { once: true });
    v.addEventListener("error", r, { once: true });
    setTimeout(r, 4000);
  });
}

// No entry screen: the hero plays as soon as the fonts are ready; the film loads quietly in the background.
loadFilm();
(document.fonts?.ready ?? Promise.resolve()).then(() =>
  requestAnimationFrame(() => {
    ScrollTrigger.refresh();
    heroIntro();
  }),
);

/* =========================================================
   HERO intro + handoff into the film
   ========================================================= */
gsap.set(".hero__title .word", { yPercent: 110 });
gsap.set(".hero__meta, .hero__foot", { autoAlpha: 0, y: 20 });
function heroIntro() {
  const tl = gsap.timeline();
  tl.to(".hero__title .word", { yPercent: 0, duration: 1.3, ease: "expo.out", stagger: 0.07 })
    .add(() => blob?.appear(), 0.45)
    .to(".hero__meta, .hero__foot", { autoAlpha: 1, y: 0, duration: 1, ease: "expo.out", stagger: 0.1 }, 0.6);
}

const portalVideo = $("#portalVideo");
const portal = { target: 0, current: 0, duration: 10 };
portalVideo.addEventListener("loadedmetadata", () => (portal.duration = portalVideo.duration || 10));

// 1) hero scroll: the dot leaves the sentence and becomes the film's sphere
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
gsap.to(".hero__foot, .hero__meta", { opacity: 0, ease: "none", scrollTrigger: { trigger: ".hero", start: "10% top", end: "40% top", scrub: true } });

// 2) portal: crossfade blob → film, then scrub the film
const caps = $$(".cap");
const capRanges = [[0.05, 0.3], [0.36, 0.6], [0.68, 0.94]];
ScrollTrigger.create({
  trigger: ".portal",
  start: "top top",
  end: "bottom bottom",
  scrub: true,
  onUpdate: (self) => {
    const p = self.progress;
    const fade = clamp(p / 0.045, 0, 1);
    portalVideo.style.opacity = fade;
    if (blob) {
      blob.uniforms.uAlpha.value = 1 - fade;
      blob.state.visible = fade < 1;
      blob.canvas.style.visibility = fade < 1 ? "visible" : "hidden";
    }
    portal.target = clamp((p - 0.03) / 0.92, 0, 1) * portal.duration;
    caps.forEach((c, i) => {
      const [a, b] = capRanges[i];
      const local = clamp((p - a) / (b - a), 0, 1);
      const o = local < 0.2 ? local / 0.2 : local > 0.8 ? (1 - local) / 0.2 : 1;
      c.style.opacity = o;
      const base = i === 2 && innerWidth > 900 ? "translateX(-50%) " : "";
      c.style.transform = `${base}translateY(${(0.5 - local) * 60}px)`;
      c.style.filter = `blur(${(1 - o) * 10}px)`;
    });
  },
  onLeaveBack: () => {
    if (blob) {
      blob.state.visible = true;
      blob.canvas.style.visibility = "visible";
      blob.uniforms.uAlpha.value = 1;
    }
    portalVideo.style.opacity = 0;
  },
});
// smooth seeking
gsap.ticker.add(() => {
  portal.current = lerp(portal.current, portal.target, 0.12);
  if (Math.abs(portalVideo.currentTime - portal.current) > 0.02 && portalVideo.readyState >= 1) {
    portalVideo.currentTime = portal.current;
  }
});

/* =========================================================
   MANIFESTO — words (or, in Chinese, characters) light up as you read.
   *word* marks a highlight. Re-split whenever the language changes.
   ========================================================= */
(() => {
  const el = $("#manifesto");
  let units = [];
  const split = () => {
    const raw = el.textContent.trim();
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
const ACT = { buy: "Buy", sell: "Sell", long: "Long", short: "Short" };
const act = (k) => ACT[k];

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
        ctx.beginPath(); ctx.roundRect(x + 18, y - 41 * k, w, 22, 11); ctx.fill();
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
  const KINDS = ["buy", "long", "sell", "buy", "short", "long", "buy", "sell"];
  let list;
  const renderFeed = () => {
    const rows = Array.from({ length: 10 }, (_, i) => {
      const p = PEOPLE[(i * 3) % PEOPLE.length], k = KINDS[i % KINDS.length];
      return `<div class="trade"><span class="trade__av" style="background:${p.c}">${p.n[0].toUpperCase()}</span><span class="trade__who">${p.n}</span><span class="trade__act ${k}">${act(k)}</span><span class="trade__what">${TOK[(i * 5) % TOK.length]} · ${AMT[i % AMT.length]}</span></div>`;
    }).join("");
    feed.innerHTML = `<div class="feed__list">${rows}${rows}</div>`;
    list = feed.firstChild;
  };
  renderFeed();
  let fy = 0;
  gsap.ticker.add((_, dt) => {
    if (!visible && !feed.getBoundingClientRect().height) return;
    fy -= 0.35 * (dt / 16);
    const h = list.scrollHeight / 2;
    if (-fy >= h) fy += h;
    list.style.transform = `translate3d(0,${fy}px,0)`;
  });

  /* --- chat: messages arrive next to the trade they're about --- */
  const chat = $("#chat");
  const MSGS = [
    { who: "zack", text: "Who else is buying this dip?" },
    { who: "beibei", text: "Just closed my SOL long 🎉" },
    { me: true, text: "Going live in 5, come watch" },
    { who: "noor", text: "Chart looks ready to break out" },
    { who: "kai", text: "What's your entry?" },
  ];
  let mi = 0;
  const addMsg = () => {
    const m = MSGS[mi++ % MSGS.length];
    const d = document.createElement("div");
    d.className = "bubble" + (m.me ? " me" : "");
    d.innerHTML = (m.me ? "" : `<b>${m.who}</b>`) + m.text;
    chat.appendChild(d);
    gsap.from(d, { y: 16, opacity: 0, scale: 0.9, transformOrigin: m.me ? "100% 100%" : "0 100%", duration: 0.5, ease: "back.out(2)" });
    while (chat.children.length > 2) chat.firstChild.remove();
  };
  addMsg(); addMsg();
  setInterval(() => document.visibilityState === "visible" && addMsg(), 2600);

  /* --- slide to confirm --- */
  const knob = $(".slide__knob");
  const track = $(".slide");
  const label = $(".slide__label");
  gsap.timeline({ repeat: -1, repeatDelay: 1.2, scrollTrigger: { trigger: track, start: "top 95%" } })
    .to(knob, { x: () => track.clientWidth - knob.offsetWidth - 8, duration: 1.1, ease: "power2.inOut", delay: 0.8 })
    .add(() => { label.textContent = "Confirmed ✓"; track.style.background = "rgba(46,204,113,0.28)"; })
    .to(knob, { x: 0, duration: 0.5, ease: "power2.inOut", delay: 1.4 })
    .add(() => { label.textContent = "Slide to confirm"; track.style.background = ""; });
})();

/* =========================================================
   PLAYGROUND — pop the bubbles
   ========================================================= */
(() => {
  const section = $("#play");
  const cv = $("#bubbles");
  const ctx = cv.getContext("2d");
  const TICK = ["BTC", "ETH", "SOL", "BNB", "JUP", "CAKE", "LINK", "AAVE", "UNI", "SKY"];
  const KIND = ["buy", "buy", "long", "sell", "short", "long"];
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
    const kind = KIND[Math.floor(Math.random() * KIND.length)];
    w.innerHTML = `<i style="background:${who.c}"></i>${who.n} · ${act(kind)} ${b.tk}`;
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
