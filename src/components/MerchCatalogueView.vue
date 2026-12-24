<template>
  <main class="merch-page">
    <header class="merch-hero">
      <div class="merch-intro">
        <h1>{{ t('merch.title') }}</h1>
        <p>{{ t('merch.intro') }}</p>
      </div>
      <button class="merch-feature" type="button" @click="showFeatured">
        <img :src="imageUrl(featuredDisplay)" alt="" @error="hideBrokenImage" />
        <span class="merch-feature-text">
          <small>{{ t('merch.featured') }} · {{ t('merch.TW') }}</small>
          <strong :lang="locale">{{ featuredDisplay.title }}</strong>
          <span aria-hidden="true">↗</span>
        </span>
      </button>
    </header>

    <section class="merch-list" :aria-label="t('merch.markets')">
      <div class="merch-markets" role="group" :aria-label="t('merch.markets')">
        <button
          v-for="market in markets"
          :key="market"
          type="button"
          :aria-pressed="selectedMarket === market"
          @click="selectedMarket = market"
        >
          {{ t('merch.' + market) }}
        </button>
      </div>
      <div class="merch-tools">
        <input
          v-model.trim="query"
          type="search"
          :placeholder="t('merch.search')"
          :aria-label="t('merch.search')"
        />
        <select v-model="selectedCategory" :aria-label="t('merch.categories')">
          <option v-for="category in categories" :key="category" :value="category">
            {{ t('merch.' + category) }}
          </option>
        </select>
        <select v-model="selectedCharacter" :aria-label="t('merch.characters')">
          <option value="allCharacters">{{ t('merch.allCharacters') }}</option>
          <option v-for="character in characterOptions" :key="character" :value="character">
            {{ character }}
          </option>
        </select>
        <select v-model="selectedSeries" :aria-label="t('merch.series')">
          <option value="allSeries">{{ t('merch.allSeries') }}</option>
          <option v-for="series in seriesOptions" :key="series" :value="series">
            {{ series }}
          </option>
        </select>
        <span class="merch-sort-note">{{ t('merch.sortByTime') }}</span>
        <p aria-live="polite">
          {{ isLoading ? t('merch.loading') : t('merch.results', { count: visibleEntries.length }) }}
        </p>
      </div>

      <div v-if="visibleEntries.length" class="merch-grid">
        <article v-for="entry in pagedEntries" :id="'merch-' + entry.id" :key="entry.id" class="merch-card" tabindex="-1">
          <div class="merch-cover">
            <i :class="icons[entry.category]" aria-hidden="true"></i>
            <img v-if="entry.image" :src="imageUrl(entry)" alt="" loading="lazy" @error="hideBrokenImage" />
            <span>{{ t('merch.' + entry.market) }}</span>
          </div>
          <div class="merch-card-body">
            <span
              v-if="entry.description"
              class="merch-info-button"
              role="img"
              tabindex="0"
              :title="entry.description"
              :aria-label="entry.description"
            >
              <i class="fas fa-info-circle" aria-hidden="true"></i>
            </span>
            <p class="merch-meta">
              <span>{{ t('merch.' + entry.category) }}</span>
              <span :lang="locale" :title="entry.brand">{{ entry.brand }}</span>
            </p>
            <h2 :lang="locale" :title="entry.title">{{ entry.title }}</h2>
            <p class="merch-offer">
              <span v-if="entry.price">
                <small v-if="entry.price.kind === 'addOn'">{{ t('merch.addOn') }}</small>
                <strong>{{ formatPrice(entry.price) }}</strong>
              </span>
              <span v-if="entry.startsOn" class="merch-date">
                <time :datetime="entry.startsOn">{{ formatDate(entry.startsOn) }}</time>
                <template v-if="entry.endsOn">
                  <span aria-hidden="true"> – </span><time :datetime="entry.endsOn">{{ formatDate(entry.endsOn) }}</time>
                </template>
              </span>
            </p>
            <div class="merch-card-details">
              <ul class="merch-sources">
                <li v-for="source in entry.sources" :key="source.url">
                  <a class="merch-source-link" :href="source.url" target="_blank" rel="noopener noreferrer">
                    {{ t('merch.source') }} · {{ sourceLabel(source) }} <span aria-hidden="true">↗</span>
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </article>
      </div>

      <nav v-if="pageCount > 1" class="merch-pagination" :aria-label="t('merch.results')">
        <button type="button" :disabled="currentPage === 1" @click="currentPage -= 1">{{ t('merch.previous') }}</button>
        <span>{{ t('merch.page', { current: currentPage, total: pageCount }) }}</span>
        <button type="button" :disabled="currentPage === pageCount" @click="currentPage += 1">{{ t('merch.next') }}</button>
      </nav>

      <div v-if="!visibleEntries.length" class="merch-empty">
        <p>{{ t('merch.empty') }}</p>
        <button type="button" @click="resetFilters">{{ t('merch.reset') }}</button>
      </div>
      <p v-if="loadError" class="merch-load-error">{{ loadError }}</p>
      <p class="merch-note">{{ t('merch.priceNote') }}</p>
    </section>
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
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
const featured = merchCatalogue.find((entry) => entry.id === 'tw-ippudo');
const entries = shallowRef(classifyMerchEntries(merchCatalogue));
const isLoading = ref(true);
const loadError = ref('');
const selectedMarket = ref('all');
const selectedCategory = ref('allCategories');
const selectedCharacter = ref('allCharacters');
const selectedSeries = ref('allSeries');
const query = ref('');
const currentPage = ref(1);
const localizedTexts = ref({});
let translationRequest = 0;
const pageSize = 48;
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

