# Orca Smart

Listening memory games for numbers. A static, offline-capable web app (PWA): no accounts,
no server, no build step. Progress is stored on the device.

## Games
- **Learn the Numbers**: 20 digits, type each one as you hear it. Number tiles on screen to listen first and to replay the ones you missed. Passing it (80%) opens the other games in a language you're learning.
- **Digit Memory** — hear a number, type it back. Level L = L + 2 digits; 3 correct in a row unlocks the next level.
- **N-Back (audio)** — 20 digits, one every 2.5 s. While each digit plays, type the digit from N steps earlier. 80% unlocks N + 1.

14 languages, each with its own progress. Mark the ones you already know ("I know") or are learning ("I'm learning"). Uses the device's built-in speech (works offline); where a device has no voice for a language, a related voice reads its number words.

## Install on iPad / iPhone
Open the site in Safari → Share → **Add to Home Screen**. After the first open it works offline.
On Android: Chrome menu → **Install app** / **Add to Home screen**.

## Run locally
```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Deploy
Netlify, publish directory `.` (see `netlify.toml`). No build command.

**When you change any file, bump `VERSION` in `sw.js`** so installed apps download the update
(it applies the next time the app is opened).

## Layout
```
index.html, styles.css, manifest.webmanifest, sw.js
js/app.js          home screen + routing (#/digits, #/nback)
js/speech.js       text-to-speech helpers
js/storage.js      local progress
js/ui.js           DOM helper + on-screen keypad
js/listen.js       Hear-the-numbers tiles
js/games/*.js      game modules (nback.js also runs Learn the Numbers): export mount(root, ctx) -> cleanup
icons/             app icons (orca)
```
