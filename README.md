# Tempo

A mobile-friendly hybrid training planner for swimming, cycling, running, strength and mobility. It generates a continuous weekly plan: workouts rotate, strength uses double progression, and every fourth week is a deload.

What you log changes what comes next:

- **Strength:** reps and RIR (reps in reserve) set the next weight. A very hard session holds it, and a run of hard sessions lengthens rests.
- **Swim, bike, run:** when recent sessions feel harder or easier than planned (effort, body feel, average heart rate, cutting a ride or run short), upcoming ones move down or up a step.
- **Time:** the time you enter scales the estimates for future strength, swim and mobility sessions.

It's a static site with no build step and no backend, so it runs on GitHub Pages as-is.

## Your data stays on your device

Everything is saved in the browser's `localStorage` on the device that opened the app. Each person who opens the link gets their own separate plan and history, and nothing is uploaded anywhere. This also means:

- Your phone and your laptop each keep separate data. To move data between them, use **Settings → Copy backup** on one and **Restore from backup** on the other.
- Clearing site data in the browser deletes your plan. Copy a backup now and then.

## Install on a phone

Open the GitHub Pages link, then:

- **iPhone (Safari):** Share → **Add to Home Screen**
- **Android (Chrome):** menu → **Install app** (or **Add to Home screen**)

The app then opens full screen and works offline (useful at the gym or the pool).

## Deploy to GitHub Pages

1. Create a GitHub repo and push this folder to its `main` branch.
2. In the repo, go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch `main`, folder `/ (root)`.
3. The site appears at `https://<your-username>.github.io/<repo-name>/` within a minute or two.

All paths are relative, so the app works from a repo subfolder URL. The `.nojekyll` file stops GitHub from running Jekyll on the files.

## Run locally

Open `index.html` directly, or serve the folder (offline mode needs `http://localhost` or HTTPS):

```sh
python -m http.server 8000
```

## Files

| Path | What it is |
| --- | --- |
| `index.html` | App shell |
| `css/app.css` | Styles |
| `js/version.js` | App version |
| `js/library.js` | Exercise library, strength templates, mobility routines, swim drills |
| `js/engine.js` | Plan generation, deloads, strength targets, schedule checks, volume |
| `js/store.js` | Local storage |
| `js/ui.js` | Views and interactions |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app and offline support |

Installed copies pick up new deploys automatically whenever they're online. If a phone ever seems stuck on an old version, bump the version in `js/version.js` (also shown at the bottom of Settings).
