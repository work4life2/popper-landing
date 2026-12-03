# Popper — website v5

Version 2's content (live streams first: live room, tips, trade feed, wallet, download entries, EN/中文)
in version 1's look (ink `#0c0d10`, paper `#f4f2ee`, one violet `#852dfd`; Clash Display, Satoshi,
Instrument Serif, JetBrains Mono).

Static site, no build step: `index.html` + `styles.css` + `main.js` + `fonts.css` + `i18n.js`.

```bash
python3 -m http.server 5180   # then open http://127.0.0.1:5180  (?lang=zh for Chinese)
```

## Corners

Kept tight on purpose. Three tokens at the top of `styles.css`:

| Token | Value | Used on |
|---|---|---|
| `--r` | 4px | buttons, live frames, feed cards, screenshot crops |
| `--r-s` | 2px | chips, the Buy button, tip and gift tags |
| `--r-screen` | 14px | the two phone screens in the Wallet section |

Only dots stay round (the on-air dot, live indicators, token icons).

## Download entries (Web / iOS / Android)

Edit `window.POPPER_LINKS` at the top of `index.html`. A filled URL turns the hero button, the download
row and the footer link live (the row also gets a QR code on desktop, generated locally by
`assets/vendor/qrcode.js`); an empty URL reads "Coming soon / 即将上线".

## Page structure

| Section | Content |
|---|---|
| Hero | **Crypto, now live●** beside a live room: viewer count, rising tips, running timecode, token strip with Buy |
| Marquee | Go live / watch the trade / Tip onchain / buy the same token |
| Live | A stream with chat and gifts over it, the host's position and Buy; three features as ruled rows |
| Feed | Draggable reel of trade posts |
| Social | Statement that lights up as you scroll; Groups / Top Trades / Profile with real app screens |
| Wallet | Four steps from sign-in to buying the same token; supported networks |
| Download | **Don't trade alone●** over v1's ocean film; Web / iOS / Android rows |
| Footer | Risk disclaimer and the note that screens, streams and trades are illustrative |

## Assets

- Fonts, `ocean.mp4`, `world.webp`, logo and icons come from `popper-website/site`.
- Photos (`assets/img`), app screens (`assets/screens`), `i18n.js` and `qrcode.js` come from `popper-website2`.
- `assets/vendor`: GSAP + ScrollTrigger + Lenis (smooth scroll, hero entrance, one parallax).

## Copy rules (same as the other versions)

- No invented user numbers or returns; streams, trades and screens are marked as illustrative.
- App store entries are not links until a URL is set.
- The page keeps the risk disclaimer.
