import '@fontsource-variable/unbounded';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { createScene } from './scene.js';
import { LINKS } from './links.js';

const MOON_KM = 384400;
const PHASES = ['On the pad', 'Ascent', 'Low orbit', 'Translunar coast', 'Touchdown'];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (s) => document.querySelector(s);
const stages = [...document.querySelectorAll('.stage')];
const stops = [...document.querySelectorAll('.hud-stops li')];
const nav = $('#nav');

/* ---------- scroll position -> flight stage (0..4) ---------- */
let anchors = [];
function measure() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  anchors = stages.map((s) => Math.min(max, Math.max(0, s.offsetTop + s.offsetHeight / 2 - window.innerHeight / 2)));
  anchors[0] = 0;
  anchors[anchors.length - 1] = max;
}
function stageAt(y) {
  for (let i = 0; i < anchors.length - 1; i++) {
    if (y <= anchors[i + 1]) return i + (y - anchors[i]) / Math.max(1, anchors[i + 1] - anchors[i]);
  }
  return anchors.length - 1;
}

/* ---------- manifesto: words light up as you fly past ---------- */
const manifesto = $('#manifesto');
const words = manifesto.textContent.trim().split(/\s+/);
manifesto.setAttribute('aria-label', words.join(' '));
manifesto.innerHTML = words.map((w) => `<span aria-hidden="true">${w}</span>`).join(' ');
const wordEls = [...manifesto.children];
function lightWords() {
  const r = manifesto.getBoundingClientRect();
  const p = (window.innerHeight * 0.82 - r.top) / (r.height + window.innerHeight * 0.38);
  const lit = Math.round(Math.min(1, Math.max(0, p)) * wordEls.length);
  wordEls.forEach((el, i) => el.classList.toggle('lit', reducedMotion || i < lit));
}

/* ---------- mono labels decode themselves on entry ---------- */
const GLYPHS = '01<>/\\[]{}#$%&*+=';
function scramble(el) {
  const final = el.dataset.text;
  if (reducedMotion) return void (el.textContent = final);
  const start = performance.now();
  (function tick(now) {
    const done = Math.floor(((now - start) / 900) * final.length);
    el.textContent = [...final]
      .map((c, i) => (i < done || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0]))
      .join('');
    if (done < final.length) requestAnimationFrame(tick);
    else el.textContent = final;
  })(start);
}
document.querySelectorAll('[data-scramble]').forEach((el) => (el.dataset.text = el.textContent));

const io = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      if (e.target.dataset.text) scramble(e.target);
      io.unobserve(e.target);
    });
  },
  { threshold: 0.25 }
);

/* ---------- web / iOS / Android entry points ---------- */
document.querySelectorAll('[data-link]').forEach((el) => {
  const url = LINKS[el.dataset.link];
  const tag = el.querySelector('.dl-tag');
  if (url) {
    el.href = url;
    if (tag && el.dataset.live) tag.textContent = el.dataset.live;
  } else {
    el.removeAttribute('href');
    el.removeAttribute('target');
    el.setAttribute('aria-disabled', 'true');
    el.classList.add('soon');
    if (tag) tag.textContent = 'Coming soon';
  }
});

/* ---------- telemetry ---------- */
const hudAlt = $('#hud-alt');
const hudClock = $('#hud-clock');
const hudPhase = $('#hud-phase');
const railFill = $('#rail-fill');
const railShip = $('#rail-ship');
const fmt = new Intl.NumberFormat('en-US', { minimumIntegerDigits: 6 });
const t0 = performance.now();
let lastPhase = -1;

function telemetry(stage) {
  const p = Math.min(1, Math.max(0, stage / (stages.length - 1)));
  // Slow off the pad, then the long coast, landing exactly on the real Earth-Moon distance.
  const km = Math.round(MOON_KM * Math.pow(p, 2.4));
  hudAlt.textContent = fmt.format(km);
  railFill.style.transform = `scaleY(${p})`;
  railShip.style.top = `${p * 100}%`;

  const s = Math.floor((performance.now() - t0) / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  hudClock.textContent = `T+${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;

  document.body.classList.toggle('landed', stage > 3.6);
  const phase = Math.round(stage);
  if (phase !== lastPhase) {
    lastPhase = phase;
    hudPhase.textContent = PHASES[phase];
    stops.forEach((li, i) => li.classList.toggle('on', i === phase));
  }
}

/* ---------- boot ---------- */
const scene = await createScene($('#space'), { reducedMotion });

function onScroll() {
  scene.setStage(stageAt(window.scrollY));
  nav.classList.toggle('scrolled', window.scrollY > 40);
  lightWords();
}
measure();
window.addEventListener('resize', () => (measure(), onScroll()));
window.addEventListener('scroll', onScroll, { passive: true });
new ResizeObserver(() => (measure(), onScroll())).observe(document.body);
onScroll();

(function loop() {
  telemetry(scene.getStage());
  requestAnimationFrame(loop);
})();

document.fonts.ready.then(() => {
  document.body.classList.add('ready');
  scene.start();
  document.querySelectorAll('[data-scramble], .reveal').forEach((el) => io.observe(el));
});
