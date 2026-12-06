# Feature status — Lyhour Music

| Feature | Status in this source package |
|---|---|
| Plain HTML, CSS and vanilla JavaScript | Implemented; no React, Vite or npm dependencies |
| Responsive desktop and mobile layout | Implemented |
| Import local audio files | Implemented |
| IndexedDB audio storage | Implemented |
| Search and sort | Implemented |
| Play, pause, next, previous, seek and volume | Implemented |
| Shuffle and repeat | Implemented |
| Edit title, artist and album | Implemented |
| Upload custom cover artwork | Implemented |
| Favorites | Implemented |
| Create, rename and delete playlists | Implemented |
| Add tracks to playlists | Implemented |
| PWA manifest and service-worker app-shell cache | Implemented; must first visit online to cache |
| Offline playback of imported songs | Supported after successful import and cache setup; test on device |
| Media Session / lock-screen metadata and actions | Implemented where browser/OS supports it; iPhone behavior requires real-device testing |
| Firebase authentication | Implemented after configuring your own Firebase project |
| Cloud upload/download sync for tracks and covers | Implemented after Firebase setup and security rules |
| Favorites and playlist cloud sync | Implemented using last-updated-wins preferences |
| Sync track removals across devices | Implemented via cloud deletion tombstones |
| Firebase billing, quotas and Storage CORS | Must be checked/configured in the owner's Firebase project |

## Important boundaries

- Local music is stored per device. The same account and a configured Firebase project are needed to copy the library between laptop and iPhone.
- Cloud sync requires internet. Once a song is downloaded to IndexedDB, it can be played offline on that device.
- Browser/OS storage may be cleared or evicted. Keep the original audio files backed up.
- A PWA cannot guarantee native-app-level background audio behavior on every iPhone/iOS version.
