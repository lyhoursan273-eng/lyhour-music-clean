# Troubleshooting

## White or blank page on GitHub Pages

This project is plain static HTML/CSS/JavaScript. It has no React runtime, Vite build, `npm install`, or repository-specific asset base path.

1. Check that `index.html`, `styles.css`, `app.js`, `sw.js`, `manifest.webmanifest` and `assets/` are at the top level of the repository.
2. In GitHub, open **Settings → Pages** and set the source to **GitHub Actions**.
3. Open **Actions** and wait for `Deploy Lyhour Music to GitHub Pages` to finish with a green checkmark.
4. Open the deployment URL listed in the workflow summary. For a project repository named `lyhour-music-clean`, it normally ends in `/lyhour-music-clean/`.
5. If you previously opened a broken version, do a hard refresh (`Ctrl + Shift + R`) or clear that site's cached data, then reload.
6. If it is still blank, press F12, open Console, reload, and inspect the first red error. Also check that the deployed URL has the repository name in the path.

## `node server.mjs` is not recognized

Make sure Node.js is installed and reopen VS Code after installation. Run `node -v`. Then make sure the terminal is inside the folder that contains `server.mjs` and run `node server.mjs`.

## Songs do not appear on the other device

Each device has its own local IndexedDB library. Configure the same Firebase project on both devices, sign in with the same account, and sync while online.

## Cloud sync fails

- Confirm Email/Password Authentication is enabled in Firebase.
- Confirm Firestore and Storage are enabled.
- Publish the two Firebase security rule files included in `firebase/`.
- Add the GitHub Pages domain and `localhost` to Firebase Authentication's authorized domains.
- Read the detailed message shown by Lyhour Music and check Firebase Console logs.
