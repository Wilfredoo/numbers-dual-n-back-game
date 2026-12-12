# Orca Smart

Listening memory games for numbers. A static, offline-capable web app (PWA): no accounts,
no server, no build step. Progress is stored on the device.

## Games
- **Learn the Numbers**: 0–100 in small steps (0–5, 6–10, 0–10, 11–15, …, 0–100). 20 numbers per round, type each as you hear it. Number tiles on screen to listen first and to replay the ones you missed; from level 2 the tiles are mixed up. Passing 0–10 opens the other games in a language you're learning.
- **Digit Memory** — hear a number, type it back. Level L = L + 2 digits; 3 correct in a row unlocks the next level.
- **N-Back (audio)** — 20 sounds, one every 2.5 s. While each plays, type the one from N steps earlier. Levels 1, 2, 3, 4, 4b (+dog), 4c (+cat), 4d (+whale), 5–9. 80% unlocks the next.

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

## Releasing a new version
Every release gets a new version number (1.12, 1.13, …). Before pushing:
```sh
tools/bump-version.sh 1.13
```
It updates `js/version.js`, `version.json`, `sw.js` (cache name), the manifest and the home-screen
name. Installed apps notice the new `version.json`, show an "Update now" banner and download the new
files. The name under an existing home-screen icon only changes if the app is added again.

## Layout
```
index.html, styles.css, manifest.webmanifest, sw.js
js/app.js          home screen + routing (#/digits, #/nback)
js/speech.js       text-to-speech helpers
js/storage.js      local progress
js/ui.js           DOM helper + on-screen keypad
js/listen.js       Hear-the-numbers tiles
js/games/*.js      game modules (digits, nback, learn): export mount(root, ctx) -> cleanup
icons/             app icons (orca)
```
