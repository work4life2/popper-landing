# Popper — official website

Static site (no build step): `index.html` + `styles.css` + `main.js` + `fonts.css` + `i18n.js` (EN/中文).

Copy follows the real product in `~/code/popper` (wallet + live streams + trade feed + groups). App screenshots in
`assets/screens/` and `assets/logo.svg` / `i18n.js` are copied from `popper/landing/`.

## Download entries (Web / iOS / Android)

Edit `window.POPPER_LINKS` at the top of `index.html`:

```js
window.POPPER_LINKS = {
  web: "https://web.popper.trade",
  ios: "",      // App Store / TestFlight public link
  android: "",  // Google Play listing or a direct .apk URL
};
```

A filled URL turns the hero button, the download card and the footer link live; on desktop the card also shows a QR
code (generated locally by `assets/vendor/qrcode.js`, MIT). An empty URL shows "Coming soon / 即将上线". The card that
matches the visitor's OS gets highlighted.

```bash
python3 -m http.server 5180   # then open http://127.0.0.1:5180
```

- `assets/logo.svg` — favicon; `assets/logo-icon.png` — apple-touch-icon. The header/footer mark (`#logo-mark`) inlines the official logo path from `popper/landing/assets/logo.svg`.
- `assets/fonts/` — self-hosted variable fonts (Unbounded, Manrope, Instrument Serif, JetBrains Mono; OFL). Google Fonts is unreachable from mainland China.
- `assets/img/*.jpg` — compressed site images; `assets/img/raw/` holds the originals (not referenced by the page).

## Regenerating images

`scripts/gen-images.mjs` calls OpenRouter (`google/gemini-3-pro-image-preview`). Google/OpenAI image models are geo-blocked from CN, so route through a proxy for that one command:

```bash
NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:9900 \
OPENROUTER_API_KEY=sk-or-... node scripts/gen-images.mjs hero orb   # or no args = all
```

Then compress into `assets/img/` (e.g. `magick raw/x.jpg -strip -interlace Plane -quality 82 x.jpg`).
