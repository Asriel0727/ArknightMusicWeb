<template>
  <main class="activity-page">
    <header class="activity-header">
      <div>
        <span class="archive-kicker">EVENT / TICKET ARCHIVE</span>
        <h1>{{ ticketCopy.title }}</h1>
        <p>{{ ticketCopy.subtitle }}</p>
      </div>
      <div class="activity-controls">
        <label class="search-control">
          <span>{{ copy.search }}</span>
          <input v-model="searchQuery" type="search" :placeholder="copy.searchPlaceholder">
        </label>
        <label class="server-control">
          <span>{{ copy.server }}</span>
          <select v-model="server">
            <option value="tw">{{ copy.tw }}</option>
            <option value="global">{{ copy.global }}</option>
            <option value="cn">{{ copy.cn }}</option>
          </select>
        </label>
        <label class="scope-control">
          <span>{{ copy.scope }}</span>
          <select v-model="activityScope">
            <option value="major">{{ copy.majorOnly }}</option>
            <option value="all">{{ copy.allActivities }}</option>
          </select>
        </label>
        <label v-if="server !== 'cn'" class="future-toggle">
          <input v-model="showFuture" type="checkbox">
          <span>{{ copy.showFuture }}</span>
        </label>
        <label v-if="showFuture && server !== 'cn'" class="scope-control">
          <span>{{ copy.futureCount }}</span>
          <select v-model.number="futureLimit">
            <option v-for="count in 5" :key="count" :value="count">{{ count }}</option>
          </select>
        </label>
      </div>
    </header>

    <div v-if="loading" class="state"><span class="spinner"></span>{{ copy.loading }}</div>
    <div v-else-if="error" class="state error"><i class="fas fa-triangle-exclamation"></i>{{ error }}</div>
    <div v-else-if="!displayedActivities.length" class="state"><i class="fas fa-calendar-xmark"></i>{{ copy.empty }}</div>
    <ActivityTimeline v-else :items="timelineActivities" :label="copy.title">
      <template #default="{ activity }">
        <ActivityTicket
          :title="localized(activity.name_i18n)" :image="activityImageUrl(activity)"
          :start="activity.window.start_at" :end="activity.window.end_at"
          :serial="ticketSerial(activity)" :classification="activityClassificationLabel(activity)"
          :open-label="ticketCopy.open" :class="{ 'ticket-in-flight': selectedActivity?.window.id === activity.window.id }"
          @open="openActivity(activity, $event)" @image-error="markImageFailed"
        />
      </template>
    </ActivityTimeline>
    <section v-if="showFuture && server !== 'cn' && !loading && !error" class="future-section">
      <header class="future-header">
        <h2>{{ copy.futureTitle }}</h2>
        <p>{{ copy.futureSubtitle }}</p>
      </header>
      <p v-if="!displayedFutureActivities.length" class="future-empty"><i class="fas fa-calendar-xmark"></i>{{ copy.noFuture }}</p>
      <ActivityTimeline v-else :items="displayedFutureActivities" :label="copy.futureTitle" preview>
        <template #default="{ activity }">
          <ActivityTicket
            :title="localized(activity.name_i18n)" :image="activityImageUrl(activity)"
            :start="activity.window.start_at" :end="activity.window.end_at"
            :serial="ticketSerial(activity)" :classification="activityClassificationLabel(activity)"
            :open-label="ticketCopy.open" :preview-label="copy.futureBadge"
            :class="{ 'ticket-in-flight': selectedActivity?.window.id === activity.window.id }"
            @open="openActivity(activity, $event, true)" @image-error="markImageFailed"
          />
        </template>
      </ActivityTimeline>
    </section>
    <p v-if="isStale" class="stale-note"><i class="fas fa-circle-info"></i>{{ copy.stale }}</p>

    <ActivityTicketDialog v-if="selectedActivity" :key="selectedActivity.window.id" ref="ticketDialog"
      :title="localized(selectedActivity.name_i18n)" :serial="ticketSerial(selectedActivity)" :origin="ticketOrigin"
      :back-label="copy.recruitmentPools" :close-label="activityDetailCopy.close" @closed="closeActivity">
      <template #front>
        <ActivityTicket :interactive="false" :title="localized(selectedActivity.name_i18n)" :image="activityImageUrl(selectedActivity)"
          :start="selectedActivity.window.start_at" :end="selectedActivity.window.end_at" :serial="ticketSerial(selectedActivity)"
          :classification="activityClassificationLabel(selectedActivity)" :preview-label="selectedPreview ? copy.futureBadge : undefined"
          :open-label="ticketCopy.open" @image-error="markImageFailed" />
      </template>
      <section class="activity-pools">
        <nav v-if="selectedActivity.recruitment_pools?.length > 1" class="pool-editions" :aria-label="copy.recruitmentPools">
          <button v-for="(pool, index) in selectedActivity.recruitment_pools" :key="pool.id" type="button"
            :aria-pressed="activePoolIndex === index" :title="localizedPoolName(pool)" @click="activePoolIndex = index">
            <span class="edition-number">{{ String(index + 1).padStart(2, '0') }}</span>{{ localizedPoolName(pool) }}
          </button>
        </nav>
        <template v-if="selectedActivity.recruitment_pools?.length">
          <ActivityPoolShowcase v-for="pool in selectedActivity.recruitment_pools.slice(activePoolIndex, activePoolIndex + 1)" :key="pool.id"
            :name="localizedPoolName(pool)" :kind="poolTypeLabel(pool.kind)" :image="poolImageUrl(pool)"
            :period="pool.start_at || pool.start_date ? poolTimeRange(pool) : ''" :period-label="poolTimingCopy.period" :operators="poolShowcaseOperators(pool)"
            :drag-label="ticketCopy.dragOperators"
            @image-error="markPoolImageFailed" @view-operator="viewOperator" />
        </template>
        <div v-else-if="selectedActivity.expects_recruitment_pool === false" class="ticket-pool-empty">
          <i class="fas fa-ticket" aria-hidden="true"></i>
          <p>{{ selectedActivity.expects_recruitment_pool === false
            ? activityDetailCopy.noPoolForActivity
            : activityDetailCopy.noPoolData }}</p>
        </div>
      </section>
    </ActivityTicketDialog>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import ActivityTimeline from './ActivityTimeline.vue';
import ActivityTicket from './ActivityTicket.vue';
import ActivityTicketDialog from './ActivityTicketDialog.vue';
import ActivityPoolShowcase from './ActivityPoolShowcase.vue';
import { getActivityClassification } from '../data/activityCatalog.js';
import { fetchActivities } from '../services/activityApi.js';
import { getLocalActivityImageSource, getLocalActivityImageUrl, loadActivityAssetManifest } from '../services/activityAssetManifest.js';
import { getCharacterAvatarUrls, getCharacterPortraitUrls, getProxyImageUrl } from '../services/api.js';
import { getLocalOperatorAvatarUrl, loadOperatorAssetManifest } from '../services/operatorAssetManifest.js';
import { normalizeChineseMusicText } from '../utils/s2tApiText.js';

