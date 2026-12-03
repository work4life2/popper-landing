# Popper — marketing site

Popper is a crypto wallet with a feed of real trades: see who bought, learn why, and buy the same token without leaving the app.
Copy, screenshots and the QR code come from the product repo `~/code/popper/landing`.

```
popper-website/
├── site/     ← the website to deploy (static: HTML/CSS/JS, no build, no CDN; includes vercel.json)
├── raw/      ← Runway source files (2K PNG, 1080p MP4, MP3); raw/unused = AI images from the first version that are no longer used
└── tools/    ← Runway calls (rw.mjs / batch.mjs) and the screenshot harness (shoot.mjs); not needed at runtime
```

## Preview / deploy

```bash
cd site && python3 -m http.server 5174     # http://127.0.0.1:5174
cd site && vercel deploy                    # or put it on any static host
```

The portal film is loaded into memory as a Blob, so scroll-scrubbing works even on servers without HTTP Range support.

## Page structure

| Section | Content |
|---|---|
| Hero | **Don't trade alone●**: the period is a raymarched liquid-glass blob. It follows the cursor, and a click pops it |
| Portal | The blob turns into the sphere in the Runway film; the film is scrubbed by scroll: one trade → who made it? → step into the feed |
| Manifesto | Wallet + social network in one; stats are only facts: 4 networks, 4 languages, 1 app |
| The app | Horizontal coverflow of the 6 real app screens (home / feed / chart / social / search / profile) |
| Features | Live demos: trader dots popping onto the chart, a scrolling trade feed, chat + Go live, network/fees + slide to confirm |
| Play | Each bubble is a trade: pop it to see who made it (illustrative data) |
| CTA | The particle logo assembles; open the web app / App Store and Google Play badges marked "coming soon" / QR code |
| Footer | Risk disclaimer, note that screens are illustrative data |

English only. There is no entry screen: you land straight on the hero, sound is off by default, and the top-right toggle turns it on. The film loads in the background.

Fonts are self-hosted: Clash Display (headings), Satoshi (body), Instrument Serif (italic accents), JetBrains Mono (labels). Clash, Instrument and JetBrains have no → / ✓ glyphs, so those characters are drawn in Satoshi (`.arw`).

## Copy rules (same as the product repo)

- No invented user numbers or returns; trades in the feed, chart and bubbles are marked as illustrative.
- The App Store / Google Play badges are not links (the listings don't exist yet).
- The page must keep the risk disclaimer.
