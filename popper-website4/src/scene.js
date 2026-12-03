import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VIOLET = new THREE.Color('#852dfd');
const SUN = new THREE.Vector3(-0.82, 0.42, 0.52).normalize();

/* Camera keyframes, one per page section: [position, lookAt].
   Wide = landscape screens, tall = phones. The moon sits at the origin, radius 1. */
const KEYS_WIDE = [
  [[-1.55, 0.2, 5.3], [-1.55, 0.05, 0]],
  [[1.75, 0.75, 3.5], [1.45, 0.15, 0]],
  [[0.6, 2.9, 6.8], [0.1, -1.75, 0]],
  [[-2.75, 0.1, 3.2], [-1.5, 0.0, 0]],
  [[0.0, 0.55, 1.75], [0.0, 1.22, 0]],
];
const KEYS_TALL = [
  [[0.0, -1.3, 7.6], [0.0, -1.3, 0]],
  [[0.5, 1.5, 5.6], [0.3, 1.5, 0]],
  [[0.0, 2.6, 9.4], [0.0, -2.4, 0]],
  [[-0.6, -2.3, 6.0], [-0.2, -2.3, 0]],
  [[0.0, 0.55, 1.85], [0.0, 1.3, 0]],
];

const NOISE = /* glsl */ `
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

function makeMoon(textures) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: textures.color },
      uHeight: { value: textures.height },
      uHasMap: { value: textures.color ? 1 : 0 },
      uHasHeight: { value: textures.height ? 1 : 0 },
      uSun: { value: SUN },
      uViolet: { value: VIOLET },
      uRim: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vObjN; varying vec3 vWorld;
      void main(){
        vUv = uv; vObjN = normal;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap, uHeight; uniform float uHasMap, uHasHeight;
      uniform vec3 uSun, uViolet; uniform float uRim;
      varying vec2 vUv; varying vec3 vN; varying vec3 vObjN; varying vec3 vWorld;
      ${NOISE}
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 albedo = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.16 + 0.22 * fbm(vObjN * 3.0));

        // Relief: tilt the normal by the slope of the elevation map, plus fine regolith grain.
        vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
        vec3 B = cross(N, T);
        vec3 n = N;
        if (uHasHeight > 0.5) {
          vec2 e = vec2(1.0 / 1500.0, 1.0 / 750.0);
          float hx = texture2D(uHeight, vUv + vec2(e.x, 0.0)).r - texture2D(uHeight, vUv - vec2(e.x, 0.0)).r;
          float hy = texture2D(uHeight, vUv + vec2(0.0, e.y)).r - texture2D(uHeight, vUv - vec2(0.0, e.y)).r;
          n = normalize(N - 9.0 * (hx * T + hy * B));
        }
        float g = 0.02;
        vec3 q = vObjN * 60.0;
        float f0 = fbm(q);
        n = normalize(n - 0.55 * ((fbm(q + vec3(g, 0, 0)) - f0) * T + (fbm(q + vec3(0, g, 0)) - f0) * B) / g * 0.02);

        float ndl = dot(n, uSun);
        float lit = pow(smoothstep(-0.04, 0.9, ndl), 0.85);
        vec3 col = albedo * vec3(1.06, 1.02, 1.12) * lit * 2.0;

        // Dream grade: violet night side, rose terminator, violet limb.
        float flat_ndl = dot(N, uSun);
        col += albedo * uViolet * 0.20 * smoothstep(0.35, -0.6, flat_ndl);
        col += albedo * vec3(1.0, 0.32, 0.72) * 0.9 * exp(-pow((flat_ndl - 0.03) * 7.0, 2.0)) * max(lit, 0.12);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        col += mix(uViolet, vec3(0.86, 0.72, 1.0), smoothstep(-0.2, 0.7, flat_ndl)) * fres * uRim * (0.35 + 1.1 * smoothstep(-0.5, 0.5, flat_ndl));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), material);
}

function makeHalo() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(1.22, 96, 48),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN }, uViolet: { value: VIOLET } },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vWorld;
        void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uViolet; varying vec3 vN; varying vec3 vWorld;
        void main(){
          vec3 V = normalize(cameraPosition - vWorld);
          float f = dot(-normalize(vN), V);
          float glow = pow(smoothstep(0.0, 0.57, f), 2.6);
          float day = smoothstep(-0.75, 0.55, dot(normalize(vN), uSun));
          vec3 c = mix(uViolet, vec3(0.80, 0.55, 1.0), day) * glow * (0.07 + 0.30 * day);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
}

function makeNebula() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(120, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vDir;
        ${NOISE}
        void main(){
          vec3 d = normalize(vDir);
          vec3 p = d * 1.7 + vec3(0.0, uTime * 0.006, 0.0);
          float w = fbm(p + 2.2 * vec3(fbm(p * 1.3), fbm(p * 1.3 + 4.1), fbm(p * 1.3 + 9.2)));
          float band = smoothstep(0.38, 0.86, w);
          vec3 c = vec3(0.012, 0.010, 0.022);
          c += vec3(0.30, 0.08, 0.62) * band * 0.36;
          c += vec3(0.62, 0.12, 0.44) * pow(band, 3.0) * 0.30;
          c += vec3(0.05, 0.16, 0.42) * smoothstep(0.5, 0.2, w) * 0.10;
          c *= 0.55 + 0.45 * smoothstep(-0.9, 0.6, d.y + d.x * 0.3);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
}

function makeStars(count) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = 70 + Math.random() * 30;
    pos.set([r * s * Math.cos(a), r * u, r * s * Math.sin(a)], i * 3);
    seed.set([Math.random(), Math.pow(Math.random(), 5.0), Math.random()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  return new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float uTime, uScale; varying float vA; varying vec3 vC;
        void main(){
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          float tw = 0.65 + 0.35 * sin(uTime * (0.6 + aSeed.x * 2.4) + aSeed.z * 40.0);
          gl_PointSize = (1.1 + aSeed.y * 5.5) * uScale;
          vA = (0.35 + aSeed.y * 1.6) * tw;
          vC = mix(vec3(1.0), mix(vec3(0.72, 0.60, 1.0), vec3(0.62, 0.86, 1.0), step(0.5, aSeed.z)), step(0.62, aSeed.x) * 0.8);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * vA * smoothstep(0.5, 0.0, d), 1.0); }`,
    })
  );
}