const emit = defineEmits(['view-character']);
const { locale } = useI18n();
const server = ref(locale.value === 'zh-TW' ? 'tw' : locale.value === 'zh-CN' ? 'cn' : 'global');
const activityScope = ref('major');
const searchQuery = ref('');
const showFuture = ref(false);
const futureLimit = ref(5);
const activities = ref([]);
const futureActivities = ref([]);
const loading = ref(true);
const error = ref('');
const isStale = ref(false);
const failedImageUrls = ref(new Set());
const failedPoolImageUrls = ref(new Set());
const failedOperatorImageIndexes = ref(new Map());
const selectedActivity = ref(null);
const ticketOrigin = shallowRef(null);
const ticketDialog = ref(null);
const selectedPreview = ref(false);
const activePoolIndex = ref(0);
const cnOperatorNames = ref(new Map());

// Historic PRTS and Wiki records whose titles are translations rather than
// spelling variants. Keep these explicit aliases narrow to avoid hiding
// unrelated activities that merely share a banner or a release window.
const ACTIVITY_DISPLAY_GROUP_OVERRIDES = {
  'wiki-medjehtiqedti-bound': 'medjehtiqedti-bound-2026',
  'prts-17xyioi': 'medjehtiqedti-bound-2026',
  'wiki-sui-s-garden-of-grotesqueries-mission-event': 'sui-garden-mission-2026',
  'prts-1gtn4va': 'sui-garden-mission-2026',
  'wiki-such-is-the-joy-of-our-reunion-rerun': 'such-is-the-joy-rerun-2026',
  'prts-hj2yk2': 'such-is-the-joy-rerun-2026',
  'prts-h3okge': 'act-or-die-2025',
  'wiki-act-or-die': 'act-or-die-2025',
  'prts-r2bmlv': 'integrated-lookback-back-to-castle-2025',
  'wiki-integrated-lookback-back-to-castle': 'integrated-lookback-back-to-castle-2025',
  'prts-ytniih': 'paddles-up-login-event-2025',
  'wiki-paddles-up-login-event': 'paddles-up-login-event-2025',
  'prts-1fvqqe1': 'contingency-contract-2019',
  'wiki-contingency-contract-event': 'contingency-contract-2019',
};
// Keep the display correct while an already-synced API record waits for the
// Worker to refresh its normalized type.
const ACTIVITY_TYPE_OVERRIDES = {
  'wiki-medjehtiqedti-bound': 'side_story',
  'wiki-sui-s-garden-of-grotesqueries-mission-event': 'campaign',
};
const TEXT = {
  'zh-TW': { title: '活動', subtitle: '查看各伺服器的活動檔期與對應卡池。', server: '伺服器', scope: '顯示範圍', majorOnly: '故事活動', allActivities: '全部活動', showFuture: '顯示未來視', futureCount: '顯示筆數', futureTitle: '未來視（陸服參考）', futureSubtitle: '以下為陸服已公布、尚未在目前伺服器開始的活動。', futureBadge: '陸服未來活動', noFuture: '目前沒有可參考的未來活動。', search: '搜尋活動', searchPlaceholder: '例如：危機合約', tw: '繁中服', global: '國際服', cn: '陸服', loading: '正在載入活動資料…', empty: '目前沒有符合條件的活動。', error: '無法載入活動資料，請稍後再試。', recruitmentPools: '對應卡池', stale: '目前顯示上次成功取得的快取資料。', pools: { standard: '標準尋訪', kernel: '中堅尋訪', limited: '限定尋訪', event: '活動尋訪' } },
  'zh-CN': { title: '活动', subtitle: '查看各服务器的活动档期与对应卡池。', server: '服务器', scope: '显示范围', majorOnly: '故事活动', allActivities: '全部活动', showFuture: '显示未来视', futureCount: '显示数量', futureTitle: '未来视（国服参考）', futureSubtitle: '以下为国服已公布、尚未在当前服务器开始的活动。', futureBadge: '国服未来活动', noFuture: '目前没有可参考的未来活动。', search: '搜索活动', searchPlaceholder: '例如：危机合约', tw: '繁中服', global: '国际服', cn: '国服', loading: '正在加载活动数据…', empty: '目前没有符合条件的活动。', error: '无法加载活动数据，请稍后再试。', recruitmentPools: '对应卡池', stale: '目前显示上次成功取得的缓存数据。', pools: { standard: '标准寻访', kernel: '中坚寻访', limited: '限定寻访', event: '活动寻访' } },
  en: { title: 'Activities', subtitle: 'Browse event windows and related banners by server.', server: 'Server', scope: 'Display', majorOnly: 'Story activities', allActivities: 'All activities', showFuture: 'Show CN preview', futureCount: 'Items', futureTitle: 'CN server preview', futureSubtitle: 'Activities announced for CN that have not started on the selected server.', futureBadge: 'CN preview', noFuture: 'No future activities are available.', search: 'Search activities', searchPlaceholder: 'For example: Contingency Contract', tw: 'Traditional Chinese', global: 'Global', cn: 'CN', loading: 'Loading activities…', empty: 'No matching activities are available.', error: 'Could not load activities. Please try again later.', recruitmentPools: 'Related banners', stale: 'Showing the last successfully loaded cached data.', pools: { standard: 'Standard', kernel: 'Kernel', limited: 'Limited', event: 'Event banner' } },
};
const copy = computed(() => TEXT[locale.value] || TEXT.en);
const TICKET_TEXT = {
  'zh-TW': { title: '活動紀事', subtitle: '沿時間，翻閱泰拉的活動票根。', open: '查看票根', detail: '活動票根', dragOperators: '按住人物左右拖曳', featured: '當期 UP', weight: '權重' },
  'zh-CN': { title: '活动纪事', subtitle: '沿时间，翻阅泰拉的活动票根。', open: '查看票根', detail: '活动票根', dragOperators: '按住人物左右拖曳', featured: '当期 UP', weight: '权值' },
  en: { title: 'Event Chronicle', subtitle: 'Explore Terra, one event ticket at a time.', open: 'View ticket', detail: 'Event ticket', dragOperators: 'Drag to explore Operators', featured: 'Featured', weight: 'Weight' },
};
const ticketCopy = computed(() => TICKET_TEXT[locale.value] || TICKET_TEXT.en);
function ticketSerial(activity) {
  // A stable fragment of the real record ID, independent of filters and ordering.
  return String(activity.window?.id || activity.code || '—').slice(-6).toUpperCase();
}

