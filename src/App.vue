<template>
  <div id="app" :class="{ 'album-page': currentPage === 'albums', 'merch-page-shell': currentPage === 'merch' }">
    <ParticleBackground />
    <ChristmasEasterEgg />
    <NewYearEasterEgg />
    <Navbar :currentPage="currentPage" @change-page="handlePageChange" />

    <template v-if="currentPage === 'auth'">
      <AuthView />
    </template>

    <template v-else-if="currentPage === 'albums'">
      <TopBar ref="topBarRef" @search="handleSearch" @open-current-album="handleOpenCurrentAlbum" />
      <AlbumList ref="albumListRef" @view-album="handleViewAlbum" />
      <Modal @close="handleModalClose" @view-album="handleViewAlbum" />
      <AlbumEntryTransition
        :active="albumTransition.active"
        :ready="albumTransition.ready"
        :settled="albumTransition.settled"
        :album="albumTransition.album"
        :songs="albumTransition.songs"
        :origin="albumTransition.origin"
        :error="albumTransition.error"
        :player-open="albumTransition.playerOpen"
        :player-song-index="albumTransition.playerSongIndex"
        @complete="completeAlbumTransition"
        @close="closeAlbumTransition"
        @play-song="handleTransitionPlaySong"
        @play-queue-song="handleEmbeddedQueueSong"
        @close-player="closeEmbeddedPlayer"
        @retry="retryAlbumTransition"
      />
    </template>

    <template v-else-if="currentPage === 'characters'">
      <CharacterList />
      <Modal @close="handleModalClose" />
    </template>

    <template v-else-if="currentPage === 'recruit'">
      <RecruitCardMaker />
    </template>

    <template v-else-if="currentPage === 'recruitment'">
      <RecruitmentCalculator @view-character="handleViewCharacter" />
      <Modal @close="handleModalClose" />
    </template>

    <template v-else-if="currentPage === 'activities'">
      <ActivityList @view-character="handleViewCharacter" />
      <Modal @close="handleModalClose" />
    </template>

    <MerchCatalogueView v-else-if="currentPage === 'merch'" />

    <template v-else-if="currentPage === 'story'">
      <StoryStage @sign-in="handlePageChange('auth')" />
    </template>

    <template v-else-if="currentPage === 'library'">
      <UserLibraryView />
      <Modal @close="handleModalClose" />
    </template>

    <audio ref="audioPlayerRef" crossorigin="anonymous" :preload="audioPreloadMode" style="display:none;"></audio>
    <footer>
      <p>{{ $t('footer.credit') }}</p>
    </footer>
  </div>
</template>

