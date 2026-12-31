<template>
  <main class="merch-page">
    <header class="merch-exhibition-header">
      <h1 class="merch-page-title">泰拉周邊圖鑑</h1>
      <div class="merch-header-tools">
        <input v-model.trim="query" type="search" :placeholder="t('merch.search')" :aria-label="t('merch.search')" />
        <button type="button" class="merch-filter-toggle" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen">進階篩選</button>
      </div>
    </header>

    <div v-if="filtersOpen" class="merch-filter-panel">
      <select v-model="selectedCategory" :aria-label="t('merch.categories')"><option v-for="category in categories" :key="category" :value="category">{{ t('merch.' + category) }}</option></select>
      <details class="merch-filter-picker">
        <summary>{{ selectedCharacter === 'allCharacters' ? t('merch.allCharacters') : selectedCharacter }}</summary>
        <div class="merch-filter-options">
          <input v-model.trim="characterSearch" type="search" :placeholder="t('merch.characters')" :aria-label="t('merch.characters')" />
          <div class="merch-filter-options-list">
            <button type="button" @click="chooseFilter($event, 'character', 'allCharacters')">{{ t('merch.allCharacters') }}</button>
            <button v-for="character in filteredCharacterOptions" :key="character" type="button" @click="chooseFilter($event, 'character', character)">{{ character }}</button>
          </div>
        </div>
      </details>
      <details class="merch-filter-picker">
        <summary>{{ selectedSeries === 'allSeries' ? t('merch.allSeries') : selectedSeries }}</summary>
        <div class="merch-filter-options">
          <input v-model.trim="seriesSearch" type="search" :placeholder="t('merch.series')" :aria-label="t('merch.series')" />
          <div class="merch-filter-options-list">
            <button type="button" @click="chooseFilter($event, 'series', 'allSeries')">{{ t('merch.allSeries') }}</button>
            <button v-for="series in filteredSeriesOptions" :key="series" type="button" @click="chooseFilter($event, 'series', series)">{{ series }}</button>
          </div>
        </div>
      </details>
      <button type="button" @click="resetFilters">{{ t('merch.reset') }}</button>
    </div>

    <nav class="merch-market-tabs" :aria-label="t('merch.markets')">
      <button v-for="market in markets" :key="market" type="button" :class="{ 'is-active': selectedMarket === market }" :aria-pressed="selectedMarket === market" @click="selectedMarket = market">{{ t('merch.' + market) }}</button>
    </nav>

    <section class="merch-stage" :aria-label="t('merch.featured')">
      <div class="merch-stage-main">
        <div class="merch-stage-heading">
          <span>{{ isLoading ? t('merch.loading') : t('merch.results', { count: visibleEntries.length }) }}</span>
        </div>
        <div v-if="!visibleEntries.length" class="merch-empty"><p>{{ t('merch.empty') }}</p><button type="button" @click="resetFilters">{{ t('merch.reset') }}</button></div>
        <template v-else>
        <div class="merch-exhibit">
          <div class="merch-exhibit-image">
            <span class="merch-exhibit-stamp">{{ exhibitDisplay.market }}</span>
            <span class="merch-exhibit-index">{{ selectedExhibitNumber }} / {{ visibleEntries.length }}</span>
            <i :class="icons[exhibitDisplay.category]" aria-hidden="true"></i>
            <img v-if="exhibitDisplay.image" :src="imageUrl(exhibitDisplay)" alt="" @error="hideBrokenImage" />
            <span class="merch-exhibit-glow" aria-hidden="true"></span>
          </div>
          <div class="merch-exhibit-copy">
            <div class="merch-exhibit-type">
              <span>{{ t('merch.' + exhibitDisplay.category) }}</span>
              <span>{{ exhibitDisplay.brand }}</span>
            </div>
            <h2 :lang="locale">{{ exhibitDisplay.title }}</h2>
            <p v-if="exhibitDisplay.characters?.length" class="merch-exhibit-characters">{{ exhibitDisplay.characters.join(' · ') }}</p>
            <p class="merch-exhibit-date">
              <i class="fas fa-calendar-day" aria-hidden="true"></i>
              <time v-if="exhibitDisplay.startsOn" :datetime="exhibitDisplay.startsOn">{{ formatDate(exhibitDisplay.startsOn) }}</time>
              <span v-else>—</span>
            </p>
            <div class="merch-exhibit-rule" aria-hidden="true"></div>
            <p class="merch-exhibit-caption">{{ exhibitDisplay.description || t('merch.priceNote') }}</p>
            <dl class="merch-facts"><div><dt>{{ t('merch.categories') }}</dt><dd>{{ t('merch.' + exhibitDisplay.category) }}</dd></div><div v-if="exhibitDisplay.series"><dt>{{ t('merch.series') }}</dt><dd>{{ exhibitDisplay.series }}</dd></div><div><dt>{{ t('merch.markets') }}</dt><dd>{{ t('merch.' + exhibitDisplay.market) }}</dd></div></dl>
            <div class="merch-exhibit-actions">
              <a
                v-if="exhibitDisplay.sources?.[0]"
                class="merch-exhibit-source"
                :href="exhibitDisplay.sources[0].url"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="sourceLabel(exhibitDisplay.sources[0])"
                :title="sourceLabel(exhibitDisplay.sources[0])"
              >查看來源 ↗</a>
            </div>
          </div>
        </div>

        <div class="merch-strip-navigation">
          <button type="button" class="merch-strip-arrow" aria-label="上一組商品" :disabled="stripStart === 0" @click="moveStrip(-1)">‹</button>
        <div class="merch-exhibit-strip" role="list" :aria-label="t('merch.results')">
          <button
            v-for="entry in stripEntries"
            :key="entry.id"
            type="button"
            class="merch-strip-item"
            :class="{ 'is-selected': entry.id === selectedExhibitId }"
            :aria-label="localizedTexts[entry.id]?.title || entry.title"
            @click="selectExhibit(entry)"
          >
            <span class="merch-strip-image">
              <img v-if="entry.image" :src="imageUrl(entry)" alt="" @error="hideBrokenImage" />
            </span>
            <span class="merch-strip-copy">
              <small>{{ t('merch.' + entry.market) }}</small>
              <strong :lang="locale">{{ localizedTexts[entry.id]?.title || entry.title }}</strong>
            </span>
          </button>
        </div>
          <button type="button" class="merch-strip-arrow" aria-label="下一組商品" :disabled="stripStart + stripSize >= visibleEntries.length" @click="moveStrip(1)">›</button>
        </div>
        </template>
      </div>
    </section>

    <p v-if="loadError" class="merch-load-error">{{ loadError }}</p>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { merchCatalogue } from '../data/merchCatalogue.js';