const POOL_DETAIL_TEXT = {
  'zh-TW': { openPool: '查看卡池', close: '關閉卡池資料', rateUpOperators: 'UP 幹員', primaryRateUp: '主要機率提升', secondaryRateUp: '額外機率提升', limited: '限定', operatorDataPending: '資料待同步，暫時無法開啟', noOperatorData: '目前沒有可顯示的幹員資料。' },
  'zh-CN': { openPool: '查看卡池', close: '关闭卡池资料', rateUpOperators: 'UP 干员', primaryRateUp: '主要概率提升', secondaryRateUp: '额外概率提升', limited: '限定', operatorDataPending: '资料待同步，暂时无法开启', noOperatorData: '目前没有可显示的干员资料。' },
  en: { openPool: 'View banner', close: 'Close banner details', rateUpOperators: 'Rate-up Operators', primaryRateUp: 'Primary rate-up', secondaryRateUp: 'Secondary rate-up', limited: 'Limited', operatorDataPending: 'Data is pending; unavailable for now', noOperatorData: 'No Operator data is available for this banner.' },
};
const poolDetailCopy = computed(() => POOL_DETAIL_TEXT[locale.value] || POOL_DETAIL_TEXT.en);
const POOL_TIMING_TEXT = {
  'zh-TW': { period: '卡池期間', debut: '此伺服器實裝日期', plannedDebut: '預定實裝日期', unknown: '尚無確切卡池時間', dateOnly: '僅提供日期', zone: '伺服器時間' },
  'zh-CN': { period: '卡池期间', debut: '此服务器实装日期', plannedDebut: '预定实装日期', unknown: '暂无确切卡池时间', dateOnly: '仅提供日期', zone: '服务器时间' },
  en: { period: 'Banner period', debut: 'Server debut date', plannedDebut: 'Announced debut date', unknown: 'Exact banner times unavailable', dateOnly: 'Dates only', zone: 'Server time' },
};
const poolTimingCopy = computed(() => POOL_TIMING_TEXT[locale.value] || POOL_TIMING_TEXT.en);
const POOL_GROUP_TEXT = {
  'zh-TW': { current: '當期限定', legacy: '過往限定復刻', other: '其他 UP 幹員' },
  'zh-CN': { current: '当期限定', legacy: '过往限定复刻', other: '其他 UP 干员' },
  en: { current: 'Current limited', legacy: 'Previous limited reruns', other: 'Other rate-up Operators' },
};
const poolGroupCopy = computed(() => POOL_GROUP_TEXT[locale.value] || POOL_GROUP_TEXT.en);
const ACTIVITY_TYPE_TEXT = {
  'zh-TW': { main_story: '主線', story: '故事活動' },
  'zh-CN': { main_story: '主线', story: '故事活动' },
  en: { main_story: 'Main story', story: 'Story event' },
};
const ACTIVITY_DETAIL_TEXT = {
  'zh-TW': { activity: '活動詳情', openActivity: '查看活動內容', close: '關閉活動詳情', noPoolData: '這個活動目前沒有對應卡池資料。', noPoolForActivity: '本次活動沒有開啟對應卡池。' },
  'zh-CN': { activity: '活动详情', openActivity: '查看活动内容', close: '关闭活动详情', noPoolData: '这个活动目前没有对应卡池资料。', noPoolForActivity: '本次活动没有开启对应卡池。' },
  en: { activity: 'Activity details', openActivity: 'View activity', close: 'Close activity details', noPoolData: 'No related banner data is available for this activity.', noPoolForActivity: 'No event-specific banner ran with this event.' },
};
const activityDetailCopy = computed(() => ACTIVITY_DETAIL_TEXT[locale.value] || ACTIVITY_DETAIL_TEXT.en);
// 預設只顯示具有完整故事活動與對應活動卡池的正式活動。
// 危機合約、登入活動、試煉與其他短期玩法仍可在「全部活動」查看。
const MAJOR_ACTIVITY_TYPES = new Set(['side_story', 'intermezzi']);
const visibleActivities = computed(() => activities.value
  .filter((activity) => !hasYearInActivityName(activity))
  .filter(hasActivityArtwork)
  .filter(matchesSearch)
  .filter((activity) => activityScope.value === 'all' || isMajorActivity(activity)));
const displayedActivities = computed(() => toDisplayedActivities(visibleActivities.value));
// Keep the existing grouped records; only the timeline presentation is chronological.
const timelineActivities = computed(() => [...displayedActivities.value]
  .sort((left, right) => Date.parse(left.window.start_at) - Date.parse(right.window.start_at)));
const displayedFutureActivities = computed(() => {
  if (!showFuture.value || server.value === 'cn') return [];
  const cnActivitiesByCode = new Map(futureActivities.value.map((activity) => [activity.code, activity]));
  const currentProgress = [...activities.value]
    .filter((activity) => !hasYearInActivityName(activity))
    .filter(hasActivityArtwork)
    .filter((activity) => activityScope.value === 'all' || isMajorActivity(activity))
    .sort((left, right) => Date.parse(right?.window?.start_at || '') - Date.parse(left?.window?.start_at || ''))
    .map((activity) => cnActivitiesByCode.get(activity.code))
    .find(Boolean);
  const currentServerCodes = new Set(activities.value.map((activity) => activity.code));
  if (!currentProgress) return [];
  const candidates = futureActivities.value
    .filter((activity) => !hasYearInActivityName(activity))
    .filter(hasActivityArtwork)
    .filter(matchesSearch)
    .filter((activity) => activityScope.value === 'all' || isFuturePreviewActivity(activity))
    .filter((activity) => !alreadyAvailableOnCurrentServer(activity, currentServerCodes))
    .filter((activity) => Date.parse(activity?.window?.start_at || '') > Date.parse(currentProgress.window?.start_at || ''))
    .sort((left, right) => Date.parse(left?.window?.start_at || '') - Date.parse(right?.window?.start_at || ''));
  return toDisplayedActivities(candidates)
    .sort((left, right) => Date.parse(left?.window?.start_at || '') - Date.parse(right?.window?.start_at || ''))
    .slice(0, futureLimit.value);
});

function toDisplayedActivities(items) {
  const groupsByFamily = new Map();
  const groups = [];
  for (const activity of items) {
    const familyKeys = activityGroupingKeys(activity);
    const matchingGroups = [...new Set(familyKeys.flatMap((key) => groupsByFamily.get(key) || []))];
    let group = matchingGroups.find((candidate) => relatedActivityWindows(activity, candidate.activity));
    if (!group) {
      group = { activity, activities: [activity] };
      groups.push(group);
    } else {
      group.activities.push(activity);
      if (activityDisplayPriority(activity) > activityDisplayPriority(group.activity)) group.activity = activity;
    }
    for (const key of familyKeys) {
      const familyGroups = groupsByFamily.get(key) || [];
      if (!familyGroups.includes(group)) familyGroups.push(group);
      groupsByFamily.set(key, familyGroups);
    }
  }
  return groups.map(toDisplayActivity);
}

