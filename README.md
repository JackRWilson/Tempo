# Tempo

A mobile-friendly hybrid training planner for swimming, cycling, running, strength and mobility. Pick what you're training for (triathlon, running, swimming, cycling, lifting, running and lifting, or general fitness), or build your own week. It generates a continuous weekly plan: workouts rotate, strength uses double progression, and every fourth week is a deload.

What you log changes what comes next:

- **Strength:** reps and RIR (reps in reserve) set the next weight. A very hard session holds it, and a run of hard sessions lengthens rests.
- **Swim, bike, run:** when recent sessions feel harder or easier than planned (effort, body feel, average heart rate, cutting a ride or run short), upcoming ones move down or up a step.
- **Time:** the time you enter scales the estimates for future strength, swim and mobility sessions.

It's a static site with no build step, so it runs on GitHub Pages as-is.

## Your data

Everything is saved in the browser's `localStorage` on the device that opened the app. Each person who opens the link gets their own separate plan and history, and nothing is uploaded unless you sign in.

**Signing in is optional** (Settings → Sign in with Google). It keeps one plan in step across your devices, and in the [Life Dashboard](https://github.com/JackRWilson/Life-Dashboard). Tempo still works offline and syncs when it's back. Workouts logged on two devices at once are both kept; if both changed the same workout, the newer change wins. Only you can read your data.

Without signing in, your phone and laptop keep separate plans, and clearing site data deletes them. **Settings → Copy backup** and **Restore from backup** move a plan by hand.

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

## Accounts (one-time setup)

Sync uses the same Supabase project as Tally and the Life Dashboard. It needs the `app_data` table from `supabase/migrations` in the Life-Dashboard repo, and Tempo's address under **Authentication → URL Configuration → Redirect URLs** in Supabase. The key in `js/sync.js` is the publishable one, which is meant to be public; row-level security protects the data.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | App shell |
| `css/app.css` | Styles |
| `js/version.js` | App version |
| `js/library.js` | Exercise library, strength templates, mobility routines, swim drills |
| `js/engine.js` | Plan generation, deloads, strength targets, schedule checks, volume |
| `js/store.js` | Local storage and merging two copies of a plan |
| `js/sync.js` | Optional sign-in and sync |
| `js/ui.js` | Views and interactions |
| `vendor/supabase.js` | Sign-in and database library, downloaded only by people who sign in |
| `test/` | Tests for merging, week starts and plans: `node --test` |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app and offline support |

Installed copies pick up new deploys automatically whenever they're online. If a phone ever seems stuck on an old version, bump the version in `js/version.js` (also shown at the bottom of Settings).

## License

[MIT](LICENSE)