import { classifyMerchEntries, loadMerchCharacterAliases } from '../services/merchTaxonomy.js';
import { translateMerchEntries } from '../services/merchTranslation.js';

const { t, locale } = useI18n();
const markets = ['all', 'TW', 'JP', 'US', 'KR', 'CN'];
const categories = ['allCategories', 'collaboration', 'collectible', 'book', 'lifestyle', 'apparel', 'other'];
const icons = {
  collaboration: 'fas fa-store',
  collectible: 'fas fa-box-open',
  book: 'fas fa-book-open',
  lifestyle: 'fas fa-mug-hot',
  apparel: 'fas fa-shirt',
  other: 'fas fa-gift',
};
const featured = merchCatalogue.find((entry) => entry.id === 'tw-ippudo') || merchCatalogue[0];
const entries = shallowRef(classifyMerchEntries(merchCatalogue));
const isLoading = ref(true);
const loadError = ref('');
const selectedExhibitId = ref(featured?.id || '');
const selectedMarket = ref('all');
const selectedCategory = ref('allCategories');
const selectedCharacter = ref('allCharacters');
const selectedSeries = ref('allSeries');
const characterSearch = ref('');
const seriesSearch = ref('');
const query = ref('');
const filtersOpen = ref(false);
const stripStart = ref(0);
const stripSize = 8;
const localizedTexts = ref({});
let translationRequest = 0;
const characterAliasesPromise = loadMerchCharacterAliases();