<script setup>
import { defineAsyncComponent, ref, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import ParticleBackground from './components/ParticleBackground.vue';
import ChristmasEasterEgg from './components/ChristmasEasterEgg.vue';
import NewYearEasterEgg from './components/NewYearEasterEgg.vue';
import Navbar from './components/Navbar.vue';
import TopBar from './components/TopBar.vue';
import Modal from './components/Modal.vue';
import AlbumEntryTransition from './components/AlbumEntryTransition.vue';
import { fetchAlbumDetails, fetchCharacterDetails } from './services/api.js';
import {
  initAudioPlayer,
  modalState,
  albumState,
  characterState,
  refreshCurrentCharacterDetails,
  playerState,
  playSongFromAlbum,
  playSongFromMasterList,
} from './stores/player.js';

const AlbumList = defineAsyncComponent(() => import('./components/AlbumList.vue'));
const CharacterList = defineAsyncComponent(() => import('./components/CharacterList.vue'));
const RecruitCardMaker = defineAsyncComponent(() => import('./components/RecruitCardMaker.vue'));
const RecruitmentCalculator = defineAsyncComponent(() => import('./components/RecruitmentCalculator.vue'));
const ActivityList = defineAsyncComponent(() => import('./components/ActivityList.vue'));
const MerchCatalogueView = defineAsyncComponent(() => import('./components/MerchCatalogueView.vue'));
const StoryStage = defineAsyncComponent(() => import('./components/StoryStage.vue'));
const UserLibraryView = defineAsyncComponent(() => import('./components/UserLibraryView.vue'));
const AuthView = defineAsyncComponent(() => import('./components/AuthView.vue'));

const { t, locale } = useI18n();

const HTML_LANG = {
  'zh-TW': 'zh-Hant',
  'zh-CN': 'zh-Hans',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
};

watch(
  locale,
  () => {
    document.title = t('meta.documentTitle');
    document.documentElement.setAttribute('lang', HTML_LANG[locale.value] || 'en');
  },
  { immediate: true }
);

const audioPlayerRef = ref(null);
const albumListRef = ref(null);
const topBarRef = ref(null);
const initialUrl = new URL(window.location.href);
const currentPage = ref(initialUrl.searchParams.get('view') === 'merch' ? 'merch' : 'albums');
const audioPreloadMode = window.matchMedia('(hover: none) and (pointer: coarse)').matches
  ? 'metadata'
  : 'auto';
const albumTransition = ref({
  active: false,
  ready: false,
  settled: false,
  album: null,
  songs: [],
  playerOpen: false,
  playerSongIndex: null,
  autoOpenPlayer: false,
});
let albumDetailLoadToken = 0;

const openDeferredPlayerIfReady = () => {
  const transition = albumTransition.value;
  if (!transition.active || !transition.settled || !transition.autoOpenPlayer
    || !transition.ready || transition.error) return;

  albumTransition.value = {
    ...transition,
    playerOpen: true,
    autoOpenPlayer: false,
  };
};

const clearSharedCharacterUrl = () => {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('operator') && !url.searchParams.has('portrait')) return;
  url.searchParams.delete('operator');
  url.searchParams.delete('portrait');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
};

const handlePageChange = (page) => {
  if (albumTransition.value.active) closeAlbumTransition();
  clearSharedCharacterUrl();
  const url = new URL(window.location.href);
  if (page === 'merch') {
    url.searchParams.set('view', 'merch');
  } else if (url.searchParams.get('view') === 'merch') {
    url.searchParams.delete('view');
  }
  if (url.href !== window.location.href) {
    window.history.replaceState(window.history.state, '', url);
  }
  currentPage.value = page;
};

const handleSearch = (query) => {
  if (albumListRef.value && albumListRef.value.handleSearch) {
    albumListRef.value.handleSearch(query);
  }
};

const handleOpenCurrentAlbum = async () => {
  const albumId = playerState.currentSong?.albumCid;
  const songId = playerState.currentSong?.cid;
  if (!albumId || albumTransition.value.active) return;

  // The rack can only navigate albums present in its current data set. Resetting
  // search also invalidates any in-flight search response in AlbumList.
  topBarRef.value?.clearSearch();
  const origin = await albumListRef.value?.focusAlbumForOpening?.(albumId);
  await handleViewAlbum(albumId, origin || null, { openPlayerForSongId: songId });
};

const completeAlbumTransition = () => {
  if (!albumTransition.value.active) return;
  albumTransition.value = {
    ...albumTransition.value,
    settled: true,
  };
  openDeferredPlayerIfReady();
};

const closeAlbumTransition = () => {
  albumDetailLoadToken++;
  albumListRef.value?.resetOpeningAlbum?.();
  albumTransition.value = {
    active: false,
    ready: false,
    settled: false,
    album: null,
    songs: [],
    playerOpen: false,
    playerSongIndex: null,
    autoOpenPlayer: false,
  };
  albumState.currentAlbumDetails = null;
  albumState.isLoading = false;
  modalState.currentView = 'album';
  modalState.isOpen = false;
};