const pageCount = computed(() => Math.max(1, Math.ceil(visibleEntries.value.length / pageSize)));
const pagedEntries = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return visibleEntries.value.slice(start, start + pageSize).map((entry) => ({
    ...entry,
    title: localizedTexts.value[entry.id]?.title || entry.title,
    brand: localizedTexts.value[entry.id]?.brand || entry.brand,
    description: localizedTexts.value[entry.id]?.description || entry.description,
  }));
});

const featuredDisplay = computed(() => ({
  ...featured,
  title: localizedTexts.value[featured.id]?.title || featured.title,
  brand: localizedTexts.value[featured.id]?.brand || featured.brand,
  description: localizedTexts.value[featured.id]?.description || featured.description,
}));

watch([selectedMarket, selectedCategory, selectedCharacter, selectedSeries, query], () => {
  currentPage.value = 1;
});

watch([visibleEntries, locale, currentPage], async ([nextVisibleEntries, nextLocale]) => {
  const request = ++translationRequest;
  const start = (currentPage.value - 1) * pageSize;
  const nextEntries = nextVisibleEntries.slice(start, start + pageSize);
  const translationEntries = nextEntries.some((entry) => entry.id === featured.id)
    ? nextEntries
    : [...nextEntries, featured];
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
});

function imageUrl(entry) {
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
  if (name.includes('原始公告') || name.includes('原文のお知らせ') || name.includes('original announcement') || name.includes('원문 공지')) return t('merch.sourceAnnouncement');
  if (name.includes('原始圖片來源') || name.includes('原画像') || name.includes('image source') || name.includes('원본 이미지')) return t('merch.sourceImage');
  return source?.name || t('merch.source');
}

function resetFilters() {
  selectedMarket.value = 'all';
  selectedCategory.value = 'allCategories';
  selectedCharacter.value = 'allCharacters';
  selectedSeries.value = 'allSeries';
  query.value = '';
}

async function showFeatured() {
  resetFilters();
  selectedMarket.value = featured.market;
  await nextTick();
  const card = document.getElementById('merch-' + featured.id);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'start' });
}
</script>

<style scoped>
.merch-page {
  --merch-ink: #eff0e8;
  --merch-muted: #afbcb6;
  --merch-accent: #e3bd76;
  --merch-line: #3a4843;
  width: min(100% - 2.5rem, 1240px);
  margin: clamp(0.75rem, 2vw, 1.5rem) auto 4rem;
  padding: 0;
  color: var(--merch-ink);
}

.merch-hero {
  position: static;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 0 16px;
  border: 0;
  background: transparent;
  text-align: start;
  box-shadow: none;
}

.merch-intro { min-width: 0; flex: 1; }

.merch-intro h1 {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.4;
  color: var(--text-color, var(--merch-ink));
}

.merch-intro p {
  margin: 5px 0 0;
  color: var(--merch-muted);
  font-size: 0.75rem;
  line-height: 1.5;
}

.merch-feature {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  align-items: center;
  width: min(100%, 350px);
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--merch-line);
  border-radius: 4px;
  color: var(--merch-ink);
  text-align: start;
  background: #35453e;
}

.merch-feature img {
  width: 100%;
  height: 64px;
  object-fit: cover;
  object-position: center 37%;
}

.merch-feature-text {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.15rem 0.6rem;
  padding: 0.4rem 0.7rem;
}

.merch-feature-text small { grid-column: 1 / -1; color: var(--merch-accent); font-size: 0.72rem; }
.merch-feature-text strong { font-size: 0.95rem; overflow-wrap: anywhere; }
.merch-feature-text span { align-self: center; font-size: 1rem; }
.merch-feature img[hidden] + .merch-feature-text { grid-column: 1 / -1; }
.merch-list { margin-top: 0; }
.merch-markets, .merch-tools { display: flex; flex-wrap: wrap; gap: 0.65rem; }
.merch-tools { align-items: center; margin: 1rem 0 1.4rem; }
.merch-tools p { margin: 0 0 0 auto; color: var(--merch-muted); font-size: 0.875rem; }
.merch-sort-note { color: var(--merch-muted); font-size: 0.8rem; }