const entryTime = (entry) => {
  const value = entry.startsOn || entry.date || entry.published || entry.endsOn;
  const normalized = String(value || '').trim();
  const timestamp = normalized
    ? Date.parse(/^\d{4}-\d{2}-\d{2}$/u.test(normalized) ? `${normalized}T00:00:00Z` : normalized)
    : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const visibleEntries = computed(() => {
  const terms = query.value.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  return entries.value.filter((entry) => {
    if (selectedMarket.value !== 'all' && selectedMarket.value !== entry.market) return false;
    if (selectedCategory.value !== 'allCategories' && selectedCategory.value !== entry.category) return false;
    if (selectedCharacter.value !== 'allCharacters' && !entry.characters?.includes(selectedCharacter.value)) return false;
    if (selectedSeries.value !== 'allSeries' && entry.series !== selectedSeries.value) return false;
    const haystack = [entry.title, entry.brand, entry.description, entry.keywords, ...(entry.characters || []), entry.series]
      .join(' ').normalize('NFKC').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  }).sort((left, right) => entryTime(right) - entryTime(left) || left.id.localeCompare(right.id));
});

const characterOptions = computed(() => [...new Set(
  entries.value.flatMap((entry) => entry.characters || []),
)].sort((left, right) => left.localeCompare(right, locale.value)));
const filteredCharacterOptions = computed(() => characterOptions.value.filter((character) => character.normalize('NFKC').toLowerCase().includes(characterSearch.value.normalize('NFKC').toLowerCase())));

const seriesOptions = computed(() => {
  const counts = new Map();
  for (const entry of entries.value) {
    if (entry.series) counts.set(entry.series, (counts.get(entry.series) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([series]) => series)
    .sort((left, right) => left.localeCompare(right, locale.value));
});
const filteredSeriesOptions = computed(() => seriesOptions.value.filter((series) => series.normalize('NFKC').toLowerCase().includes(seriesSearch.value.normalize('NFKC').toLowerCase())));

const selectedExhibit = computed(() => visibleEntries.value.find((entry) => entry.id === selectedExhibitId.value)
  || visibleEntries.value[0] || featured);
const selectedExhibitNumber = computed(() => Math.max(1, visibleEntries.value.findIndex((entry) => entry.id === selectedExhibitId.value) + 1));
const stripEntries = computed(() => visibleEntries.value.slice(stripStart.value, stripStart.value + stripSize));

const exhibitDisplay = computed(() => {
  const entry = selectedExhibit.value || featured;
  const localized = localizedTexts.value[entry.id];
  return {
    ...entry,
    title: localized?.title || entry.title,
    brand: localized?.brand || entry.brand,
    description: localized?.description || entry.description,
  };
});

watch(visibleEntries, (nextEntries) => {
  stripStart.value = 0;
  if (nextEntries.length && !nextEntries.some((entry) => entry.id === selectedExhibitId.value)) {
    selectedExhibitId.value = nextEntries[0].id;
  }
}, { immediate: true });

watch([visibleEntries, locale, selectedExhibitId, stripStart], async ([nextVisibleEntries, nextLocale]) => {
  const request = ++translationRequest;
  const nextEntries = nextVisibleEntries.slice(stripStart.value, stripStart.value + stripSize);
  const selected = nextVisibleEntries.find((entry) => entry.id === selectedExhibitId.value);
  const translationEntries = selected && !nextEntries.some((entry) => entry.id === selected.id) ? [...nextEntries, selected] : nextEntries;
  const translated = await translateMerchEntries(translationEntries, nextLocale);
  if (request === translationRequest) {
    localizedTexts.value = { ...localizedTexts.value, ...translated };
  }
}, { immediate: true });

onMounted(async () => {
  const files = ['cn', 'tw', 'jp', 'us', 'kr'];
  const results = await Promise.allSettled(files.map(async (market) => {
    const response = await fetch(`${import.meta.env.BASE_URL}merch/catalogue-${market}.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${market.toUpperCase()} catalogue request failed: ${response.status}`);
    return response.json();
  }));
  const existingIds = new Set(entries.value.map((entry) => entry.id));
  const normalizeTitle = (entry) => `${entry.market}:${entry.title.replace(/^\[?明日方舟\]?\s*/u, '').trim().toLowerCase()}`;
  const existingKeys = new Set(entries.value.map(normalizeTitle));
  const importedEntries = results
    .filter((result) => result.status === 'fulfilled')
    .flatMap((result) => result.value.entries || [])
    .filter((entry) => !existingIds.has(entry.id) && !existingKeys.has(normalizeTitle(entry)));
  entries.value = classifyMerchEntries([...entries.value, ...importedEntries]);
  if (!entries.value.some((entry) => entry.id === selectedExhibitId.value)) {
    selectedExhibitId.value = entries.value[0]?.id || featured.id;
  }
  const failedMarkets = results
    .map((result, index) => result.status === 'rejected' ? files[index].toUpperCase() : '')
    .filter(Boolean);
  if (failedMarkets.length) {
    loadError.value = `Unable to load merchandise markets: ${failedMarkets.join(', ')}`;
    console.error(loadError.value, results);
  }
  isLoading.value = false;
  const aliases = await characterAliasesPromise;
  entries.value = classifyMerchEntries(entries.value, aliases);
  if (!entries.value.some((entry) => entry.id === selectedExhibitId.value)) {
    selectedExhibitId.value = entries.value[0]?.id || featured.id;
  }
});

function imageUrl(entry) {
  if (!entry?.image) return '';
  return entry.image.startsWith('https://') ? entry.image : import.meta.env.BASE_URL + entry.image;
}

function hideBrokenImage(event) {
  event.currentTarget.hidden = true;
}

function formatPrice({ amount, currency }) {
  return new Intl.NumberFormat(locale.value, { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);
}

function formatDate(value) {
  const normalized = String(value || '').trim();
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/u.test(normalized) ? `${normalized}T00:00:00Z` : normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function sourceLabel(source) {
  const name = String(source?.name || '').toLowerCase();
  if (name.includes('starfolio') || name.includes('official shop')) return t('merch.sourceStarfolio');
  if (name.includes('amnibus')) return t('merch.sourceAmnibus');
  if (name.includes('official store us') || name.includes('us official store')) return t('merch.sourceUsStore');
  if (name.includes('요스타') || name.includes('yostar korea') || name.includes('cafe24')) return t('merch.sourceKrStore');
  if (name.includes('明日方舟繁中官方公告') || name.includes('繁體中文官方公告') || name.includes('繁体中文官方公告') || name.includes('traditional chinese official announcement') || name.includes('繁体字版公式お知らせ') || name.includes('번체판 공식 공지')) return t('merch.sourceTwOfficial');
  if (name.includes('原始公告') || name.includes('原文のお知らせ') || name.includes('original announcement') || name.includes('원문 공지')) return t('merch.sourceAnnouncement');
  if (name.includes('原始圖片來源') || name.includes('原画像') || name.includes('image source') || name.includes('원본 이미지')) return t('merch.sourceImage');
  return source?.name || t('merch.source');
}

function resetFilters() {
  selectedMarket.value = 'all';
  selectedCategory.value = 'allCategories';
  selectedCharacter.value = 'allCharacters';
  selectedSeries.value = 'allSeries';
  characterSearch.value = '';
  seriesSearch.value = '';
  query.value = '';
}

function chooseFilter(event, kind, value) {
  if (kind === 'character') selectedCharacter.value = value;
  else selectedSeries.value = value;
  event.currentTarget.closest('details').open = false;
}

function selectExhibit(entry) {
  selectedExhibitId.value = entry.id;
}

function moveStrip(direction) {
  stripStart.value = Math.max(0, Math.min(stripStart.value + direction * stripSize, Math.max(0, visibleEntries.value.length - stripSize)));
}

</script>

<style scoped>
.merch-page {
  --ink: #e6edf0;
  --muted: #829da8;
  --cyan: #66c8d7;
  --gold: #c4a46a;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: .7rem;
  width: min(calc(100% - 2.5rem), 1500px);
  flex: 1;
  height: auto;
  min-height: 0;
  max-width: 1500px;
  padding: 0;
  margin: .8rem auto 0;
  color: var(--ink);
  isolation: isolate;
}
.merch-page::before {
  position: absolute;
  z-index: -1;
  inset: -.8rem -5vw;
  content: '';
  pointer-events: none;
  background: linear-gradient(rgba(102,200,215,.025) 1px,transparent 1px),
    linear-gradient(90deg,rgba(102,200,215,.025) 1px,transparent 1px),
    radial-gradient(circle at 45% 42%,rgba(55,120,136,.13),transparent 52%),#080f14;
  background-size: 48px 48px,48px 48px,auto,auto;
}
.merch-exhibition-header {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex: none;
  min-height: 44px;
  width: 100%;
  padding: 0;
  position: static;
  text-align: left;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.merch-page-title { margin: 0; color: var(--ink); font-size: 1.35rem; font-weight: 600; letter-spacing: 0; line-height: 1.3; white-space: nowrap; transform: none; }
.merch-header-tools { display: flex; gap: .6rem; width: min(42%,450px); }
.merch-header-tools input, .merch-filter-panel select, .merch-filter-options input {
  min-width: 0;
  height: 40px;
  padding: .5rem .8rem;
  border: 1px solid rgba(102,200,215,.43);
  border-radius: 3px;
  color: var(--ink);
  background: #0d1d26;
  font: inherit;
}
.merch-header-tools input { flex: 1; }
.merch-header-tools input::placeholder { color: var(--muted); }
.merch-filter-toggle, .merch-filter-panel button, .merch-empty button {
  padding: .5rem .9rem;
  border: 1px solid var(--gold);
  border-radius: 3px;
  color: #e4cc99;
  background: rgba(196,164,106,.08);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.merch-filter-panel {
  position: absolute;
  z-index: 5;
  top: 51px;
  right: 0;
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr)) auto;
  gap: .5rem;
  width: min(100%,680px);
  padding: .7rem;
  border: 1px solid rgba(102,200,215,.45);
  background: #0d1d26;
  box-shadow: 0 14px 30px rgba(0,0,0,.3);
}
.merch-filter-picker { position: relative; min-width: 0; }
.merch-filter-picker summary {
  height: 40px;
  overflow: hidden;
  padding: .55rem 1.5rem .55rem .7rem;
  border: 1px solid rgba(102,200,215,.43);
  border-radius: 3px;
  color: var(--ink);
  background: #0d1d26;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  list-style: none;
}
.merch-filter-picker summary::-webkit-details-marker { display: none; }
.merch-filter-picker summary::after { position: absolute; right: .65rem; content: '⌄'; }
.merch-filter-options {
  position: absolute;
  z-index: 10;
  top: calc(100% + 2px);
  left: 0;
  display: flex;
  flex-direction: column;
  width: max(100%, 180px);
  max-width: min(260px, 80vw);
  max-height: min(290px, calc(100dvh - 280px));
  padding: .35rem;
  border: 1px solid rgba(102,200,215,.55);
  background: #0b2029;
  box-shadow: 0 12px 24px rgba(0,0,0,.3);
}
.merch-filter-options input { flex: none; width: 100%; height: 34px; margin-bottom: .3rem; }
.merch-filter-options-list { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.merch-filter-options-list button {
  display: block;
  width: 100%;
  padding: .4rem .5rem;
  border: 0;
  color: var(--ink);
  background: transparent;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.merch-filter-options-list button:hover, .merch-filter-options-list button:focus-visible { background: #224451; }
.merch-market-tabs {
  display: flex;
  gap: .4rem;
  flex: none;
  min-height: 40px;
  overflow-x: auto;
  border-bottom: 1px solid rgba(102,200,215,.32);
}
.merch-market-tabs button {
  min-width: 76px;
  padding: .5rem .8rem;
  border: 1px solid transparent;
  border-bottom: 0;
  color: var(--muted);
  background: transparent;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.merch-market-tabs button.is-active {
  border-color: var(--gold);
  color: #f2dfb6;
  background: rgba(196,164,106,.13);
}
.merch-stage {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(102,200,215,.46);
  background: #0d1d26;
}
.merch-stage-main {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: .7rem;
}
.merch-stage-heading {
  display: flex;
  align-items: center;
  flex: none;
  min-height: 24px;
  padding: 0 .2rem .4rem;
  color: var(--muted);
  font-size: .75rem;
}
.merch-exhibit {
  display: grid;
  grid-template-columns: minmax(0,55fr) minmax(0,45fr);
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(102,200,215,.3);
}
.merch-exhibit-image {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: radial-gradient(circle at center,rgba(102,200,215,.18),transparent 55%),#122b35;
}
.merch-exhibit-image::before {
  position: absolute;
  inset: 14px;
  content: '';
  pointer-events: none;
  border: 1px solid rgba(102,200,215,.14);
}
.merch-exhibit-image img {
  position: absolute;
  z-index: 1;
  inset: 7%;
  width: 86%;
  height: 86%;
  min-width: 0;
  min-height: 0;
  object-fit: contain;
  filter: drop-shadow(0 12px 18px rgba(0,0,0,.26));
}
.merch-exhibit-image i { position: absolute; color: rgba(102,200,215,.3); font-size: 3.5rem; }
.merch-exhibit-glow { position: absolute; width: 45%; height: 16%; border-radius: 50%; background: rgba(102,200,215,.15); filter: blur(25px); transform: translateY(120px); }
.merch-exhibit-stamp, .merch-exhibit-index {
  position: absolute;
  z-index: 2;
  color: var(--gold);
  font-size: .72rem;
}
.merch-exhibit-stamp { top: 1.4rem; left: 1.4rem; padding: .3rem .5rem; border: 1px solid var(--gold); background: #0d1d26; }
.merch-exhibit-index { right: 1.4rem; bottom: 1.4rem; color: var(--muted); }
.merch-exhibit-copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: clamp(.9rem,2.2vw,2rem);
  border-left: 1px solid rgba(102,200,215,.25);
}
.merch-exhibit-type { display: flex; flex-wrap: wrap; gap: .35rem .8rem; color: var(--muted); font-size: .78rem; }
.merch-exhibit-type span:first-child { color: var(--gold); }
.merch-exhibit-copy h2 { margin: .6rem 0 .4rem; font-size: clamp(1.3rem,2.3vw,2.25rem); font-weight: 500; line-height: 1.25; overflow-wrap: anywhere; }
.merch-exhibit-characters { margin: 0 0 .55rem; color: #c6d6da; font-size: .9rem; }
.merch-exhibit-date { display: flex; align-items: center; gap: .4rem; margin: 0; color: var(--cyan); font-size: .8rem; }
.merch-exhibit-rule { height: 1px; margin: .8rem 0; background: rgba(102,200,215,.25); }
.merch-exhibit-caption { display: -webkit-box; overflow: hidden; margin: 0; color: var(--muted); font-size: .84rem; line-height: 1.5; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.merch-facts { margin: .8rem 0 0; font-size: .82rem; }
.merch-facts div { display: grid; grid-template-columns: 5rem 1fr; gap: .5rem; padding: .34rem 0; border-bottom: 1px solid rgba(102,200,215,.16); }
.merch-facts dt { color: var(--muted); }
.merch-facts dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
.merch-exhibit-actions { display: flex; margin-top: .9rem; }
.merch-exhibit-source { padding: .5rem .8rem; border: 1px solid var(--gold); color: #e4cc99; background: rgba(196,164,106,.08); font-size: .82rem; text-decoration: none; }
.merch-strip-navigation { display: flex; align-items: center; gap: .35rem; flex: 0 0 86px; min-width: 0; margin-top: .65rem; }
.merch-strip-arrow { flex: 0 0 30px; height: 60px; border: 1px solid rgba(102,200,215,.3); color: var(--ink); background: #122b35; font-size: 1.5rem; cursor: pointer; }
.merch-strip-arrow:disabled { opacity: .35; cursor: default; }
.merch-exhibit-strip {
  display: flex;
  flex: 1;
  gap: .55rem;
  min-width: 0;
  min-height: 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: .15rem 0 .55rem;
  scrollbar-width: thin;
  scrollbar-color: #41626b transparent;
}
.merch-strip-item {
  display: grid;
  grid-template-columns: 56px minmax(0,1fr);
  align-items: center;
  gap: .55rem;
  flex: 0 0 200px;
  height: 69px;
  padding: .35rem;
  border: 1px solid rgba(102,200,215,.35);
  color: var(--ink);
  background: #122b35;
  text-align: left;
  cursor: pointer;
}
.merch-strip-item:hover, .merch-strip-item.is-selected { border-color: var(--gold); background: #1b3840; }
.merch-strip-image { display: grid; width: 56px; height: 56px; place-items: center; overflow: hidden; background: #0d1d26; }
.merch-strip-image img { width: 100%; height: 100%; object-fit: contain; }
.merch-strip-copy { display: grid; min-width: 0; gap: .25rem; }
.merch-strip-copy small { color: var(--cyan); font-size: .7rem; }
.merch-strip-copy strong { overflow: hidden; font-size: .75rem; font-weight: 500; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.merch-empty { display: grid; flex: 1; place-content: center; gap: .5rem; text-align: center; }
.merch-load-error { position: absolute; right: 0; bottom: 0; margin: 0; color: #f4a5a5; font-size: .75rem; }
.merch-page :focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
@media (min-width: 1400px) {
  .merch-page-title { font-size: clamp(1.45rem,1.5vw,1.9rem); }
}
@media (max-width: 700px) {
  .merch-page { width: calc(100% - 1rem); margin-top: .5rem; gap: .45rem; }
  .merch-exhibition-header { flex-wrap: wrap; gap: .4rem; }
  .merch-page-title { font-size: 1.2rem; }
  .merch-header-tools { width: 100%; }
  .merch-header-tools input { height: 36px; }
  .merch-filter-panel { top: 88px; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .merch-filter-panel button { grid-column: 1 / -1; }
  .merch-market-tabs { min-height: 35px; }
  .merch-market-tabs button { min-width: 62px; padding: .35rem .55rem; font-size: .8rem; }
  .merch-stage-main { padding: .45rem; }
  .merch-exhibit { display: flex; flex-direction: column; }
  .merch-exhibit-image { flex: 1 1 45%; min-height: 0; }
  .merch-exhibit-copy { flex: 1 1 55%; padding: .7rem; border-top: 1px solid rgba(102,200,215,.25); border-left: 0; }
  .merch-exhibit-copy h2 { margin: .3rem 0; font-size: 1.1rem; }
  .merch-exhibit-rule { margin: .4rem 0; }
  .merch-exhibit-caption { font-size: .72rem; }
  .merch-facts { margin-top: .4rem; font-size: .72rem; }
  .merch-facts div { padding: .2rem 0; }
  .merch-strip-navigation { flex-basis: 74px; margin-top: .4rem; }
  .merch-strip-arrow { flex-basis: 22px; padding: 0; }
  .merch-strip-item { flex-basis: 166px; height: 58px; }
  .merch-strip-image { width: 48px; height: 48px; }
}
@media (max-height: 720px) {
  .merch-page { flex: none; height: auto; min-height: 460px; margin-bottom: 1rem; }
  .merch-stage { flex: none; height: 420px; }
  .merch-exhibit-copy { justify-content: flex-start; }
}
</style>