function isMajorActivity(activity) {
  const catalogClassification = activityClassification(activity);
  if (catalogClassification) return ['story', 'main_story'].includes(catalogClassification);
  return MAJOR_ACTIVITY_TYPES.has(activityType(activity));
}

function activityClassification(activity) {
  return getActivityClassification(activity)
    || (MAJOR_ACTIVITY_TYPES.has(activityType(activity)) ? 'story' : '');
}

function activityClassificationLabel(activity) {
  const classification = activityClassification(activity);
  return ACTIVITY_TYPE_TEXT[locale.value]?.[classification] || '';
}

function isFuturePreviewActivity(activity) {
  // Collaboration availability depends on regional licensing, so CN dates are
  // not a reliable preview for TW or Global.
  if (activityType(activity) === 'collaboration') return false;
  return isMajorActivity(activity);
}

function activityType(activity) {
  return ACTIVITY_TYPE_OVERRIDES[activity?.code] || activity?.type || 'other';
}

function alreadyAvailableOnCurrentServer(activity, currentServerCodes) {
  if (currentServerCodes.has(activity.code)) return true;
  const activityStart = Date.parse(activity?.window?.start_at || '');
  return futureActivities.value.some((sibling) => currentServerCodes.has(sibling.code)
    && activityFamilyKey(sibling) === activityFamilyKey(activity)
    && Math.abs(Date.parse(sibling?.window?.start_at || '') - activityStart) <= 24 * 60 * 60 * 1000);
}

function hasActivityArtwork(activity) {
  const source = getLocalActivityImageSource(activity?.code);
  return Boolean(source) && !source.startsWith('generated:');
}

function hasYearInActivityName(activity) {
  return Object.values(activity?.name_i18n || {}).some((name) => /20\d{2}/u.test(String(name || '')));
}

function searchKey(value) {
  return normalizeChineseMusicText(String(value || ''), 'zh-CN')
    .toLocaleLowerCase()
    .replace(/[\s\p{P}\p{S}_]+/gu, '');
}

function matchesSearch(activity) {
  const query = searchKey(searchQuery.value);
  if (!query) return true;
  const names = Object.values(activity?.name_i18n || {});
  return names.some((name) => searchKey(name).includes(query));
}

