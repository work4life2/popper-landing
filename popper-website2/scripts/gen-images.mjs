// Generate site imagery via OpenRouter image models.
// Usage: OPENROUTER_API_KEY=... node scripts/gen-images.mjs [name ...]
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "assets/img/raw");
const KEY = process.env.OPENROUTER_API_KEY;
const MODEL = process.env.IMAGE_MODEL || "google/gemini-3-pro-image-preview";
if (!KEY) throw new Error("OPENROUTER_API_KEY missing");

const STYLE =
  "Dreamlike, ethereal, cinematic, soft volumetric light, iridescent holographic sheen, " +
  "palette of deep near-black (#0C0D10), electric violet (#8B31FF), lavender, soft magenta and pale cyan accents, " +
  "subtle film grain, shallow depth of field, ultra high detail. Absolutely no text, no letters, no logos, no watermarks, no UI.";

const JOBS = {
  hero: {
    ratio: "16:9",
    prompt:
      "A vast surreal dreamscape at night: an endless ocean of soft violet clouds under a dark sky, " +
      "hundreds of floating translucent iridescent soap-bubble spheres of varying sizes drifting upward, " +
      "some bubbles contain tiny glowing scenes like miniature stages and spotlights, " +
      "one large luminous glossy violet orb glowing on the upper right horizon like a second moon. " +
      "Lots of negative dark space in the left half for headline text.",
  },
  live: {
    ratio: "9:16",
    prompt:
      "Vertical portrait of a young charismatic live-streamer with headphones laughing toward the camera in a dreamy room " +
      "filled with floating holographic bubbles and soft violet neon haze, a ring light reflection in her eyes, " +
      "pastel lavender rim light, glittering particles in the air, intimate and joyful.",
  },
  dance: {
    ratio: "9:16",
    prompt:
      "Vertical frame of a dancer mid-leap above a sea of pastel violet clouds at twilight, flowing iridescent fabric trailing behind, " +
      "floating glass orbs catching light around them, motion blur on the fabric, dreamy and euphoric.",
  },
  dj: {
    ratio: "9:16",
    prompt:
      "Vertical frame of a DJ performing on a small floating island in the sky, crowd of glowing silhouettes below on clouds, " +
      "beams of violet and cyan light cutting through mist, holographic bubbles rising, festival energy, dreamy.",
  },
  artist: {
    ratio: "9:16",
    prompt:
      "Vertical frame of a digital artist painting in mid-air with a beam of light, the strokes become floating iridescent liquid ribbons and bubbles, " +
      "dark studio dissolving into a violet nebula, wonder and creativity.",
  },
  gamer: {
    ratio: "9:16",
    prompt:
      "Vertical frame of a gamer streamer in a cozy dark room, face lit by a screen, the screen light spills out into the room as " +
      "floating violet holographic shapes, crystals and bubbles, soft pink and cyan glow, playful and dreamy.",
  },
  orb: {
    ratio: "1:1",
    prompt:
      "A single perfect glossy glass sphere with iridescent violet holographic surface and inner glowing nebula, " +
      "centered, isolated on a pure black background, soft caustic glow beneath, studio product shot.",
  },
  portal: {
    ratio: "16:9",
    prompt:
      "A colossal circular portal ring made of soft violet light floating above a calm mirror-like lake of clouds, " +
      "inside the ring a shimmering galaxy, thousands of tiny glowing bubbles streaming into it like a river of light, " +
      "symmetrical composition, epic yet serene, plenty of dark space top and bottom.",
  },
  web3: {
    ratio: "4:3",
    prompt:
      "Abstract dreamy visualization of a decentralized network: translucent glass bubbles connected by thin glowing violet threads " +
      "floating in dark space, each bubble holds a tiny glowing video frame of light, soft bokeh, elegant and minimal.",
  },
};

async function gen(name) {
  const job = JOBS[name];
  const t0 = Date.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://popper.local",
      "X-Title": "Popper Website",
    },
    body: JSON.stringify({
      model: MODEL,
      modalities: ["image", "text"],
      image_config: { aspect_ratio: job.ratio },
      messages: [{ role: "user", content: `${job.prompt}\n\n${STYLE}` }],
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  const url = json.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!url) throw new Error(`${name}: no image in response ${JSON.stringify(json).slice(0, 300)}`);
  const [, ext, b64] = url.match(/^data:image\/(\w+);base64,(.*)$/s);
  const file = join(outDir, `${name}.${ext === "jpeg" ? "jpg" : ext}`);
  await writeFile(file, Buffer.from(b64, "base64"));
  console.log(`✓ ${name} -> ${file} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

await mkdir(outDir, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JOBS);
const results = await Promise.allSettled(names.map(gen));
for (const r of results) if (r.status === "rejected") console.error("✗", r.reason.message);
