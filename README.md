# Music Strip

**Live app:** https://peterkuo.github.io/music-strip/

**Public directory:** https://peterkuo.github.io/webApps/

Music Strip is a quiet, minimalist hand-cranked punched paper music box that runs entirely in the browser. It synthesizes crisp brass comb chimes with a subtle wooden resonance box using the Web Audio API—zero audio files, zero external CDNs, and zero server uploads.

## Features

- **8, 12, or 16 beat paper strip** across 12 warm C-major pitches (`C4`–`G5`).
- **5 original quiet templates**: Goodnight, Light rain, Evening walk, First light, and By the window.
- **Compose & share**: tap any grid dot to punch or remove holes, add an optional short note (up to 60 characters), and compress everything into the URL hash (`#s=...`).
- **Listener view**: opening a shared link opens straight into a distraction-free listener mode where the punched paper strip slides past a fixed brass comb as you crank.
- **Tactile hand crank**: drag in a circle around the brass wheel to control winding speed, hold **Hold to turn** for steady pacing, toggle **Auto turn**, or press `Space` / `R` / `←` / `→` on desktop.
- **Offline & private**: includes a standalone `offline.html` download (`Ctrl+S` / `⌘S`), dual-cache Service Worker isolation (browser vs. installed Home Screen app), 18 UI languages, and full undo / two-tap clear protection.

## Privacy & Audio

- Melodies, notes, and drafts are stored strictly on your device (`localStorage`) or inside the shared URL hash (`#s=...`). Nothing is uploaded to a server.
- Opening a shared link does **not** overwrite your existing local draft until you switch to editing and make a change.
- Brass tones are synthesized on demand when you interact. No silent keep-alive audio runs in the background; sound pauses cleanly when you hide the tab or switch apps.
- On the public GitHub Pages site only, anonymous page views (fixed path `/music-strip/`, excluding URL parameters, hashes, and notes) are counted via GoatCounter. Offline copies, `localhost`, and historical snapshots do not send analytics.

## Platforms & Install

- Works on phones, tablets, and desktop browsers.
- **iPhone / iPad**: in Safari, tap **Share → Add to Home Screen → Add**.
- **Android**: in Chrome, open **⋮ → Install** or **Add to Home screen**.
- **Note**: on mobile devices, turn off silent mode if you cannot hear the chimes.

## Local Development

```bash
node tools/icons.mjs           # Regenerate original 180/192/512 PNG icons
node tools/offline.mjs         # Rebuild standalone offline.html
node tools/preview.mjs 4173    # Preview locally at http://127.0.0.1:4173
node --test tools/verify.mjs   # Run static, i18n, SW, codec, and offline checks
```

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

Released under the [MIT License](./LICENSE).