/* Dust that streams past the camera: dots at rest, streaks at speed. */
function makeDust(count) {
  const DEPTH = 34;
  const base = new Float32Array(count * 2 * 3);
  const end = new Float32Array(count * 2);
  const rnd = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() * 2 - 1) * 11;
    const y = (Math.random() * 2 - 1) * 6.5;
    const z = -Math.random() * DEPTH;
    const r = Math.random();
    for (let k = 0; k < 2; k++) {
      base.set([x, y, z], (i * 2 + k) * 3);
      end[i * 2 + k] = k;
      rnd[i * 2 + k] = r;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  const uniforms = { uTravel: { value: 0 }, uStretch: { value: 0 }, uScale: { value: 1 }, uViolet: { value: VIOLET } };
  const vertexShader = /* glsl */ `
    attribute float aEnd, aRnd; uniform float uTravel, uStretch, uScale; varying float vA; varying float vR;
    void main(){
      vec3 p = position;
      p.z = mod(p.z + uTravel * (0.5 + aRnd), ${DEPTH.toFixed(1)}) - ${DEPTH.toFixed(1)};
      float depthFade = smoothstep(-${DEPTH.toFixed(1)}, -${(DEPTH * 0.6).toFixed(1)}, p.z) * smoothstep(-0.6, -3.5, p.z);
      p.z -= aEnd * uStretch * (0.4 + aRnd);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = (1.0 + aRnd * 2.2) * uScale * (6.0 / max(2.0, -p.z));
      vA = depthFade * (1.0 - aEnd * 0.85); vR = aRnd;
    }`;
  const color = /* glsl */ `mix(vec3(0.85, 0.82, 1.0), uViolet * 1.6, step(0.7, vR))`;
  const common = { uniforms, vertexShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const lines = new THREE.LineSegments(
    geo,
    new THREE.ShaderMaterial({
      ...common,
      fragmentShader: /* glsl */ `uniform vec3 uViolet; uniform float uStretch; varying float vA; varying float vR;
        void main(){ gl_FragColor = vec4(${color} * vA * min(1.0, uStretch * 1.2) * 0.45, 1.0); }`,
    })
  );
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      ...common,
      fragmentShader: /* glsl */ `uniform vec3 uViolet; varying float vA; varying float vR;
        void main(){ if (vA < 0.5) discard; float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(${color} * 0.55 * vA * smoothstep(0.5, 0.0, d), 1.0); }`,
    })
  );
  lines.frustumCulled = points.frustumCulled = false;
  const group = new THREE.Group();
  group.add(lines, points);
  return { group, uniforms };
}

/* An orbit whose line is the fading wake of the body flying along it. */
function makeOrbit({ radius, tilt, color, bodySize, speed, phase, tube }) {
  const group = new THREE.Group();
  group.rotation.set(tilt[0], tilt[1], tilt[2]);
  const uniforms = { uHead: { value: phase }, uColor: { value: new THREE.Color(color) }, uFade: { value: 1 } };
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 6, 360),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying float vT; void main(){ vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uHead, uFade; uniform vec3 uColor; varying float vT;
        void main(){ float d = fract(uHead - vT); gl_FragColor = vec4(uColor * uFade * (0.10 + 2.6 * pow(1.0 - d, 7.0)), 1.0); }`,
    })
  );
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(bodySize, 24, 16),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
        void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(uColor * (0.9 + 1.5 * f * f) + vec3(0.5) * pow(f, 6.0), 1.0); }`,
    })
  );
  group.add(ring, body);
  return {
    group,
    update(t, fade) {
      uniforms.uFade.value = fade;
      group.visible = fade > 0.002;
      const head = (phase + t * speed) % 1;
      uniforms.uHead.value = head;
      const a = head * Math.PI * 2;
      body.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    },
  };
}

