const OFFICIAL_NEWS_API_URL = 'https://ak.hypergryph.com/api/news';
const OFFICIAL_NEWS_BASE_URL = 'https://ak.hypergryph.com';
const NEWS_CATEGORIES = ['LATEST', 'ANNOUNCEMENT', 'ACTIVITY', 'NEWS'];
const MERCHANDISE_KEYWORDS = /周边|周邊|联名|聯名|旗舰店|旗艦店|特典|手办|手辦|盲盒|亚克力|亞克力|毛绒|毛絨|挂件|掛件|徽章|明信片|礼盒|禮盒|设定集|設定集|色纸|色紙|挂画|掛畫|店铺|店鋪|周边组|周邊組|场贩|場販|售卖|販售|预售|預售/u;

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchJson(url, attempts = 4) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          'user-agent': 'ArknightMusicWeb-official-merch-import/1.0',
        },
        signal: AbortSignal.timeout(30_000),
      });
      const body = await response.text();
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!contentType.includes('json') || /^\s*</u.test(body)) {
        throw new Error(`Expected JSON but received ${contentType || 'unknown content'} (${body.slice(0, 80).replace(/\s+/gu, ' ')})`);
      }
      return JSON.parse(body);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(Math.min(10_000, attempt * 2_000));
    }
  }
  throw new Error(`Unable to download official CN news after ${attempts} attempts: ${lastError?.message || 'unknown error'}`);
}

function toDate(unixSeconds) {
  const timestamp = Number(unixSeconds);
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

function normalizeTitle(value = '') {
  return value
    .normalize('NFKC')
    .replace(/^\[[^\]]+\]\s*/u, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .toLowerCase();
}

function isMerchandiseAnnouncement(item) {
  const text = `${item.title || ''} ${item.brief || ''}`;
  if (!MERCHANDISE_KEYWORDS.test(text)) return false;
  const virtualTerms = /采购中心|採購中心|合成玉|时装|時裝|家具|寻访|尋訪/u;
  const physicalTerms = /周边|周邊|旗舰店|旗艦店|天猫|天貓|场贩|場販|实物|實物|手办|手辦|亚克力|亞克力|毛绒|毛絨|挂件|掛件|徽章|明信片|设定集|設定集/u;
  return !virtualTerms.test(text) || physicalTerms.test(text);
}

export async function fetchOfficialCnMerchNews() {
  const seen = new Map();
  const requestUrls = [];

  for (const category of NEWS_CATEGORIES) {
    for (let page = 1; page <= 20; page += 1) {
      const url = `${OFFICIAL_NEWS_API_URL}?category=${category}&page=${page}`;
      requestUrls.push(url);
      const payload = await fetchJson(url);
      const list = payload.data?.list;
      if (!Array.isArray(list) || !list.length) break;
      for (const item of list) {
        if (item?.cid) seen.set(String(item.cid), item);
      }
      if (payload.data?.end === true) break;
    }
  }

  const announcements = [...seen.values()]
    .filter(isMerchandiseAnnouncement)
    .map((item) => {
      const title = String(item.title || `官方公告 ${item.cid}`)
        .replace(/^\[[^\]]+\]\s*/u, '')
        .trim();
      const url = `${OFFICIAL_NEWS_BASE_URL}/news/${item.cid}`;
      return {
        id: `cn-official-${item.cid}`,
        market: 'CN',
        lang: 'zh-Hans',
        category: 'other',
        title,
        brand: '明日方舟中国大陆官方公告',
        description: String(item.brief || '中国大陆官方商品或活动公告').replace(/\s+/gu, ' ').trim(),
        keywords: `${title} ${item.brief || ''}`.trim(),
        ...(toDate(item.displayTime) ? { startsOn: toDate(item.displayTime) } : {}),
        sourceType: 'official',
        sources: [{ name: '明日方舟中国大陆官方公告', url }],
      };
    });

  if (!seen.size) throw new Error('Official CN news API returned no announcements');
  return {
    sourceUrls: requestUrls,
    announcements,
    scannedCount: seen.size,
  };
}

export function normalizeOfficialTitle(value) {
  return normalizeTitle(value);
}