const handleTransitionPlaySong = async (songIndex) => {
  const albumId = albumTransition.value.album?.cid;
  if (!albumId || !Number.isInteger(songIndex)) return;
  albumListRef.value?.resetOpeningAlbum?.();

  albumTransition.value = {
    ...albumTransition.value,
    playerOpen: true,
    playerSongIndex: songIndex,
  };
  modalState.currentView = 'album';
  modalState.isOpen = false;
  const selectedSong = albumTransition.value.songs[songIndex];
  if (selectedSong?.cid != null && String(selectedSong.cid) === String(playerState.currentSong?.cid)) return;
  await playSongFromAlbum(songIndex, albumId);
};

const handleEmbeddedQueueSong = async (songIndex) => {
  const albumId = albumTransition.value.album?.cid;
  if (!albumId || !Number.isInteger(songIndex)) return;

  albumTransition.value = {
    ...albumTransition.value,
    playerOpen: true,
    playerSongIndex: songIndex,
  };
  const selectedSong = albumTransition.value.songs[songIndex];
  if (selectedSong?.cid != null && String(selectedSong.cid) === String(playerState.currentSong?.cid)) return;
  await playSongFromAlbum(songIndex, albumId);
};

const closeEmbeddedPlayer = () => {
  albumTransition.value = {
    ...albumTransition.value,
    playerOpen: false,
    playerSongIndex: null,
  };
};

const handleViewAlbum = async (albumId, origin = null, { openPlayerForSongId = null } = {}) => {
  const token = ++albumDetailLoadToken;
  const previewAlbum = albumState.allAlbums.find(
    album => String(album?.cid) === String(albumId),
  ) || { cid: albumId, name: t('album.trackList') };

  albumTransition.value = {
    active: true,
    ready: false,
    settled: false,
    album: previewAlbum,
    songs: [],
    playerOpen: false,
    playerSongIndex: null,
    autoOpenPlayer: Boolean(openPlayerForSongId),
    origin,
    error: false,
  };
  albumState.currentAlbumDetails = null;
  albumState.isLoading = true;
  modalState.currentView = 'album';
  modalState.isOpen = false;
  try {
    const details = await fetchAlbumDetails(albumId);
    if (token !== albumDetailLoadToken || !albumTransition.value.active) return;
    albumState.currentAlbumDetails = details;
    const songs = Array.isArray(details?.songs) ? details.songs : [];
    const playerSongIndex = openPlayerForSongId
      ? songs.findIndex(song => String(song?.cid) === String(openPlayerForSongId))
      : null;
    albumTransition.value = {
      ...albumTransition.value,
      album: { ...previewAlbum, ...details },
      songs,
      playerSongIndex: playerSongIndex >= 0 ? playerSongIndex : null,
      ready: true,
    };
    openDeferredPlayerIfReady();
  } catch (error) {
    if (token !== albumDetailLoadToken || !albumTransition.value.active) return;
    console.error('Error fetching album details:', error);
    albumTransition.value = {
      ...albumTransition.value,
      ready: true,
      error: true,
    };
  } finally {
    if (token === albumDetailLoadToken) albumState.isLoading = false;
  }
};

const retryAlbumTransition = async () => {
  const albumId = albumTransition.value.album?.cid;
  if (!albumId || !albumTransition.value.active) return;
  const token = ++albumDetailLoadToken;
  albumTransition.value = { ...albumTransition.value, ready: false, error: false };
  try {
    const details = await fetchAlbumDetails(albumId);
    if (token !== albumDetailLoadToken || !albumTransition.value.active) return;
    albumState.currentAlbumDetails = details;
    albumTransition.value = { ...albumTransition.value, album: { ...albumTransition.value.album, ...details }, songs: details?.songs || [], ready: true };
  } catch {
    if (token !== albumDetailLoadToken || !albumTransition.value.active) return;
    albumTransition.value = { ...albumTransition.value, ready: true, error: true };
  }
};

const handleViewCharacter = async (character) => {
  if (!character?.id) return;

  characterState.currentCharacterDetails = {
    ...character,
    rarity: Math.max(0, Number(character.rarity || 1) - 1),
    portraits: character.portraits || [],
    traitDescription: character.traitDescription || '',
  };
  modalState.currentView = 'character';
  modalState.isOpen = true;

  await refreshCurrentCharacterDetails();
};