function loadTexture(url, colorSpace) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = colorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
        resolve(t);
      },
      undefined,
      () => resolve(null)
    );
  });
}

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export async function createScene(canvas, { reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 400);
  scene.add(camera);

  const [color, height] = await Promise.all([
    loadTexture(import.meta.env.BASE_URL + 'textures/moon-color.jpg', THREE.SRGBColorSpace),
    loadTexture(import.meta.env.BASE_URL + 'textures/moon-height.jpg', THREE.NoColorSpace),
  ]);

  const moon = makeMoon({ color, height });
  moon.rotation.set(0.1, -Math.PI / 2 - 0.25, 0.06);
  const nebula = makeNebula();
  const stars = makeStars(5200);
  const dust = makeDust(1000);
  camera.add(dust.group);
  scene.add(nebula, stars, moon, makeHalo());

  const orbits = [
    makeOrbit({ radius: 1.62, tilt: [1.38, 0.0, 0.5], color: '#852dfd', bodySize: 0.05, speed: 0.045, phase: 0.02, tube: 0.0045 }),
    makeOrbit({ radius: 2.05, tilt: [1.45, 0.5, -0.3], color: '#cdbdff', bodySize: 0.016, speed: -0.022, phase: 0.6, tube: 0.002 }),
    makeOrbit({ radius: 2.55, tilt: [1.05, -0.45, 1.1], color: '#8fa6ff', bodySize: 0.014, speed: 0.014, phase: 0.3, tube: 0.002 }),
  ];
  orbits.forEach((o) => scene.add(o.group));

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.8, 0.84);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let tall = 0;
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    tall = 1 - smooth(Math.min(1, Math.max(0, (camera.aspect - 0.7) / 0.75)));
    stars.material.uniforms.uScale.value = dpr;
    dust.uniforms.uScale.value = dpr;
  }
  window.addEventListener('resize', resize);
  resize();

  const pointer = new THREE.Vector2();
  const pointerSmooth = new THREE.Vector2();
  window.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });

  const state = { target: 0, stage: 0, intro: reducedMotion ? 1 : 0, started: false, startAt: 0 };
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  function keyAt(i, which) {
    const a = KEYS_WIDE[i][which];
    const b = KEYS_TALL[i][which];
    return tmp.set(lerp(a[0], b[0], tall), lerp(a[1], b[1], tall), lerp(a[2], b[2], tall));
  }
  function sample(stage, which, out) {
    const s = Math.min(KEYS_WIDE.length - 1, Math.max(0, stage));
    const i = Math.min(KEYS_WIDE.length - 2, Math.floor(s));
    const t = smooth(s - i);
    out.copy(keyAt(i, which));
    return out.lerp(keyAt(i + 1, which), t);
  }

  const clock = new THREE.Clock();
  let travel = 0;
  let speed = 0;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (state.started && state.intro < 1) state.intro = Math.min(1, (t - state.startAt) / 2.8);
    const intro = 1 - Math.pow(1 - state.intro, 4);

    const prev = state.stage;
    state.stage = reducedMotion ? state.target : lerp(state.stage, state.target, 1 - Math.exp(-dt * 3.2));
    const v = (state.stage - prev) / Math.max(dt, 1e-3);
    speed = lerp(speed, v, 1 - Math.exp(-dt * 6));

    sample(state.stage, 0, pos);
    sample(state.stage, 1, look);
    pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 2.5));
    const drift = reducedMotion ? 0 : 1;
    camera.position.copy(pos);
    camera.position.x += pointerSmooth.x * 0.1 * drift + Math.sin(t * 0.21) * 0.025 * drift;
    camera.position.y += -pointerSmooth.y * 0.07 * drift + Math.cos(t * 0.17) * 0.02 * drift;
    // Arrival burn: start far behind and brake into the hero framing.
    tmp.copy(pos).sub(look).normalize();
    camera.position.addScaledVector(tmp, (1 - intro) * 16);
    camera.lookAt(look);

    const warp = (1 - intro) * 7 + Math.min(3.2, Math.abs(speed) * 4.5);
    travel += dt * (0.25 + (1 - intro) * 34 + speed * 16);
    dust.uniforms.uTravel.value = travel;
    dust.uniforms.uStretch.value = reducedMotion ? 0 : warp;

    if (!reducedMotion) moon.rotation.y += dt * 0.006;
    nebula.material.uniforms.uTime.value = t;
    stars.material.uniforms.uTime.value = t;
    stars.rotation.y = t * 0.0025;
    const landing = smooth(Math.min(1, Math.max(0, (state.stage - 3.15) / 0.6)));
    orbits.forEach((o) => o.update(reducedMotion ? 0 : t, 1 - landing));
    moon.material.uniforms.uRim.value = 1 - 0.78 * landing;

    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setStage(s) {
      state.target = s;
    },
    getStage: () => state.stage,
    start() {
      state.started = true;
      state.startAt = clock.elapsedTime;
    },
  };
}