function localized(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '—';
  const keys = locale.value === 'zh-TW' ? ['zh-TW', 'zh_tw', 'tw', 'zh-CN', 'en']
    : locale.value === 'zh-CN' ? ['zh-CN', 'zh_cn', 'cn', 'zh-TW', 'en']
      : [locale.value, 'en', 'zh-TW', 'zh-CN'];
  const text = keys.map((key) => value[key]).find(Boolean) || Object.values(value).find(Boolean) || '—';
  const localizedText = normalizeChineseMusicText(text, locale.value);
  return ['zh-TW', 'zh-CN'].includes(locale.value)
    ? localizedText.replace(/\s*\([^()]*[A-Za-z][^()]*\)\s*/gu, ' ').trim()
    : localizedText;
}
function operatorReleaseDate(value) {
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    timeZone: server.value === 'global' ? 'Etc/GMT+7' : 'Asia/Taipei',
  }).format(new Date(value));
}
function poolTimeRange(pool) {
  if (pool.time_precision === 'second' && pool.start_at) {
    const formatter = new Intl.DateTimeFormat(locale.value, {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      timeZone: server.value === 'global' ? 'Etc/GMT+7' : 'Asia/Taipei', hourCycle: 'h23',
    });
    return `${formatter.format(new Date(pool.start_at))} — ${pool.end_at ? formatter.format(new Date(pool.end_at)) : '—'} (${poolTimingCopy.value.zone}, UTC${server.value === 'global' ? '−7' : '+8'})`;
  }
  if (pool.start_date) return `${pool.start_date} — ${pool.end_date || '—'} (${poolTimingCopy.value.dateOnly})`;
  return poolTimingCopy.value.unknown;
}
function poolTypeLabel(type) { return copy.value.pools[type] || type; }
function poolOperatorGroups(pool) {
  const operators = pool?.operators || [];
  const current = operators.filter((operator) => operator.limitedRole === 'current');
  const legacy = operators.filter((operator) => operator.limitedRole === 'legacy');
  if (!current.length && !legacy.length) return [{ key: 'all', operators }];

  const markedOperatorIds = new Set([...current, ...legacy].map((operator) => operator.id));
  const other = operators.filter((operator) => !markedOperatorIds.has(operator.id));
  return [
    ...(current.length ? [{ key: 'current', operators: current }] : []),
    ...(other.length ? [{ key: 'other', operators: other }] : []),
    ...(legacy.length ? [{ key: 'legacy', operators: legacy }] : []),
  ];
}
// Crop anchors use the full E1 canvas; effects and weapons do not define the face position.
const TICKET_PORTRAIT_FRAMING = {
  char_1052_kalts2: { x: -53, y: -39, scale: 2.7 },
  char_4228_closur: { x: -53, y: -23, scale: 1.8 },
  char_1041_angel2: { x: -50, y: -14, scale: 1.8 },
  char_1038_whitw2: { x: -50, y: -21, scale: 1.9 },
  char_1035_wisdel: { x: -53, y: -31, scale: 2.0 },
};
function poolShowcaseOperators(pool) {
  return poolOperatorGroups(pool).flatMap((group) => group.operators.map((operator) => {
    const id = resolveOperatorId(operator);
    const portraitSources = id ? getCharacterPortraitUrls(id) : [];
    // Full E1 source: https://raw.githubusercontent.com/PuppiizSunniiz/Arknight-Images/main/characters/char_1038_whitw2_1.png
    // The shared manifest's whitw2 E1 entry is a 180x360 bust, not a full E1 canvas.
    // Keep the correction local to tickets rather than changing other pages' assets.
    const ticketPortraits = id === 'char_1038_whitw2'
      ? [`${import.meta.env.BASE_URL}images/activities/operator-portraits/char_1038_whitw2_1-full.png`,
        ...portraitSources.filter((url) => /^https?:/.test(url))]
      : portraitSources;
    const portraits = ticketPortraits.map((url) => getProxyImageUrl(url));
    const avatars = operatorAvatarCandidates(operator).map((url) => getProxyImageUrl(url));
    const role = operator.limitedRole === 'current' ? poolOperatorGroupLabel('current')
      : operator.limitedRole === 'legacy' ? poolOperatorGroupLabel('legacy')
      : operator.featured === 'secondary' ? poolDetailCopy.value.secondaryRateUp : ticketCopy.value.featured;
    return {
      key: `${operatorImageKey(operator)}:${group.key}`, id, source: operator,
      name: localizedOperatorName(operator), rarity: operator.rarity,
      limited: operator.limited, limitedRole: operator.limitedRole, featured: operator.featured,
      role, framing: TICKET_PORTRAIT_FRAMING[id],
      rateWeight: operator.rate_weight, weightLabel: ticketCopy.value.weight, avatar: avatars[0] || '', images: portraits,
    };
  }));
}
function poolOperatorGroupLabel(key) { return poolGroupCopy.value[key] || ''; }
function localizedPoolName(pool) {
  const names = pool?.name_i18n || {};
  if (locale.value === 'zh-TW' && !names['zh-TW'] && !names['zh-CN']) {
    return `${localized(selectedActivity.value?.name_i18n)}・活動尋訪`;
  }
  if (locale.value === 'zh-CN' && !names['zh-CN'] && !names['zh-TW']) {
    return `${localized(selectedActivity.value?.name_i18n)}・活动寻访`;
  }
  return localized(names);
}
function localizedOperatorName(operator) {
  if (['zh-TW', 'zh-CN'].includes(locale.value)) {
    const chineseName = operator?.name_i18n?.[locale.value]
      || operator?.name_i18n?.['zh-CN']
      || operator?.name_i18n?.['zh-TW']
      || cnOperatorNames.value.get(operator?.id);
    if (chineseName) return normalizeChineseMusicText(chineseName, locale.value);
  }
  return localized(operator?.name_i18n);
}
async function loadChineseOperatorNames() {
  if (!['zh-TW', 'zh-CN'].includes(locale.value) || cnOperatorNames.value.size) return;
  try {
    const response = await fetch('https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData/master/zh_CN/gamedata/excel/character_table.json');
    if (!response.ok) return;
    const characters = await response.json();
    cnOperatorNames.value = new Map(
      Object.entries(characters).map(([id, character]) => [id, character?.name]).filter(([, name]) => name),
    );
  } catch {
    // The generated catalog still provides English as an offline fallback.
  }
}
watch(locale, loadChineseOperatorNames, { immediate: true });
function poolImageUrl(pool) {
  const localizedUrls = pool?.image_urls || {};
  const defaultUrl = String(localizedUrls.en || pool?.image_url || '');
  const inferredChineseUrl = defaultUrl.replace(
    /\/(?:EN)(?=[ _])/u,
    '/CN',
  );
  const candidates = locale.value === 'zh-TW'
    ? [localizedUrls['zh-TW'], localizedUrls['zh-CN'], inferredChineseUrl, defaultUrl]
    : locale.value === 'zh-CN'
      ? [localizedUrls['zh-CN'], inferredChineseUrl, defaultUrl]
      : [localizedUrls[locale.value], defaultUrl];
  return candidates
    .map((url) => String(url || ''))
    .find((url) => url && !failedPoolImageUrls.value.has(url)) || '';
}
function markPoolImageFailed(url) {
  failedPoolImageUrls.value = new Set([...failedPoolImageUrls.value, String(url || '')]);
}
function normalizedOperatorName(value) {
  return normalizeChineseMusicText(String(value || ''), 'zh-CN')
    .toLocaleLowerCase()
    .replace(/[\s\p{P}\p{S}_]+/gu, '');
}
function resolveOperatorId(operator) {
  if (operator?.id) return String(operator.id);
  const names = new Set(Object.values(operator?.name_i18n || {}).map(normalizedOperatorName).filter(Boolean));
  if (!names.size) return '';
  for (const [id, name] of cnOperatorNames.value) {
    if (names.has(normalizedOperatorName(name))) return id;
  }
  return '';
}
function operatorImageKey(operator) {
  return resolveOperatorId(operator) || String(localized(operator?.name_i18n) || 'unknown');
}
function operatorAvatarCandidates(operator) {
  const operatorId = resolveOperatorId(operator);
  if (!operatorId) return [];
  return [...new Set([
    getLocalOperatorAvatarUrl(operatorId),
    operator?.avatarUrl,
    ...getCharacterAvatarUrls(operatorId),
  ].filter(Boolean))];
}
function operatorAvatarUrl(operator) {
  const candidates = operatorAvatarCandidates(operator);
  const failedIndex = failedOperatorImageIndexes.value.get(operatorImageKey(operator)) || 0;
  const source = candidates[failedIndex];
  return source ? getProxyImageUrl(source) : '';
}
function markOperatorImageFailed(operator) {
  const key = operatorImageKey(operator);
  const currentIndex = failedOperatorImageIndexes.value.get(key) || 0;
  const nextIndexes = new Map(failedOperatorImageIndexes.value);
  nextIndexes.set(key, currentIndex + 1);
  failedOperatorImageIndexes.value = nextIndexes;
}
function openActivity(activity, event, preview = false) {
  ticketOrigin.value = event?.currentTarget || null;
  activePoolIndex.value = 0;
  selectedPreview.value = preview;
  selectedActivity.value = activity;
}
function closeActivity() {
  selectedActivity.value = null;
}
function viewOperator(operator) {
  const operatorId = resolveOperatorId(operator);
  if (!operatorId) return;
  ticketDialog.value?.dismiss();
  emit('view-character', {
    ...operator,
    id: operatorId,
    name: localized(operator.name_i18n),
    avatarUrl: operatorAvatarUrl(operator),
  });
}
function activityFamilyKey(activity) {
  const overrideKey = ACTIVITY_DISPLAY_GROUP_OVERRIDES[activity?.code];
  if (overrideKey) return `override:${overrideKey}`;
  const names = activity?.name_i18n || {};
  const name = names['zh-TW'] || names['zh-CN'] || names.en || Object.values(names).find(Boolean) || activity?.code || '';
  return String(name)
    .toLocaleLowerCase()
    .replace(/(?:復刻|复刻|rerun|retrospection|re-run)/gu, '')
    .replace(/20\d{2}/gu, '')
    .replace(/[\s\p{P}\p{S}_]+/gu, '');
}
function activityWindowMinute(timestamp) {
  const time = Date.parse(timestamp || '');
  return Number.isFinite(time) ? Math.floor(time / 60_000) : String(timestamp || '');
}
function sameActivityWindow(left, right) {
  return activityWindowMinute(left?.window?.start_at) === activityWindowMinute(right?.window?.start_at)
    && activityWindowMinute(left?.window?.end_at) === activityWindowMinute(right?.window?.end_at);
}
function relatedActivityWindows(left, right) {
  if (sameActivityWindow(left, right)) return true;
  const leftStart = activityWindowMinute(left?.window?.start_at);
  const leftEnd = activityWindowMinute(left?.window?.end_at);
  const rightStart = activityWindowMinute(right?.window?.start_at);
  const rightEnd = activityWindowMinute(right?.window?.end_at);
  const startDifference = Math.abs(leftStart - rightStart);
  // PRTS can omit the final phase of a rerun while Wiki records its full window.
  // The shared start boundary and overlapping ranges identify the same activity.
  return Number.isFinite(leftStart) && Number.isFinite(leftEnd)
    && Number.isFinite(rightStart) && Number.isFinite(rightEnd)
    && startDifference <= 24 * 60
    && leftStart <= rightEnd && rightStart <= leftEnd;
}
function toDisplayActivity(group) {
  const activitiesInGroup = group.activities;
  const starts = activitiesInGroup.map((activity) => activity?.window?.start_at).filter(Boolean).sort();
  const ends = activitiesInGroup.map((activity) => activity?.window?.end_at).filter(Boolean).sort();
  const pools = new Map();
  for (const activity of activitiesInGroup) {
    for (const pool of activity?.recruitment_pools || []) {
      const poolKey = searchKey(pool?.slug
        || pool?.name_i18n?.en
        || pool?.name_i18n?.['zh-CN']
        || pool?.name_i18n?.['zh-TW']
        || pool?.id);
      if (!pools.has(poolKey)) pools.set(poolKey, pool);
    }
  }
  return {
    ...group.activity,
    window: {
      ...group.activity.window,
      start_at: starts[0] || group.activity.window?.start_at,
      end_at: ends.at(-1) || group.activity.window?.end_at,
    },
    recruitment_pools: [...pools.values()],
  };
}
function normalizedImageSource(sourceUrl) {
  return String(sourceUrl || '')
    .trim()
    .replace(/[?#].*$/u, '')
    .toLocaleLowerCase();
}
function activityImageIdentity(activity) {
  const localSource = getLocalActivityImageSource(activity?.code);
  const sourceUrl = normalizedImageSource(localSource.startsWith('generated:') ? activity?.image_url : (localSource || activity?.image_url));
  return sourceUrl ? `image:${sourceUrl}` : `name:${activityFamilyKey(activity)}`;
}
function isRerunActivity(activity) {
  const names = Object.values(activity?.name_i18n || {}).join(' ');
  const code = String(activity?.code || '');
  return /(?:\u5fa9\u523b|\u590d\u523b|rerun|retrospection|re-run)/iu.test(`${names} ${code}`);
}
function activityDisplayPriority(activity) {
  const localSource = getLocalActivityImageSource(activity?.code);
  const hasSource = Boolean(normalizedImageSource(localSource.startsWith('generated:') ? activity?.image_url : (localSource || activity?.image_url)));
  const isWikiActivity = String(activity?.code || '').startsWith('wiki-');
  return (isRerunActivity(activity) ? 100 : 0) + (isWikiActivity ? 20 : 0) + (hasSource ? 10 : 0);
}
function activityGroupingKeys(activity) {
  const names = activity?.name_i18n || {};
  const nameVariants = [names['zh-CN'], names['zh-TW'], names.en, ...Object.values(names), activity?.code]
    .filter(Boolean);
  const keys = new Set();
  const overrideKey = ACTIVITY_DISPLAY_GROUP_OVERRIDES[activity?.code];
  if (overrideKey) keys.add(`override:${overrideKey}`);
  for (const name of nameVariants) {
    const normalizedName = normalizeChineseMusicText(String(name), 'zh-CN')
      .toLocaleLowerCase()
      .replace(/(?:\u5fa9\u523b|\u590d\u523b|rerun|retrospection|re-run)/gu, '')
      .replace(/20\d{2}/gu, '')
      .replace(/(?:#\s*\d+\s*\u8d5b\u5b63|\u7b2c?\s*\d+\s*\u8d5b\u5b63|season\s*#?\d+)/gu, '')
      .replace(/\s*\([^)]*\)\s*$/u, '')
      .replace(/\u4e0b\u534a\u671f/gu, '\u4e0b\u534a')
      .replace(/\u4e0a\u534a\u671f/gu, '\u4e0a\u534a');
    const fullKey = normalizedName
      .replace(/(?:[#/]\s*0*\d+)/gu, '')
      .replace(/[\s\p{P}\p{S}_]+/gu, '');
    const seriesKey = normalizedName
      .replace(/(?:[#/]\s*0*\d+)(?:\s*[\u300c\u201c"].*?[\u300d\u201d"])?/gu, '')
      .replace(/[\s\p{P}\p{S}_]+/gu, '');
    if (fullKey) keys.add(fullKey);
    if (seriesKey) keys.add(seriesKey);
  }
  return [...keys];
}
function escapeSvgText(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]);
}
function activityFallbackImageUrl(activity) {
  const title = escapeSvgText(localized(activity?.name_i18n));
  const serverName = escapeSvgText(copy.value[server.value] || server.value.toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="540" viewBox="0 0 1200 540"><defs><linearGradient id="bg" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#162a46"/><stop offset="1" stop-color="#0b111b"/></linearGradient></defs><rect width="1200" height="540" fill="url(#bg)"/><path d="M0 420 380 160 620 540 900 230 1200 430V540H0Z" fill="#2766ad" opacity=".3"/><text x="72" y="88" fill="#69b7ff" font-family="system-ui,sans-serif" font-size="26" font-weight="700">ARKNIGHTS · ${serverName}</text><text x="72" y="286" fill="#f3f7ff" font-family="system-ui,sans-serif" font-size="54" font-weight="700">${title}</text><text x="72" y="346" fill="#b7c8df" font-family="system-ui,sans-serif" font-size="28">活動圖片同步中</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function activityImageUrl(activity) {
  const localUrl = getLocalActivityImageUrl(activity?.code);
  return localUrl && !failedImageUrls.value.has(localUrl) ? localUrl : activityFallbackImageUrl(activity);
}
function hasImage() { return true; }
function markImageFailed(url) { failedImageUrls.value = new Set([...failedImageUrls.value, url]); }
function formatRange(start, end) {
  const formatter = new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const startLabel = start ? formatter.format(new Date(start)) : '—';
  return end ? `${startLabel} — ${formatter.format(new Date(end))}` : `${startLabel} —`;
}
async function loadActivities() {
  loading.value = true;
  error.value = '';
  try {
    const needsFutureData = showFuture.value && server.value !== 'cn';
    const [result, futureResult] = await Promise.all([
      fetchActivities(server.value),
      needsFutureData ? fetchActivities('cn') : Promise.resolve(null),
    ]);
    // 圖片 manifest 是增強資料，失敗時仍應保留活動與卡池文字資料。
    await Promise.allSettled([
      loadActivityAssetManifest(),
      loadOperatorAssetManifest(),
    ]);
    activities.value = result.activities;
    futureActivities.value = futureResult?.activities || [];
    isStale.value = result.stale;
    if (result.source === 'unavailable') error.value = copy.value.error;
  } catch (loadError) {
    console.error('Activity list load failed:', loadError);
    error.value = copy.value.error;
  } finally {
    loading.value = false;
  }
}
watch([server, showFuture], loadActivities);
onMounted(loadActivities);
</script>

<style scoped>
.activity-page{width:min(1180px,calc(100% - 40px));margin:0 auto;padding:30px 0 64px;color:var(--text-color)}
.activity-header{position:static;z-index:auto;box-sizing:border-box;width:auto;padding:0;margin:0 0 28px;text-align:left;background:transparent;backdrop-filter:none;box-shadow:none;display:flex;flex-direction:row;justify-content:space-between;align-items:end;gap:24px}
.activity-header h1{margin:0 0 7px;font-size:2rem}.activity-header p{margin:0;color:var(--text-secondary)}.activity-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end}.server-control,.scope-control{display:grid;gap:6px;min-width:150px;color:var(--text-secondary);font-size:.78rem}.server-control{min-width:190px}.server-control select,.scope-control select{height:42px;border:1px solid var(--border-color);border-radius:6px;background:#0d1117;color:var(--text-color);padding:0 10px}.future-toggle{display:flex;align-items:center;gap:8px;height:42px;color:var(--text-color);font-size:.86rem;white-space:nowrap}.future-toggle input{accent-color:var(--primary-color)}.search-control{display:grid;gap:6px;max-width:420px;margin:0 0 22px;color:var(--text-secondary);font-size:.78rem}.search-control input{height:42px;border:1px solid var(--border-color);border-radius:6px;background:#0d1117;color:var(--text-color);padding:0 12px;font:inherit}.future-section{margin:0 0 36px;padding:20px 0 0;border-top:1px solid rgba(255,255,255,.12)}.future-header{margin:0 0 16px}.future-header h2{margin:0 0 6px;font-size:1.35rem}.future-header p{margin:0;color:var(--text-secondary);font-size:.9rem}.future-empty{display:flex;align-items:center;gap:9px;min-height:72px;margin:0;border:1px dashed var(--border-color);border-radius:10px;color:var(--text-secondary);padding:0 16px}.future-badge{display:flex;align-items:center;gap:7px;margin:9px 0 0;color:#d4b65c;font-size:.77rem}.activity-card.future-card{border-color:rgba(212,182,92,.3)}.activity-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:16px}.activity-card{overflow:hidden;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#161b22;box-shadow:0 8px 22px rgba(0,0,0,.18);transition:transform .2s ease,border-color .2s ease}.activity-card:hover{transform:translateY(-3px);border-color:rgba(88,166,255,.52)}.activity-visual{height:min(32vw,136px);min-height:104px;background:linear-gradient(135deg,#182436,#10151d);overflow:hidden}.activity-visual img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}.image-placeholder{height:100%;display:grid;place-items:center;color:rgba(255,255,255,.2);font-size:2rem}.activity-content{padding:14px 16px 16px}.activity-card h2{margin:0;font-size:1.05rem;line-height:1.35}.date-range{display:flex;align-items:flex-start;gap:8px;margin:9px 0 0;color:#b1bac4;font-size:.82rem;line-height:1.45}.date-range i{margin-top:2px;color:var(--primary-color)}.pool-section{margin-top:15px;padding-top:13px;border-top:1px solid rgba(255,255,255,.08)}.pool-section h3{margin:0 0 8px;color:#8b949e;font-size:.73rem;font-weight:600}.pool-section ul{display:grid;gap:9px;margin:0;padding:0;list-style:none}.pool-trigger{width:100%;overflow:hidden;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:#0d1117;color:var(--text-color);padding:0;text-align:left;cursor:pointer;transition:border-color .2s,transform .2s}.pool-trigger:hover,.pool-trigger:focus-visible{border-color:var(--primary-color);transform:translateY(-1px)}.pool-trigger>img{display:block;width:100%;aspect-ratio:1200/655;object-fit:cover}.pool-trigger-copy{display:grid;gap:3px;padding:8px 10px}.pool-trigger-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.82rem}.pool-trigger-copy small{color:var(--primary-color);font-size:.7rem}.pool-dialog-backdrop{position:fixed;z-index:1000;inset:0;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.76);backdrop-filter:blur(5px)}.pool-dialog{position:relative;width:min(760px,100%);max-height:min(90vh,820px);overflow:auto;border:1px solid rgba(255,255,255,.16);border-radius:14px;background:#161b22;box-shadow:0 24px 70px rgba(0,0,0,.55)}.pool-dialog-close{position:absolute;z-index:2;top:12px;right:12px;display:grid;place-items:center;width:36px;height:36px;border:1px solid rgba(255,255,255,.2);border-radius:50%;background:rgba(13,17,23,.84);color:#fff;cursor:pointer}.pool-dialog-banner{display:block;width:100%;aspect-ratio:1200/655;object-fit:cover;background:#0d1117}.pool-dialog-content{padding:20px}.pool-dialog-content h2{margin:3px 0 22px;font-size:1.5rem}.pool-dialog-content h3{margin:0 0 10px;color:var(--text-secondary);font-size:.8rem}.pool-kind{margin:0;color:var(--primary-color);font-size:.75rem}.pool-operators{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.pool-operator{display:grid;grid-template-columns:52px minmax(0,1fr) auto;align-items:center;gap:11px;min-width:0;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:#0d1117;color:var(--text-color);padding:8px;text-align:left;cursor:pointer}.pool-operator:hover,.pool-operator:focus-visible{border-color:var(--primary-color)}.pool-operator>img{width:52px;height:52px;border-radius:7px;object-fit:cover;background:#202938}.pool-operator-copy{display:grid;min-width:0;gap:4px}.pool-operator-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.86rem}.pool-operator-copy small{color:#d4b65c;font-size:.68rem;line-height:1.35}.pool-operator>i{color:var(--text-secondary);font-size:.72rem}.pool-operator-empty{margin:0;color:var(--text-secondary)}.state{min-height:220px;display:flex;align-items:center;justify-content:center;gap:10px;border:1px dashed var(--border-color);color:var(--text-secondary)}.state.error{color:#ff7b72}.spinner{width:20px;height:20px;border:2px solid var(--border-color);border-top-color:var(--primary-color);border-radius:50%;animation:spin .8s linear infinite}.stale-note{margin:14px 0 0;color:#d4b65c;font-size:.8rem}.stale-note i{margin-right:7px}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:700px){.activity-page{width:calc(100% - 24px);padding-top:18px}.activity-header{align-items:stretch;flex-direction:column}.activity-controls{width:100%;flex-direction:column;align-items:stretch}.server-control,.scope-control,.search-control{width:100%;max-width:none}.future-toggle{height:auto;min-height:42px}.activity-list{grid-template-columns:1fr}.activity-visual{height:min(32vw,136px)}.pool-dialog-backdrop{padding:10px}.pool-operators{grid-template-columns:1fr}.pool-dialog-content{padding:16px}}
.activity-open{display:block;width:100%;border:0;background:transparent;color:inherit;padding:0;text-align:left;cursor:pointer}.activity-open:focus-visible{outline:2px solid var(--primary-color);outline-offset:-2px}.activity-open .activity-visual,.activity-open .activity-content{display:block}.activity-title{display:block;font-size:1.05rem;line-height:1.35}.activity-more{display:flex;align-items:center;justify-content:space-between;margin-top:14px;padding-top:11px;border-top:1px solid rgba(255,255,255,.08);color:var(--primary-color);font-size:.76rem}.activity-dialog{width:min(920px,100%)}.activity-dialog-banner{display:block;width:100%;height:min(32vw,300px);min-height:190px;object-fit:cover;background:#0d1117}.activity-dialog-content{padding:24px}.activity-dialog-header{padding-bottom:22px;border-bottom:1px solid rgba(255,255,255,.1)}.activity-dialog-header>p{margin:0;color:var(--primary-color);font-size:.76rem}.activity-dialog-header h2{margin:5px 0 0;font-size:1.8rem}.activity-dialog-header .date-range{margin-top:10px}.activity-pools{margin-top:24px}.activity-pools>h3{margin:0 0 12px;color:var(--text-secondary);font-size:.82rem}.activity-pool-list{display:grid;gap:20px}.activity-pool-detail{overflow:hidden;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:#10151d}.activity-pool-detail .pool-dialog-banner{max-height:360px}.activity-pool-detail .pool-dialog-content h2{margin-bottom:18px}@media(max-width:700px){.activity-dialog-banner{height:190px}.activity-dialog-content{padding:16px}.activity-dialog-header h2{font-size:1.4rem}}
.activity-type-badge{display:inline-flex;width:max-content;margin-top:8px;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:3px 7px;color:#b1bac4;font-size:.68rem;line-height:1}.activity-type-main_story{border-color:rgba(88,166,255,.55);color:#79c0ff;background:rgba(56,139,253,.12)}.activity-type-story{border-color:rgba(212,182,92,.5);color:#d4b65c;background:rgba(212,182,92,.1)}
.pool-operator-group+.pool-operator-group{margin-top:16px}.pool-operator-group h4{margin:0 0 8px;padding-bottom:7px;border-bottom:1px solid rgba(255,255,255,.1);color:var(--text-secondary);font-size:.74rem;font-weight:600}.pool-operator-group:first-of-type h4{color:var(--primary-color)}
.pool-operator-placeholder{display:grid;place-items:center;width:52px;height:52px;border-radius:7px;background:#202938;color:var(--text-secondary);font-size:1rem}
/* Ticket archive page shell. */
.activity-page{width:min(1440px,calc(100% - 64px));padding:32px 0 64px}
.activity-header{align-items:end;gap:28px;margin-bottom:24px}
.archive-kicker{display:block;color:#88bdc3;font: .62rem/1.4 ui-monospace,monospace;letter-spacing:.24em;margin-bottom:10px}
.activity-header h1{font-family:Georgia,'Noto Serif TC','Songti TC',serif;font-weight:600;font-size:clamp(2rem,3vw,3rem);letter-spacing:.12em;color:#eeeee5}
.activity-header p{font-size:.8rem;letter-spacing:.12em;color:#a6bfc1}
.activity-controls{gap:10px;justify-content:flex-end;max-width:760px}
.search-control{margin:0;width:240px;max-width:none}
.server-control{min-width:135px}.scope-control{min-width:125px}
.search-control input,.server-control select,.scope-control select{height:38px;border-color:#89b7be45;border-radius:3px;background:#0c2028bb}
.future-toggle{height:38px;font-size:.76rem}
.future-section{margin:24px 0 0;padding:20px;border:1px solid #b59a5055;border-radius:3px;background:#342d1617}
.future-header{position:static;z-index:auto;display:block;width:auto;margin:0 0 16px;padding:0;text-align:left;background:none;backdrop-filter:none;box-shadow:none}
.future-header h2{color:#dbc386;font:1.05rem/1.5 Georgia,'Noto Serif TC',serif;letter-spacing:.08em}
.future-header p{font-size:.76rem;line-height:1.7}
.activity-dialog{border:1px solid #91b8b855;border-radius:4px;background:#101f26}
.activity-dialog-banner{border-bottom:2px dashed #a9b9ac66}
.activity-dialog-header{position:static;z-index:auto;display:block;width:auto;margin:0;text-align:left;background:none;backdrop-filter:none;box-shadow:none}
.activity-dialog-header h2{font-family:Georgia,'Noto Serif TC',serif;letter-spacing:.08em;color:#eeeee5}
.detail-serial{display:inline-block;margin-left:14px;color:#9baea8;font:.65rem/1.5 ui-monospace,monospace;letter-spacing:.12em}
@media(max-width:1050px){.activity-header{align-items:stretch;flex-direction:column}.activity-controls{max-width:none;justify-content:flex-start}.search-control{flex:1;min-width:180px}}
@media(max-width:700px){
  .activity-page{width:calc(100% - 28px);padding-top:20px}.activity-header{gap:18px;margin-bottom:18px}
  .activity-header h1{font-size:2rem}.activity-header p{font-size:.72rem;letter-spacing:.05em}
  .activity-controls{display:grid;grid-template-columns:1fr 1fr;gap:10px}.search-control{grid-column:1/-1;width:auto;min-width:0}
  .server-control,.scope-control{width:100%;min-width:0}.future-toggle{grid-column:1/-1}.future-section{padding:14px 10px}
}

/* Back of the ticket: editorial pool information and a horizontal cast. */
.ticket-in-flight{visibility:hidden;pointer-events:none}
.activity-pools{display:flex;flex:1;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;margin:0;color:#d6e4e9}
.activity-pools :deep(.pool-showcase){flex:1;min-height:0}
.pool-editions{display:flex;flex-shrink:0;gap:18px;overflow-x:auto;scrollbar-width:none;padding:0 0 8px;margin:0 0 8px;border-bottom:1px solid #7c9eac25}
.pool-editions::-webkit-scrollbar{display:none}
.pool-editions button{display:flex;align-items:center;gap:7px;flex-shrink:0;max-width:240px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;border:0;background:transparent;padding:0;color:#9dbcc8;font-size:.8rem;line-height:1.5;text-align:left}
.edition-number{font:.6rem/1.4 ui-monospace,monospace;color:#547c8e}
.pool-editions button[aria-pressed="true"]{color:#c7e5ee}.pool-editions button[aria-pressed="true"] .edition-number{color:#87cbd6}
.ticket-pool-empty{display:flex;flex:1;min-height:0;flex-direction:column;align-items:center;justify-content:center;gap:20px;text-align:center;color:#9dbcc8}
.ticket-pool-empty>i{font-size:2.5rem;opacity:.4}.ticket-pool-empty p{max-width:280px;margin:0;font-size:.86rem;line-height:1.8}
@media(max-width:700px){.pool-editions{gap:12px}.pool-editions button{max-width:170px}}
</style>
