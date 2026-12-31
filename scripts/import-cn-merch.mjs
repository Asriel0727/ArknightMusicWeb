import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchOfficialCnMerchNews, normalizeOfficialTitle } from './official-cn-news.mjs';
import { extractPoploongCatalogueUrl, POPLOONG_HOME_URL } from './poploong-source.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(scriptDir, '../public/merch/catalogue-cn.json');

async function fetchJsonWithRetry(url, attempts = 5) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          'user-agent': 'ArknightMusicWeb-merch-import/1.0',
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
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, attempt * 2_000)));
    }
  }
  throw new Error(`Unable to download a valid CN catalogue after ${attempts} attempts: ${lastError?.message || 'unknown error'}`);
}

async function fetchTextWithRetry(url, attempts = 5) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: {
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'user-agent': 'ArknightMusicWeb-merch-import/1.0',
        },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, attempt * 2_000)));
    }
  }
  throw new Error(`Unable to download Poploong homepage after ${attempts} attempts: ${lastError?.message || 'unknown error'}`);
}

const officialNews = await fetchOfficialCnMerchNews();
console.log(`Official CN news source is healthy: scanned ${officialNews.scannedCount} announcements; matched ${officialNews.announcements.length} merchandise announcements.`);
let sourceUrl = '';
let source;
let entries = [];

try {
  sourceUrl = extractPoploongCatalogueUrl(await fetchTextWithRetry(POPLOONG_HOME_URL));
  source = await fetchJsonWithRetry(sourceUrl);
  if (!Array.isArray(source.products)) throw new Error(`Poploong catalogue is missing products: ${sourceUrl}`);
} catch (error) {
  const previous = await readPreviousCatalogue();
  if (!previous?.entries?.length) throw error;
  entries = previous.entries;
  sourceUrl = previous.sourceUrl || `${POPLOONG_HOME_URL} (unavailable)`;
  console.warn(`::warning::Poploong enrichment was not refreshed; keeping ${entries.length} previous detailed entries. ${error.message}`);
}

const periods = new Map((source?.periods || []).map((period) => [period.id, period]));

function mapCategory(category = '') {
  if (/图书|画集|漫画|设定集|小说/.test(category)) return 'book';
  if (/服饰|服装|衣服|上衣|外套|帽子|鞋|袜|围巾|手套|背包|包袋|挎包|双肩包/.test(category)) return 'apparel';
  if (/餐|饮|杯|碗|家居|生活|毛巾|毯|灯|鼠标垫/.test(category)) return 'lifestyle';
  if (/联名|合作|品牌/.test(category)) return 'collaboration';
  if (/亚克力|立牌|挂件|徽章|手办|玩偶|明信片|贴纸|挂画|摆件|礼盒|礼包|特典|卡|文件夹|一番赏|通行认证/.test(category)) {
    return 'collectible';
  }
  return 'other';
}

function getPrice(product) {
  const price = product.prices?.find((item) => Number.isFinite(Number(item['金额'])));
  if (!price) return undefined;

  const amount = Number(price['金额']);
  const currency = String(price['币种'] || '').toUpperCase();
  if (!currency || !Number.isFinite(amount)) return undefined;
  return { amount, currency };
}

function getSource(product, period) {
  const announcementUrl = period?.sources?.[0] || period?.saleWindows?.[0]?.url;
  if (announcementUrl) return [{ name: '原始公告', url: announcementUrl }];
  if (product.coverSource) return [{ name: '原始圖片來源', url: product.coverSource }];
  return [];
}

function getImage(source, product) {
  const files = source.mediaVersions?.[product.cover];
  if (!Array.isArray(files) || !files.length) return undefined;
  const file = files[1] || files[0];
  return `https://pub-237c50e8a0274f74961bb26f90046211.r2.dev/assets/${file.slice(0, 2)}/${file}`;
}

if (source) {
  entries = source.products
    .filter((product) => product.region === '中国大陆' || product.regions?.includes('中国大陆'))
    .map((product) => {
      const period = periods.get(product.period);
      const partners = Array.isArray(product.partners) ? product.partners.filter(Boolean) : [];
      const category = String(product.category || product.type || '其他');
      const title = String(product.name || '未命名商品');
      const date = product.date || product.published || period?.date || period?.published || '';
      const price = getPrice(product);

      return {
        id: `cn-${product.id}`,
        market: 'CN',
        lang: 'zh-Hans',
        category: mapCategory(category),
        title,
        brand: partners.length ? partners.join(' × ') : '明日方舟官方周边',
        description: `${category}${partners.length ? ` · ${partners.join(' × ')}` : ''}`,
        keywords: [title, category, ...partners].join(' '),
        ...(date ? { startsOn: date.slice(0, 10) } : {}),
        ...(price ? { price } : {}),
        ...(getImage(source, product) ? { image: getImage(source, product) } : {}),
        sourceType: 'community-enrichment',
        sources: getSource(product, period),
      };
    });
}

const entriesByTitle = new Map();
for (const entry of [...entries, ...officialNews.announcements]) {
  const key = normalizeOfficialTitle(entry.title);
  const existing = entriesByTitle.get(key);
  if (!existing) {
    entriesByTitle.set(key, entry);
    continue;
  }
  existing.sources = [...new Map([...(existing.sources || []), ...(entry.sources || [])].map((sourceItem) => [sourceItem.url, sourceItem])).values()];
  existing.keywords = [existing.keywords, entry.keywords].filter(Boolean).join(' ');
}
entries = [...entriesByTitle.values()];

async function readPreviousCatalogue() {
  try {
    return JSON.parse(await readFile(outputPath, 'utf8'));
  } catch {
    return null;
  }
}

if (entries.length < 1000) {
  throw new Error(`CN catalogue unexpectedly contains only ${entries.length} entries; refusing to overwrite the previous snapshot.`);
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify({
  sourceUrl,
  officialSourceUrls: officialNews.sourceUrls,
  officialAnnouncementsScanned: officialNews.scannedCount,
  sourceNote: '官方公告為必要來源；Poploong 僅作歷史商品、圖片與分類補充。',
  entries,
})}\n`, 'utf8');
console.log(`Imported ${entries.length} mainland China merchandise entries (${officialNews.announcements.length} official announcements) to ${outputPath}`);
