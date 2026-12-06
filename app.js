const DB_NAME = 'lyhour-music-local-v1';
const DB_VERSION = 1;
const TRACK_STORE = 'tracks';
const FIREBASE_VERSION = '10.14.1';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const byId = id => document.getElementById(id);
const safeJson = (value, fallback) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const formatTime = seconds => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

let dbPromise;
function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(TRACK_STORE)) database.createObjectStore(TRACK_STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local music storage.'));
  });
  return dbPromise;
}
async function getAllTracks() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(TRACK_STORE, 'readonly').objectStore(TRACK_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}
async function saveTrack(track) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(TRACK_STORE, 'readwrite').objectStore(TRACK_STORE).put(track);
    request.onsuccess = () => resolve(track);
    request.onerror = () => reject(request.error);
  });
}
async function deleteTrack(id) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(TRACK_STORE, 'readwrite').objectStore(TRACK_STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

const state = {
  tracks: [], page: 'home', activePlaylistId: null, search: '', sort: 'recent',
  favorites: safeJson(localStorage.getItem('lyhour:favorites'), []),
  deletedTrackIds: safeJson(localStorage.getItem('lyhour:deleted-tracks'), []),
  playlists: safeJson(localStorage.getItem('lyhour:playlists'), []),
  currentId: null, playing: false, duration: 0, progress: 0, volume: 0.8,
  shuffle: false, repeat: 'off', editPlaylistId: null, editingTrackId: null,
  addToPlaylistTrackId: null, managingPlaylistId: null, cloud: null, cloudUser: null, cloudBusy: false
};

const audio = byId('audioElement');
let currentObjectUrl = null;
let toastTimer;
let autoSyncTimer;
const coverUrls = new Map();
function scheduleAutoSync() {
  if (!state.cloudUser || !navigator.onLine) return;
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(() => syncCloud(), 1800);
}

function toast(message) {
  const element = byId('toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 2600);
}
function persistPreferences() {
  localStorage.setItem('lyhour:favorites', JSON.stringify(state.favorites));
  localStorage.setItem('lyhour:playlists', JSON.stringify(state.playlists));
  localStorage.setItem('lyhour:prefs-updated', String(Date.now()));
  scheduleAutoSync();
}
function currentTrack() { return state.tracks.find(track => track.id === state.currentId) || null; }
function getCoverUrl(track) {
  if (!track?.coverBlob) return '';
  if (!coverUrls.has(track.id)) coverUrls.set(track.id, URL.createObjectURL(track.coverBlob));
  return coverUrls.get(track.id);
}
function pageTracks() {
  let list = [...state.tracks];
  if (state.page === 'favorites') list = list.filter(track => state.favorites.includes(track.id));
  if (state.page === 'playlist') {
    const playlist = state.playlists.find(item => item.id === state.activePlaylistId);
    list = playlist ? list.filter(track => playlist.trackIds.includes(track.id)) : [];
  }
  if (state.search.trim()) {
    const query = state.search.trim().toLocaleLowerCase();
    list = list.filter(track => `${track.title} ${track.artist || ''} ${track.album || ''}`.toLocaleLowerCase().includes(query));
  }
  const sorters = {
    recent: (a,b) => (b.addedAt || 0) - (a.addedAt || 0),
    oldest: (a,b) => (a.addedAt || 0) - (b.addedAt || 0),
    title: (a,b) => (a.title || '').localeCompare(b.title || ''),
    artist: (a,b) => (a.artist || '').localeCompare(b.artist || '')
  };
  list.sort(sorters[state.sort] || sorters.recent);
  if (state.page === 'home' && !state.search) return list.slice(0, 6);
  return list;
}
function pageTitle() {
  if (state.search) return 'Search results';
  if (state.page === 'home') return 'A little music, a lot of mood.';
  if (state.page === 'library') return 'Your music, all together.';
  if (state.page === 'favorites') return 'Songs close to your heart.';
  if (state.page === 'playlists') return 'Your playlists.';
  if (state.page === 'playlist') return state.playlists.find(p => p.id === state.activePlaylistId)?.name || 'Playlist';
  return 'Lyhour Music';
}
function pageSubtitle() {
  if (state.search) return `Matches for “${state.search}”`;
  if (state.page === 'home') return 'Your songs, your playlists, your space.';
  if (state.page === 'library') return `${state.tracks.length} songs saved on this device.`;
  if (state.page === 'favorites') return 'All the songs you have saved.';
  if (state.page === 'playlists') return 'Little collections for every kind of day.';
  if (state.page === 'playlist') return 'Your own collection, ready to play.';
  return '';
}
function render() {
  const playlistPage = state.page === 'playlists' && !state.search;
  const isHome = state.page === 'home' && !state.search;
  const isLibrary = !playlistPage;
  const visible = pageTracks();
  byId('pageTitle').textContent = pageTitle();
  byId('pageSubtitle').textContent = pageSubtitle();
  byId('breadcrumb').textContent = state.search ? 'Search' : (state.page === 'playlist' ? (state.playlists.find(p => p.id === state.activePlaylistId)?.name || 'Playlist') : ({home:'Home',library:'Your Library',favorites:'Favorites',playlists:'Playlists'}[state.page] || 'Home'));
  byId('homeHero').hidden = !isHome;
  byId('recentSection').hidden = !isLibrary;
  byId('playlistSection').hidden = !playlistPage && !isHome;
  byId('playlistGrid').hidden = !playlistPage && !isHome;
  byId('playlistEmpty').classList.toggle('visible', state.playlists.length === 0 && (playlistPage || isHome));
  byId('createPlaylistEmpty').hidden = !playlistPage;
  byId('collectionTitle').textContent = state.search ? 'Search results' : state.page === 'favorites' ? 'Your favorites' : state.page === 'playlist' ? 'Songs in this playlist' : state.page === 'library' ? 'All songs' : 'Recently added';
  byId('collectionHint').textContent = state.page === 'favorites' ? `${visible.length} favorite songs` : state.page === 'playlist' ? `${visible.length} songs in this playlist` : `${visible.length} songs shown`;
  byId('seeLibraryButton').hidden = !isHome;
  byId('emptyState').classList.toggle('visible', isLibrary && visible.length === 0);
  byId('trackRows').innerHTML = visible.length ? visible.map((track, index) => renderTrackRow(track, index)).join('') : '';
  byId('trackRows').hidden = visible.length === 0;
  $('.track-table-wrap').hidden = visible.length === 0;
  byId('libraryCount').textContent = state.tracks.length;
  byId('sidebarPlaylists').innerHTML = state.playlists.map(playlist => `
    <button class="sidebar-playlist ${state.page === 'playlist' && state.activePlaylistId === playlist.id ? 'active' : ''}" data-action="open-playlist" data-id="${escapeHtml(playlist.id)}">
      <span class="playlist-dot">♫</span><span>${escapeHtml(playlist.name)}</span>
    </button>`).join('');
  byId('playlistGrid').innerHTML = state.playlists.map(playlist => `
    <div class="playlist-card">
      <button class="playlist-open" data-action="open-playlist" data-id="${escapeHtml(playlist.id)}">
        <span class="playlist-art">♫</span><strong>${escapeHtml(playlist.name)}</strong><small>${playlist.trackIds.length} ${playlist.trackIds.length === 1 ? 'song' : 'songs'}</small>
      </button>
      <button class="playlist-manage" data-action="manage-playlist" data-id="${escapeHtml(playlist.id)}" aria-label="Manage ${escapeHtml(playlist.name)}" title="Manage playlist">···</button>
    </div>`).join('');
  $$('.nav-item').forEach(button => button.classList.toggle('is-active', button.dataset.page === state.page && !state.search));
  $$('.mobile-nav-item').forEach(button => button.classList.toggle('is-active', button.dataset.page === state.page && !state.search));
  byId('nowTitle').textContent = currentTrack()?.title || 'Nothing playing yet';
  byId('nowArtist').textContent = currentTrack()?.artist || (currentTrack() ? 'Unknown artist' : 'Choose a song to begin');
  const track = currentTrack();
  const cover = byId('nowCover');
  cover.innerHTML = track?.coverBlob ? `<img src="${getCoverUrl(track)}" alt="Cover artwork">` : '<span>♫</span>';
  cover.classList.toggle('cover-placeholder', !track?.coverBlob);
  byId('nowFavorite').disabled = !track;
  byId('nowFavorite').classList.toggle('active', !!track && state.favorites.includes(track.id));
  byId('nowFavorite').textContent = track && state.favorites.includes(track.id) ? '♥' : '♡';
  byId('playButton').textContent = state.playing ? 'Ⅱ' : '▶';
  byId('playButton').title = state.playing ? 'Pause' : 'Play';
  byId('shuffleButton').classList.toggle('active', state.shuffle);
  byId('repeatButton').classList.toggle('active', state.repeat !== 'off');
  byId('repeatButton').title = `Repeat ${state.repeat}`;
  byId('elapsedTime').textContent = formatTime(state.progress);
  byId('totalTime').textContent = formatTime(state.duration);
  byId('seekSlider').max = String(Math.max(1, state.duration || 1));
  byId('seekSlider').value = String(Math.min(state.progress, state.duration || 0));
  byId('volumeSlider').value = String(state.volume);
  byId('accountAvatar').textContent = state.cloudUser?.email?.[0]?.toUpperCase() || 'L';
  byId('accountLabel').textContent = state.cloudUser?.email || 'Local library';
  byId('cloudStatus').textContent = state.cloudUser ? 'Connected' : state.cloud ? 'Sign in to sync' : 'Set up cloud sync';
  byId('cloudSignOut').hidden = !state.cloudUser;
  byId('connectionStatus').innerHTML = navigator.onLine ? '<i></i> Online' : '<i style="background:#e5a05a"></i> Offline';
}
function renderTrackRow(track, index) {
  const artwork = track.coverBlob ? `<img src="${getCoverUrl(track)}" alt="">` : '<span>♫</span>';
  const duration = Number.isFinite(track.duration) ? formatTime(track.duration) : '—:—';
  const liked = state.favorites.includes(track.id);
  return `<div class="track-row ${state.currentId === track.id ? 'is-current' : ''}" data-track-id="${escapeHtml(track.id)}">
    <span class="row-number">${index + 1}</span>
    <div class="track-main"><button class="track-art" data-action="play" data-id="${escapeHtml(track.id)}" aria-label="Play ${escapeHtml(track.title)}">${artwork}</button><div class="track-meta"><strong>${escapeHtml(track.title)}</strong><small>${escapeHtml(track.artist || 'Unknown artist')}${track.album ? ` · ${escapeHtml(track.album)}` : ''}</small></div></div>
    <span class="added-date">${track.addedAt ? new Date(track.addedAt).toLocaleDateString() : '—'}</span>
    <span class="track-duration">${duration}</span>
    <div class="row-actions"><button class="icon-action ${liked ? 'liked' : ''}" data-action="favorite" data-id="${escapeHtml(track.id)}" aria-label="${liked ? 'Remove favorite' : 'Add favorite'}">${liked ? '♥' : '♡'}</button><button class="icon-action" data-action="more" aria-label="More options">···</button><div class="more-menu" hidden><button data-action="add-playlist" data-id="${escapeHtml(track.id)}">＋ Add to playlist</button>${state.page === 'playlist' ? `<button data-action="remove-from-playlist" data-id="${escapeHtml(track.id)}">− Remove from this playlist</button>` : ''}<button data-action="edit" data-id="${escapeHtml(track.id)}">✎ Edit song details</button><button data-action="offline" data-id="${escapeHtml(track.id)}">↓ Available offline</button><button class="danger" data-action="remove" data-id="${escapeHtml(track.id)}">× Remove from device</button></div></div>
  </div>`;
}

function switchPage(page) {
  state.page = page;
  state.activePlaylistId = null;
  if (page !== 'search') { state.search = ''; byId('searchInput').value = ''; }
  byId('sidebar').classList.remove('open');
  byId('mobileScrim').classList.remove('show');
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openPlaylist(id) {
  state.page = 'playlist';
  state.activePlaylistId = id;
  state.search = '';
  byId('searchInput').value = '';
  byId('sidebar').classList.remove('open');
  byId('mobileScrim').classList.remove('show');
  render();
}

async function importMusic(files) {
  const candidates = [...files].filter(file => file.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(file.name));
  if (!candidates.length) { toast('Choose audio files such as MP3, M4A or WAV.'); return; }
  let added = 0;
  for (const file of candidates) {
    const exists = state.tracks.some(track => track.name === file.name && track.size === file.size);
    if (exists) continue;
    const track = { id: makeId(), title: file.name.replace(/\.[^.]+$/, ''), artist: 'Unknown artist', album: '', name: file.name, mime: file.type || 'audio/mpeg', size: file.size, blob: file, coverBlob: null, duration: null, addedAt: Date.now(), updatedAt: Date.now() };
    await saveTrack(track);
    state.tracks.push(track);
    added++;
  }
  state.tracks.sort((a,b) => (b.addedAt || 0) - (a.addedAt || 0));
  render();
  toast(added ? `${added} ${added === 1 ? 'song' : 'songs'} added to your library.` : 'Those songs are already in your library.');
  if (added) scheduleAutoSync();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

async function playTrack(id) {
  const track = state.tracks.find(item => item.id === id);
  if (!track) return;
  if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  currentObjectUrl = URL.createObjectURL(track.blob);
  audio.src = currentObjectUrl;
  state.currentId = track.id;
  state.progress = 0;
  state.duration = track.duration || 0;
  state.playing = true;
  render();
  try { await audio.play(); }
  catch (error) { state.playing = false; render(); toast('Tap Play to start this track. Your browser blocked automatic playback.'); }
  updateMediaSession();
}
function togglePlay() {
  if (!currentTrack()) {
    const first = pageTracks()[0] || state.tracks[0];
    if (first) playTrack(first.id);
    return;
  }
  if (audio.paused) audio.play().then(() => { state.playing = true; render(); }).catch(() => toast('This browser could not start audio playback.'));
  else audio.pause();
}
function nextTrack(fromEnded = false) {
  if (!state.tracks.length) return;
  const index = state.tracks.findIndex(track => track.id === state.currentId);
  if (state.shuffle && state.tracks.length > 1) {
    let nextIndex = index;
    while (nextIndex === index) nextIndex = Math.floor(Math.random() * state.tracks.length);
    playTrack(state.tracks[nextIndex].id);
    return;
  }
  if (index < state.tracks.length - 1) playTrack(state.tracks[index + 1].id);
  else if (state.repeat === 'all') playTrack(state.tracks[0].id);
  else if (!fromEnded) playTrack(state.tracks[0].id);
  else { state.playing = false; render(); }
}
function previousTrack() {
  if (!state.tracks.length) return;
  if (state.currentId && audio.currentTime > 3) { audio.currentTime = 0; return; }
  const index = state.tracks.findIndex(track => track.id === state.currentId);
  const previousIndex = index < 0 ? 0 : (index - 1 + state.tracks.length) % state.tracks.length;
  playTrack(state.tracks[previousIndex].id);
}
function toggleFavorite(id) {
  state.favorites = state.favorites.includes(id) ? state.favorites.filter(item => item !== id) : [...state.favorites, id];
  persistPreferences();
  render();
}

function openPlaylistDialog(playlist = null) {
  state.editPlaylistId = playlist?.id || null;
  byId('playlistDialogTitle').textContent = playlist ? 'Rename playlist' : 'Create a playlist';
  byId('playlistName').value = playlist?.name || '';
  byId('playlistDialog').showModal();
  setTimeout(() => byId('playlistName').focus(), 50);
}
function savePlaylistFromDialog() {
  const name = byId('playlistName').value.trim();
  if (!name) { toast('Give your playlist a name first.'); return; }
  if (state.editPlaylistId) state.playlists = state.playlists.map(p => p.id === state.editPlaylistId ? { ...p, name, updatedAt: Date.now() } : p);
  else state.playlists.unshift({ id: makeId(), name, trackIds: [], updatedAt: Date.now(), createdAt: Date.now() });
  persistPreferences();
  byId('playlistDialog').close();
  render();
  toast(state.editPlaylistId ? 'Playlist renamed.' : 'Playlist created.');
}
function openAddToPlaylist(trackId) {
  state.addToPlaylistTrackId = trackId;
  const choices = byId('playlistChoices');
  choices.innerHTML = state.playlists.length ? state.playlists.map(p => `<button type="button" class="choice-item" data-playlist-id="${escapeHtml(p.id)}"><span>♫</span><span>${escapeHtml(p.name)}</span><small>${p.trackIds.length} songs</small></button>`).join('') : '<p class="empty-small">You have no playlists yet.</p>';
  byId('addToPlaylistDialog').showModal();
}
function removeFromPlaylist(trackId) {
  const playlist = state.playlists.find(item => item.id === state.activePlaylistId);
  if (!playlist) return;
  playlist.trackIds = playlist.trackIds.filter(id => id !== trackId);
  playlist.updatedAt = Date.now();
  persistPreferences();
  render();
  toast('Song removed from this playlist. It stays in your library.');
}
function managePlaylist(playlist) {
  state.managingPlaylistId = playlist.id;
  byId('playlistActionsName').textContent = playlist.name;
  byId('playlistActionsDialog').showModal();
}
async function removeSong(id) {
  const track = state.tracks.find(item => item.id === id);
  if (!track || !confirm(`Remove “${track.title}” from this device?`)) return;
  await deleteTrack(id);
  state.tracks = state.tracks.filter(item => item.id !== id);
  state.deletedTrackIds = [...new Set([...state.deletedTrackIds, id])];
  localStorage.setItem('lyhour:deleted-tracks', JSON.stringify(state.deletedTrackIds));
  state.favorites = state.favorites.filter(item => item !== id);
  state.playlists = state.playlists.map(p => ({ ...p, trackIds: p.trackIds.filter(item => item !== id) }));
  if (state.currentId === id) { audio.pause(); audio.removeAttribute('src'); state.currentId = null; state.playing = false; state.progress = 0; state.duration = 0; }
  const coverUrl = coverUrls.get(id); if (coverUrl) URL.revokeObjectURL(coverUrl); coverUrls.delete(id);
  persistPreferences(); scheduleAutoSync(); render(); toast('Song removed from this device.');
}
function openEditSong(track) {
  byId('editSongId').value = track.id;
  byId('editTitle').value = track.title || '';
  byId('editArtist').value = track.artist || '';
  byId('editAlbum').value = track.album || '';
  byId('editArtwork').value = '';
  byId('editSongDialog').showModal();
}
async function saveSongEdits() {
  const id = byId('editSongId').value;
  const track = state.tracks.find(item => item.id === id);
  if (!track) return;
  const title = byId('editTitle').value.trim();
  if (!title) { toast('Song title cannot be empty.'); return; }
  track.title = title;
  track.artist = byId('editArtist').value.trim() || 'Unknown artist';
  track.album = byId('editAlbum').value.trim();
  const artFile = byId('editArtwork').files?.[0];
  if (artFile && artFile.type.startsWith('image/')) track.coverBlob = artFile;
  track.updatedAt = Date.now();
  await saveTrack(track);
  scheduleAutoSync();
  if (coverUrls.has(id)) { URL.revokeObjectURL(coverUrls.get(id)); coverUrls.delete(id); }
  byId('editSongDialog').close(); render(); toast('Song details updated.');
  updateMediaSession();
}

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const track = currentTrack();
  try {
    navigator.mediaSession.metadata = track && 'MediaMetadata' in window ? new MediaMetadata({
      title: track.title || 'Lyhour Music', artist: track.artist || 'Unknown artist', album: track.album || 'Lyhour Music',
      artwork: track.coverBlob ? [{ src: getCoverUrl(track), sizes: '512x512', type: track.coverBlob.type || 'image/jpeg' }] : []
    }) : null;
    navigator.mediaSession.setActionHandler('play', () => { audio.play().catch(() => {}); });
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', previousTrack);
    navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
    navigator.mediaSession.setActionHandler('seekbackward', details => { audio.currentTime = Math.max(0, audio.currentTime - (details.seekOffset || 10)); });
    navigator.mediaSession.setActionHandler('seekforward', details => { audio.currentTime = Math.min(audio.duration || Infinity, audio.currentTime + (details.seekOffset || 10)); });
    navigator.mediaSession.setActionHandler('seekto', details => { if (Number.isFinite(details.seekTime)) audio.currentTime = details.seekTime; });
    navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused';
  } catch { /* Some browsers expose only part of Media Session. */ }
}

let firebaseModules = null;
async function loadFirebase() {
  const raw = localStorage.getItem('lyhour:firebase-config');
  if (!raw) throw new Error('Paste your Firebase web app configuration first.');
  let config;
  try { config = JSON.parse(raw); } catch { throw new Error('Firebase config must be valid JSON.'); }
  if (!config.apiKey || !config.projectId || !config.appId) throw new Error('Firebase config is missing apiKey, projectId or appId.');
  if (firebaseModules?.appConfig?.projectId === config.projectId) return firebaseModules;
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [appMod, authMod, firestoreMod, storageMod] = await Promise.all([
    import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`), import(`${base}/firebase-storage.js`)
  ]);
  const app = appMod.initializeApp(config, `lyhour-music-${config.projectId}`);
  const auth = authMod.getAuth(app);
  const firestore = firestoreMod.getFirestore(app);
  const storage = storageMod.getStorage(app);
  firebaseModules = { appConfig: config, app, auth, firestore, storage, authMod, firestoreMod, storageMod };
  state.cloud = firebaseModules;
  authMod.onAuthStateChanged(auth, user => {
    state.cloudUser = user ? { uid: user.uid, email: user.email || 'Signed in' } : null;
    render();
    if (user) scheduleAutoSync();
  });
  return firebaseModules;
}
async function saveCloudConfig() {
  const text = byId('firebaseConfig').value.trim();
  try {
    const config = JSON.parse(text);
    if (!config.apiKey || !config.projectId || !config.appId) throw new Error('Add the apiKey, projectId and appId values from your Firebase web app.');
    localStorage.setItem('lyhour:firebase-config', JSON.stringify(config));
    await loadFirebase();
    toast('Firebase configuration saved on this device.');
    byId('cloudStatus').textContent = 'Sign in to sync';
  } catch (error) { toast(error.message || 'Could not save Firebase configuration.'); }
}
async function cloudAuth(mode) {
  try {
    const modules = await loadFirebase();
    const email = byId('cloudEmail').value.trim();
    const password = byId('cloudPassword').value;
    if (!email || password.length < 6) throw new Error('Enter an email and a password with at least 6 characters.');
    if (mode === 'signup') await modules.authMod.createUserWithEmailAndPassword(modules.auth, email, password);
    else await modules.authMod.signInWithEmailAndPassword(modules.auth, email, password);
    byId('cloudPassword').value = '';
    toast('Signed in. Starting music sync…');
    await syncCloud();
  } catch (error) { toast(error.message || 'Could not connect to Firebase.'); }
}
async function syncCloud() {
  if (!navigator.onLine) { toast('Connect to the internet before syncing.'); return; }
  try {
    const modules = await loadFirebase();
    if (!modules.auth.currentUser) { byId('cloudDialog').showModal(); toast('Sign in to sync your devices.'); return; }
    if (state.cloudBusy) return;
    state.cloudBusy = true;
    byId('openCloudSettings').textContent = 'Syncing…';
    const { firestore, storage, firestoreMod: fs, storageMod: st, auth } = modules;
    const uid = auth.currentUser.uid;

    // Propagate removals so a song deleted on one device is not downloaded again on another.
    const deletionsRef = fs.doc(firestore, 'users', uid, 'library', 'deletions');
    const deletionsSnapshot = await fs.getDoc(deletionsRef);
    const remoteDeleted = deletionsSnapshot.exists() ? (deletionsSnapshot.data().trackIds || []) : [];
    state.deletedTrackIds = [...new Set([...state.deletedTrackIds, ...remoteDeleted])];
    localStorage.setItem('lyhour:deleted-tracks', JSON.stringify(state.deletedTrackIds));
    for (const deletedId of state.deletedTrackIds) {
      await fs.deleteDoc(fs.doc(firestore, 'users', uid, 'tracks', deletedId)).catch(() => {});
      await st.deleteObject(st.ref(storage, `users/${uid}/tracks/${deletedId}/audio`)).catch(() => {});
      await st.deleteObject(st.ref(storage, `users/${uid}/tracks/${deletedId}/cover`)).catch(() => {});
      if (state.tracks.some(track => track.id === deletedId)) await deleteTrack(deletedId);
      if (state.currentId === deletedId) { audio.pause(); audio.removeAttribute('src'); state.currentId = null; state.playing = false; state.progress = 0; state.duration = 0; }
    }
    state.tracks = state.tracks.filter(track => !state.deletedTrackIds.includes(track.id));
    await fs.setDoc(deletionsRef, { trackIds: state.deletedTrackIds, updatedAt: Date.now() });

    const tracksCollection = fs.collection(firestore, 'users', uid, 'tracks');
    const remoteSnapshot = await fs.getDocs(tracksCollection);
    const remoteMap = new Map(remoteSnapshot.docs.map(docSnap => [docSnap.id, docSnap.data()]));

    for (const localTrack of state.tracks) {
      const remote = remoteMap.get(localTrack.id);
      const localUpdated = localTrack.updatedAt || localTrack.addedAt || 0;
      const remoteUpdated = remote?.updatedAt || 0;
      if (!remote || localUpdated >= remoteUpdated) {
        const audioPath = `users/${uid}/tracks/${localTrack.id}/audio`;
        let coverPath = remote?.coverPath || null;
        if (!remote || localUpdated > remoteUpdated) {
          await st.uploadBytes(st.ref(storage, audioPath), localTrack.blob, { contentType: localTrack.mime || 'audio/mpeg' });
          if (localTrack.coverBlob) {
            coverPath = `users/${uid}/tracks/${localTrack.id}/cover`;
            await st.uploadBytes(st.ref(storage, coverPath), localTrack.coverBlob, { contentType: localTrack.coverBlob.type || 'image/jpeg' });
          }
        }
        const metadata = { id: localTrack.id, title: localTrack.title, artist: localTrack.artist || '', album: localTrack.album || '', name: localTrack.name || `${localTrack.title}.mp3`, mime: localTrack.mime || 'audio/mpeg', size: localTrack.size || 0, duration: localTrack.duration || null, addedAt: localTrack.addedAt || Date.now(), updatedAt: Math.max(localUpdated, Date.now()), audioPath, coverPath };
        await fs.setDoc(fs.doc(firestore, 'users', uid, 'tracks', localTrack.id), metadata);
      } else {
        if (!state.tracks.some(track => track.id === remote.id)) {
          const blob = await st.getBlob(st.ref(storage, remote.audioPath));
          const coverBlob = remote.coverPath ? await st.getBlob(st.ref(storage, remote.coverPath)).catch(() => null) : null;
          await saveTrack({ ...remote, blob, coverBlob });
        }
      }
    }
    // Pull tracks added on the other device.
    const freshSnapshot = await fs.getDocs(tracksCollection);
    for (const docSnap of freshSnapshot.docs) {
      const remote = docSnap.data();
      const local = state.tracks.find(track => track.id === remote.id);
      if (!local || (remote.updatedAt || 0) > (local.updatedAt || local.addedAt || 0)) {
        const blob = await st.getBlob(st.ref(storage, remote.audioPath));
        const coverBlob = remote.coverPath ? await st.getBlob(st.ref(storage, remote.coverPath)).catch(() => null) : null;
        await saveTrack({ ...remote, blob, coverBlob });
      }
    }
    const prefsRef = fs.doc(firestore, 'users', uid, 'library', 'preferences');
    const prefsSnapshot = await fs.getDoc(prefsRef);
    const remotePrefs = prefsSnapshot.exists() ? prefsSnapshot.data() : null;
    const localPrefsUpdated = Number(localStorage.getItem('lyhour:prefs-updated') || 0);
    if (remotePrefs && (remotePrefs.updatedAt || 0) > localPrefsUpdated) {
      state.favorites = remotePrefs.favorites || [];
      state.playlists = remotePrefs.playlists || [];
      localStorage.setItem('lyhour:favorites', JSON.stringify(state.favorites));
      localStorage.setItem('lyhour:playlists', JSON.stringify(state.playlists));
      localStorage.setItem('lyhour:prefs-updated', String(remotePrefs.updatedAt));
    } else {
      const updatedAt = Math.max(Date.now(), localPrefsUpdated);
      await fs.setDoc(prefsRef, { favorites: state.favorites, playlists: state.playlists, updatedAt });
      localStorage.setItem('lyhour:prefs-updated', String(updatedAt));
    }
    state.tracks = await getAllTracks();
    render();
    toast('Sync complete. Your music library is up to date.');
  } catch (error) {
    console.error(error);
    toast(`Sync failed: ${error.message || 'Check Firebase setup and security rules.'}`);
  } finally {
    state.cloudBusy = false;
    byId('openCloudSettings').innerHTML = '<span>Sync devices</span><span>↗</span>';
    render();
  }
}

function setupEvents() {
  $$('.nav-item, .mobile-nav-item').forEach(button => button.addEventListener('click', () => switchPage(button.dataset.page)));
  byId('addMusicButton').addEventListener('click', () => byId('musicInput').click());
  byId('heroAddButton').addEventListener('click', () => byId('musicInput').click());
  byId('emptyAddButton').addEventListener('click', () => byId('musicInput').click());
  byId('musicInput').addEventListener('change', async event => { await importMusic(event.target.files); event.target.value = ''; });
  byId('seeLibraryButton').addEventListener('click', () => switchPage('library'));
  byId('createPlaylistMain').addEventListener('click', () => openPlaylistDialog());
  byId('createPlaylistSide').addEventListener('click', () => openPlaylistDialog());
  byId('createPlaylistEmpty').addEventListener('click', () => openPlaylistDialog());
  byId('playlistForm').addEventListener('submit', event => { event.preventDefault(); savePlaylistFromDialog(); });
  byId('closePlaylistActions').addEventListener('click', () => byId('playlistActionsDialog').close());
  byId('renamePlaylistAction').addEventListener('click', () => {
    const playlist = state.playlists.find(item => item.id === state.managingPlaylistId);
    byId('playlistActionsDialog').close();
    if (playlist) openPlaylistDialog(playlist);
  });
  byId('deletePlaylistAction').addEventListener('click', () => {
    const playlist = state.playlists.find(item => item.id === state.managingPlaylistId);
    if (!playlist) return;
    if (!confirm(`Delete playlist “${playlist.name}”? Your songs will stay in the library.`)) return;
    state.playlists = state.playlists.filter(item => item.id !== playlist.id);
    if (state.activePlaylistId === playlist.id) { state.activePlaylistId = null; state.page = 'playlists'; }
    persistPreferences();
    byId('playlistActionsDialog').close();
    render();
    toast('Playlist deleted. Your songs remain in the library.');
  });
  byId('editSongForm').addEventListener('submit', event => { event.preventDefault(); saveSongEdits(); });
  byId('trackRows').addEventListener('click', async event => {
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const id = action.dataset.id || action.closest('[data-track-id]')?.dataset.trackId;
    switch (action.dataset.action) {
      case 'play': await playTrack(id); break;
      case 'favorite': toggleFavorite(id); break;
      case 'more': {
        const menu = action.parentElement.querySelector('.more-menu');
        $$('.more-menu').forEach(item => { if (item !== menu) item.hidden = true; });
        menu.hidden = !menu.hidden;
        break;
      }
      case 'add-playlist': openAddToPlaylist(id); break;
      case 'remove-from-playlist': removeFromPlaylist(id); break;
      case 'edit': { const track = state.tracks.find(item => item.id === id); if (track) openEditSong(track); break; }
      case 'remove': await removeSong(id); break;
      case 'offline': toast('This imported song is already stored on this device for offline playback.'); break;
    }
  });
  byId('sidebarPlaylists').addEventListener('click', event => { const button = event.target.closest('[data-action="open-playlist"]'); if (button) openPlaylist(button.dataset.id); });
  byId('playlistGrid').addEventListener('click', event => {
    const manageButton = event.target.closest('[data-action="manage-playlist"]');
    if (manageButton) { const playlist = state.playlists.find(item => item.id === manageButton.dataset.id); if (playlist) managePlaylist(playlist); return; }
    const button = event.target.closest('[data-action="open-playlist"]');
    if (button) openPlaylist(button.dataset.id);
  });
  byId('playlistChoices').addEventListener('click', event => {
    const choice = event.target.closest('[data-playlist-id]');
    if (!choice) return;
    const playlist = state.playlists.find(item => item.id === choice.dataset.playlistId);
    if (playlist && state.addToPlaylistTrackId) {
      if (!playlist.trackIds.includes(state.addToPlaylistTrackId)) playlist.trackIds.push(state.addToPlaylistTrackId);
      playlist.updatedAt = Date.now(); persistPreferences(); render(); byId('addToPlaylistDialog').close(); toast(`Added to ${playlist.name}.`);
    }
  });
  byId('createFromChoice').addEventListener('click', event => { event.preventDefault(); byId('addToPlaylistDialog').close(); openPlaylistDialog(); });
  byId('saveSongButton').addEventListener('click', event => { event.preventDefault(); saveSongEdits(); });
  byId('playButton').addEventListener('click', togglePlay);
  byId('previousButton').addEventListener('click', previousTrack);
  byId('nextButton').addEventListener('click', () => nextTrack(false));
  byId('shuffleButton').addEventListener('click', () => { state.shuffle = !state.shuffle; render(); });
  byId('repeatButton').addEventListener('click', () => { state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off'; render(); });
  byId('nowFavorite').addEventListener('click', () => { if (state.currentId) toggleFavorite(state.currentId); });
  byId('seekSlider').addEventListener('input', event => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(event.target.value); });
  byId('volumeSlider').addEventListener('input', event => { audio.volume = state.volume = Number(event.target.value); });
  audio.volume = state.volume;
  audio.addEventListener('play', () => { state.playing = true; render(); updateMediaSession(); });
  audio.addEventListener('pause', () => { state.playing = false; render(); updateMediaSession(); });
  audio.addEventListener('timeupdate', () => { state.progress = audio.currentTime || 0; byId('elapsedTime').textContent = formatTime(state.progress); byId('seekSlider').value = String(state.progress); });
  audio.addEventListener('loadedmetadata', async () => {
    state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const track = currentTrack();
    if (track && state.duration && track.duration !== state.duration) { track.duration = state.duration; await saveTrack(track); }
    render();
    try { if ('mediaSession' in navigator && navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({ duration: state.duration, playbackRate: 1, position: Math.min(state.progress, state.duration) }); } catch {}
  });
  audio.addEventListener('ended', () => {
    if (state.repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); }
    else nextTrack(true);
  });
  audio.addEventListener('error', () => toast('This audio file could not be played in this browser.'));
  byId('searchInput').addEventListener('input', event => {
    state.search = event.target.value;
    if (state.search) state.page = 'library';
    render();
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); byId('searchInput').focus(); }
    if (event.code === 'Space' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) { event.preventDefault(); togglePlay(); }
    if (event.key === 'Escape') $$('.more-menu').forEach(menu => menu.hidden = true);
  });
  byId('menuToggle').addEventListener('click', () => { byId('sidebar').classList.add('open'); byId('mobileScrim').classList.add('show'); });
  byId('mobileScrim').addEventListener('click', () => { byId('sidebar').classList.remove('open'); byId('mobileScrim').classList.remove('show'); });
  byId('openCloudSettings').addEventListener('click', openCloudDialog);
  byId('profileButton').addEventListener('click', openCloudDialog);
  byId('accountAction').addEventListener('click', openCloudDialog);
  byId('saveFirebaseConfig').addEventListener('click', event => { event.preventDefault(); saveCloudConfig(); });
  byId('cloudSignIn').addEventListener('click', event => { event.preventDefault(); cloudAuth('login'); });
  byId('cloudSignUp').addEventListener('click', event => { event.preventDefault(); cloudAuth('signup'); });
  byId('cloudSignOut').addEventListener('click', async () => { try { const modules = await loadFirebase(); await modules.authMod.signOut(modules.auth); toast('Signed out.'); } catch (error) { toast(error.message); } });
  byId('firebaseConfig').value = localStorage.getItem('lyhour:firebase-config') || '';
  window.addEventListener('online', () => { render(); scheduleAutoSync(); });
  window.addEventListener('offline', render);
}
function openCloudDialog() { byId('cloudDialog').showModal(); }

async function init() {
  setupEvents();
  try { state.tracks = await getAllTracks(); }
  catch (error) { console.error(error); toast('Local music storage could not be opened. Please try another browser.'); }
  render();
  updateMediaSession();
  if (localStorage.getItem('lyhour:firebase-config')) {
    try { await loadFirebase(); } catch (error) { console.warn('Cloud sync is not ready:', error.message); }
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => console.warn('Offline worker registration failed:', error));
  }
}

init();