const handleModalClose = (target) => {
  closeAlbumTransition();
  clearSharedCharacterUrl();
  modalState.isOpen = false;
  if (target === 'home') {
    currentPage.value = 'albums';
  } else if (target === 'characters') {
    currentPage.value = 'characters';
  }
};

const handleSharedSongLink = async () => {
  const params = new URLSearchParams(window.location.search);
  const songId = params.get('song');

  if (!songId) {
    return;
  }

  await playSongFromMasterList({ cid: songId });
  if (!playerState.currentSong?.albumCid) {
    modalState.currentView = 'player';
    modalState.isOpen = true;
    return;
  }

  // Match the regular album playback experience, including its lyrics panel.
  currentPage.value = 'albums';
  for (let attempt = 0; attempt < 120 && !albumListRef.value; attempt += 1) {
    await new Promise(resolve => requestAnimationFrame(resolve));
  }
  if (!albumListRef.value) {
    modalState.currentView = 'player';
    modalState.isOpen = true;
    return;
  }
  await handleOpenCurrentAlbum();
};

const handleSharedCharacterLink = async () => {
  const params = new URLSearchParams(window.location.search);
  const characterId = params.get('operator');
  const portraitId = params.get('portrait') || '';
  if (!characterId) return;

  currentPage.value = 'characters';
  try {
    characterState.currentCharacterDetails = await fetchCharacterDetails(characterId);
    modalState.characterPortraitId = portraitId;
    modalState.currentView = 'character-share';
    modalState.isOpen = true;
    clearSharedCharacterUrl();
  } catch (error) {
    console.error('Error fetching shared operator:', error);
  }
};

onMounted(() => {
  if (audioPlayerRef.value) {
    initAudioPlayer(audioPlayerRef.value);
  }

  handleSharedCharacterLink();
  handleSharedSongLink();
});
</script>

<style>
/* Global styles are loaded from the existing CSS entry. */
#app .standard-page-title {
  margin: 0;
  padding: 0;
  color: var(--text-color);
  font-family: inherit;
  font-size: 1.35rem;
  font-weight: 600;
  letter-spacing: 0;
  line-height: 1.3;
  text-align: left;
  transform: none;
}
@media (min-width: 1400px) {
  #app .standard-page-title { font-size: clamp(1.45rem, 1.5vw, 1.9rem); }
}
@media (max-width: 700px) {
  #app .standard-page-title { font-size: 1.2rem; }
}
#app.album-page {
  height: 100dvh;
  min-height: 0;
}
#app.merch-page-shell {
  height: 100dvh;
  min-height: 0;
}
#app.merch-page-shell > :is(.main-navbar, .topbar-section, footer) {
  flex: none;
}
#app.merch-page-shell > footer {
  padding: 6px 12px;
  font-size: .75rem;
}
@media (max-height: 720px) {
  #app.merch-page-shell {
    height: auto;
    min-height: 100dvh;
  }
}
@media (min-height: 540px) {
  #app:has(> .story-page.archive-console),
  #app:has(> .story-page.player-console) {
    height: 100dvh;
    min-height: 0;
  }
  #app:has(> .story-page.archive-console) > :is(.main-navbar, footer),
  #app:has(> .story-page.player-console) > :is(.main-navbar, footer) {
    flex: none;
  }
  #app:has(> .story-page.archive-console) > footer,
  #app:has(> .story-page.player-console) > footer {
    padding: 6px 12px;
    font-size: .75rem;
  }
}
@media (min-width: 701px) {
  #app:has(> .story-page.film-archive) {
    height: auto;
    min-height: 100dvh;
  }
}
#app.album-page > .main-navbar,
#app.album-page > .topbar-section,
#app.album-page > footer {
  flex: none;
}
#app.album-page > footer {
  padding: 6px 12px;
  font-size: 0.75rem;
}
</style>
