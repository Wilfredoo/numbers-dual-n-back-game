# Orca Memory

Listening memory games for numbers. A static, offline-capable web app (PWA): no accounts,
no server, no build step. Progress is stored on the device.

## Games
- **Digit Memory** — hear a number, type it back. Level L = L + 2 digits; 3 correct in a row unlocks the next level.
- **N-Back (audio)** — 20 digits, one every 2.5 s. While each digit plays, type the digit from N steps earlier. 80% unlocks N + 1.

Voices: English, German, Spanish, using the device's built-in speech (works offline).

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
js/games/*.js      one module per game: export mount(root, ctx) -> cleanup
icons/             app icons (orca)
```
