# Popper — website v6

Version 1 (`popper-website/site`) with version 2's live-stream theme worked into it.
Same palette, fonts and set pieces as v1: the liquid-glass blob, the horizontal app tour, the bubbles
and the particle logo. The scroll-scrubbed film is replaced by a WebGL "going live" stage. EN/中文 toggle as in v2.

Static site, no build step.

```bash
python3 -m http.server 5186   # http://127.0.0.1:5186  (?lang=zh for Chinese)
```

## What changed from v1

| Section | v1 | v6 |
|---|---|---|
| Hero | Don't trade alone● | **Crypto, now live●**: the blob is the on-air dot. Running on-air clock. A live room fills the right side (chat, tips, token strip with Buy) and links to the Live section |
| Stage | Runway film scrubbed by scroll | WebGL, driven by scroll (`stage` in `main.js`): 1. the dot goes on air, with a voice waveform and signal ripples; 2. viewers pour in as a particle disk while the counter climbs; 3. the orb opens as a glass portal into the room, then the camera pushes through. With sound on, the waveform follows the music |
| Manifesto | Wallet + social network | Wallet with a live layer; stats: 4 nets, 4 ways to tip, 1 app |
| Live (new) | — | **Every token gets a stage**: three live rooms. The middle one has chat, rising gifts, the host's position and Buy. Click it to send a gift |
| App tour | 6 screenshots | Six concept diagrams instead of screenshots (clean inline SVG line drawings, no copy): wallet, feed, chart, social, search, profile. Copy mentions who's live and Go live |
| Marquee | Network names | Go live / watch the trade / Tip onchain / buy the same token |
| Features | Chart, feed, chat, fees | Feed rows include people who are live; the chat tile became a tips tile |
| Play | Every dot is a trade | **Every dot is a room**: pop one to see who's live in it |
| CTA | Your wallet, ready when you sign in | **Don't trade alone.** Store badges become links once a URL is set |

## Download entries

Edit `window.POPPER_LINKS` at the top of `index.html`. An empty `ios` / `android` reads "Coming soon".

## Language

English is in the DOM, Chinese in `data-zh` / `data-zh-html` (`i18n.js`, from v2). The manifesto keeps both
texts in `data-text-en` / `data-text-zh` because `main.js` splits it into words. Strings built in
`main.js` go through `t(en, zh)`.

## Copy rules

- No invented user numbers or returns. Streams, handles, viewer counts, gifts and trades are illustrative, and the page says so.
- The page keeps the risk disclaimer.

Photos in `assets/img` come from `popper-website2`; everything else in `assets`, `fonts` and `vendor` comes from v1.

## Corners

Kept tight on purpose. Tokens at the top of `style.css`: `--r` 6px (buttons, tiles, rooms, strips),
`--r-s` 3px (chips, badges, bubbles), `--r-phone` 20px (the phone mockups in the app tour).
Only dots stay round.

## App tour diagrams

The phones in the tour hold inline SVGs (`.sketch` in `index.html`), not app screenshots. They share one
gradient for the fade under price lines (`.sketch-defs`); stroke classes are `sk-*` in `style.css`. Paths with
class `draw` draw themselves when their card scrolls in. `assets/app/*.webp` is no longer referenced.
