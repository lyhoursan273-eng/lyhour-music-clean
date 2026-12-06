# Setup and configuration

## 1. Local use

This is a static vanilla web app. There is no React, Vite, bundler or npm install.

From the folder containing `index.html`, run:

```powershell
node server.mjs
```

Then visit `http://localhost:4173`.

## 2. GitHub Pages

1. Create a new empty GitHub repository.
2. Push the contents of this project folder to its `main` branch.
3. In the repository, open **Settings → Pages**.
4. Set **Source** to **GitHub Actions**.
5. Open **Actions** and check that **Deploy Lyhour Music to GitHub Pages** completes successfully.
6. Open the published URL shown in the deployment summary.

No repository-specific URL/base path is needed because all site asset references are relative (`./`).

## 3. Firebase setup for cross-device synchronization

Firebase is optional. Local music playback, favorites and playlists work without it.

1. Open https://console.firebase.google.com/ and create a Firebase project.
2. In Project settings, add a **Web app** and copy its configuration object.
3. In **Authentication → Sign-in method**, enable **Email/Password**.
4. Create a **Firestore Database**.
5. Create a **Storage** bucket.
6. Publish the security rules from `firebase/firestore.rules` and `firebase/storage.rules` in the matching Firebase Rules tabs.
7. Open Lyhour Music on each device, select **Sync devices**, paste the Firebase web configuration JSON and select **Save config**.
8. Use **Create account** on one device, then sign in with the same account on the other device.
9. Press **Sync devices** on both devices.

Example shape of Firebase web app configuration (replace every value with your own):

```json
{
  "apiKey": "YOUR_FIREBASE_WEB_API_KEY",
  "authDomain": "YOUR_PROJECT_ID.firebaseapp.com",
  "projectId": "YOUR_PROJECT_ID",
  "storageBucket": "YOUR_STORAGE_BUCKET",
  "messagingSenderId": "YOUR_MESSAGING_SENDER_ID",
  "appId": "YOUR_FIREBASE_APP_ID"
}
```

Firebase web configuration is designed to be used by client applications; it is not an admin credential. Do not put service-account private keys or admin credentials in this website. Security depends on Authentication and the rules. The included rules restrict each signed-in user to their own `/users/{uid}` data.

Cloud sync uploads imported audio files to Firebase Storage and saves song metadata and library preferences in Firestore. Large audio files use storage and network bandwidth; check the current plan limits and billing settings in your Firebase console before uploading a large library. Never enable broad public read/write rules for convenience.

## 4. Sync behavior and limitations

- Each device keeps its own IndexedDB copy so it can play offline.
- Cloud sync uploads tracks missing from the account and downloads tracks from the account that are not on the device.
- Song metadata is compared using `updatedAt`; the newer version is used during sync.
- Favorites and playlist preferences use a last-updated-wins merge. If you make conflicting offline edits on two devices before syncing, the most recently updated preferences replace the older snapshot.
- Track removals are recorded as account-level tombstones and deleted from Firebase and other devices during sync. Tombstones are kept so a removed song is not downloaded again.

## 5. iPhone install and offline testing

Use Safari on the deployed HTTPS site. Visit it once online so the service worker can cache the app shell, then choose **Share → Add to Home Screen**. Import a song from the iPhone Files picker. After the song has finished importing, switch to Airplane Mode and reopen the Home Screen app to test offline playback.

iOS may evict website storage, and browser support for background playback/Media Session controls varies. Keep original audio files elsewhere and test lock-screen behavior on the actual iPhone.