.merch-markets button,
.merch-empty button,
.merch-tools input,
.merch-tools select {
  min-height: 44px;
  padding: 0.55rem 0.8rem;
  font: inherit;
  color: var(--merch-ink);
  border: 1px solid var(--merch-line);
  border-radius: 4px;
  background: #182321;
}

.merch-markets button[aria-pressed='true'] { color: #202219; background: var(--merch-accent); border-color: var(--merch-accent); }
.merch-tools input { flex: 1 1 15rem; max-width: 26rem; min-width: 0; }
.merch-tools input::placeholder { color: var(--merch-muted); }
.merch-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 235px), 1fr)); gap: 1rem; align-items: start; }
.merch-card { min-width: 0; overflow: hidden; scroll-margin-top: 8rem; background: #182321; border: 1px solid var(--merch-line); border-radius: 5px; }

.merch-cover {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  color: #93a39a;
  background: #26342f;
}

.merch-cover i { font-size: 2rem; }
.merch-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #24312d; }
.merch-cover span { position: absolute; top: 0.65rem; left: 0.65rem; padding: 0.2rem 0.5rem; color: #eff0e8; background: #14201c; border-radius: 3px; font-size: 0.75rem; }
.merch-card-body { position: relative; padding: 1rem; }
.merch-meta, .merch-card h2 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  min-block-size: 2lh;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.merch-meta, .merch-card h2 { padding-inline-end: 1.6rem; }
.merch-info-button { position: absolute; top: 0.7rem; right: 0.7rem; z-index: 1; display: grid; width: 1.35rem; height: 1.35rem; place-items: center; color: var(--merch-muted); font-size: 0.9rem; cursor: help; }
.merch-info-button:hover, .merch-info-button:focus-visible { color: var(--merch-accent); }
.merch-meta { margin: 0; font-size: 0.8rem; line-height: 1.35; color: var(--merch-muted); }
.merch-meta span:first-child { margin-inline-end: 0.5rem; color: var(--merch-accent); }
.merch-card h2 { margin: 0.35rem 0; font-size: 1.02rem; line-height: 1.35; }
.merch-offer { display: grid; align-content: start; gap: 0.25rem; min-block-size: 3.25rem; margin: 0.45rem 0; line-height: 1.3; }
.merch-offer small { margin-inline-end: 0.35rem; color: var(--merch-muted); }
.merch-date { font-size: 0.8rem; color: var(--merch-muted); }
.merch-date time { white-space: nowrap; }
.merch-card-details { margin-top: 0.55rem; padding-top: 0.5rem; border-top: 1px solid var(--merch-line); }
.merch-sources { display: flex; justify-content: flex-end; gap: 0.45rem; padding: 0; margin: 0.3rem 0 0; list-style: none; }
.merch-sources li { min-width: 0; }
.merch-source-link { display: block; max-width: 100%; overflow: hidden; color: var(--merch-accent); font-size: 0.65rem; line-height: 1.25; text-align: end; text-overflow: ellipsis; white-space: nowrap; }
.merch-empty { padding: 2rem 1rem; text-align: center; border: 1px solid var(--merch-line); background: #182321; }
.merch-pagination { display: flex; align-items: center; justify-content: center; gap: 0.9rem; margin: 1.5rem 0; color: var(--merch-muted); }
.merch-pagination button { min-height: 40px; padding: 0.45rem 0.8rem; font: inherit; color: var(--merch-ink); border: 1px solid var(--merch-line); border-radius: 4px; background: #182321; cursor: pointer; }
.merch-pagination button:disabled { cursor: not-allowed; opacity: 0.45; }
.merch-load-error { color: #f4a5a5; font-size: 0.85rem; }
.merch-note { color: var(--merch-muted); font-size: 0.85rem; }
.merch-page :focus-visible { outline: 2px solid var(--merch-accent); outline-offset: 2px; }

@media (max-width: 650px) {
  .merch-page { width: calc(100% - 1.5rem); }
  .merch-hero { flex-direction: column; align-items: stretch; gap: 10px; }
  .merch-feature { width: 100%; grid-template-columns: 82px minmax(0, 1fr); }
  .merch-feature img { height: 52px; }
  .merch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
  .merch-card-body { padding: 0.7rem; }
  .merch-offer { min-block-size: 5rem; }
}

@media (max-width: 350px) {
  .merch-grid { grid-template-columns: 1fr; }
}
</style>
