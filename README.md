# Lyhour Music — Vanilla HTML, CSS & JavaScript

A personal music library for desktop and mobile. This project uses **plain HTML, CSS and JavaScript modules**—no React, no Vite, no npm dependencies and no build step.

## Features in this version

- Import multiple local audio files (MP3, M4A, WAV, OGG, FLAC, AAC and other browser-supported audio types).
- Save audio files in IndexedDB on the current device.
- Play, pause, previous, next, seek, volume, shuffle and repeat.
- Search and sort by recently added, oldest, title or artist.
- Edit title, artist and album; add optional cover artwork.
- Favorites and create, rename, delete and populate playlists.
- Responsive white-and-pink interface for laptop and phone.
- PWA manifest and service worker for cached app-shell/offline reopening.
- Media Session metadata and lock-screen/headset controls where the browser and OS support them.
- Optional Firebase Authentication, Firestore and Storage sync. Configure your own Firebase project first.
- GitHub Actions workflow to publish this static site to GitHub Pages.

## Run locally on Windows

1. Extract the ZIP.
2. Open the **lyhour-music** folder in VS Code (the folder containing `index.html`).
3. Open Terminal in that folder.
4. Run:

   ```powershell
   node server.mjs
   ```

5. Open `http://localhost:4173` in Chrome or Edge.
6. Keep the terminal open while using the local preview.

No `npm install` is needed. Node.js is only used to run the small local preview server. You can also use the VS Code Live Server extension.

## Publish to a new GitHub repository

Create a new **empty** repository on GitHub, for example `lyhour-music-clean`. Do not add a README, license or `.gitignore` during repository creation.

In the VS Code terminal, make sure the current folder is the project folder that contains `index.html`, then run (replace the username and repository name):

```powershell
git init
git add .
git commit -m "Create Lyhour Music static app"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/lyhour-music-clean.git
git push -u origin main
```

On GitHub, open the repository and go to **Settings → Pages**. Under **Build and deployment → Source**, select **GitHub Actions**. The included workflow publishes the website after each push to `main`.

The website address will be:

`https://YOUR-USERNAME.github.io/lyhour-music-clean/`

All application assets use relative paths, so the repository name does not need to be entered in a Vite `base` setting. There is no Vite configuration and no Vite build command.

## Use on iPhone

1. Open the deployed HTTPS address in Safari while online.
2. Let the page finish loading; wait a moment for the service worker to install.
3. Use **Share → Add to Home Screen**.
4. Open Lyhour Music from the Home Screen once while online.
5. Import music using **Add music** and select audio files from the Files app.
6. Reopen the app offline to test the cached app and locally imported music.

The laptop and iPhone each have their own local library. To copy music between them automatically, configure Firebase on both devices and use the same account.

## Offline notes

- The first visit needs internet so the browser can download the app shell and register its service worker.
- Imported audio is stored separately in IndexedDB on the device where it was imported.
- The app shell can reopen offline after the service worker has installed successfully.
- Browser storage can be cleared by the user, browser settings, or operating-system storage management. Keep original music files backed up elsewhere.
- Offline support does not make an online stream available offline. This app plays files that you import or download to the device.

## Lock-screen and background playback

The app uses the browser Media Session API for title/artist metadata and previous/play/pause/next/seek actions where supported. Actual lock-screen controls and background playback depend on the browser, operating system, install mode and power-management behavior. Test on the target iPhone; a web app cannot guarantee identical background behavior to a native iOS music app.

## Configure optional Firebase sync

See [`SETUP.md`](./SETUP.md) and the example security rules in [`firebase/`](./firebase/). Firebase sync is optional; local playback does not require an API key or account.

**Privacy:** the app stores imported music locally in your browser unless you explicitly configure Firebase and sign in. When cloud sync is enabled, imported audio, song details, favorites and playlists are sent to your Firebase project.
