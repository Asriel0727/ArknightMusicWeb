import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPoploongCatalogueUrl, POPLOONG_HOME_URL } from './poploong-source.mjs';
import { fetchOfficialTwMerchNews } from './official-tw-news.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(scriptDir, '../public/merch');
const usReaderUrl = 'https://r.jina.ai/http://us.yostar.store/collections/arknights?page=';
const krBaseUrl = 'https://yostarkorea.cafe24.com';
const krCategoryPaths = [
  '/category/%EB%AA%85%EC%9D%BC%EB%B0%A9%EC%A3%BC/27/',
  '/category/%EC%95%A1%EC%84%B8%EC%84%9C%EB%A6%AC/52/',
  '/category/%EC%84%9C%EC%A0%81%EC%95%84%ED%8A%B8/50/',
  '/category/%EC%9D%B8%ED%98%95%EC%BF%A0%EC%85%98/45/',
  '/category/%EB%A7%88%EC%9A%B0%EC%8A%A4-%ED%8C%A8%EB%93%9C/46/',
  '/category/%ED%94%BC%EA%B7%9C%EC%96%B4/47/',
  '/category/%EA%B8%B0%ED%83%80-%EA%B5%BF%EC%A6%88/64/',
  '/category/%EA%B0%80%EB%B0%A9%EC%9D%98%EB%A5%98/59/',
];

const browserHeaders = {
  accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
};

async function fetchResponse(url) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: browserHeaders,
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return response;
      const error = new Error(`${response.status} ${response.statusText} for ${url}`);
      if (response.status !== 429 && response.status < 500) throw error;
      lastError = error;
    } catch (error) {
      lastError = error;
    }
    if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, attempt * 2_000)));
  }
  throw lastError;
}

async function fetchText(url) {
  return (await fetchResponse(url)).text();
}

async function fetchJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetchResponse(url);
      const body = await response.text();
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('json') || /^\s*</u.test(body)) {
        throw new Error(`Expected JSON but received ${contentType || 'unknown content'} (${body.slice(0, 80).replace(/\s+/gu, ' ')})`);
      }
      return JSON.parse(body);
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, attempt * 2_000)));
    }
  }
  throw new Error(`Unable to download a valid JSON response after 3 attempts: ${lastError?.message || 'unknown error'}`);
}

function decodeEntities(value = '') {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function slugId(market, value) {
  return `${market.toLowerCase()}-${value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

function normalizeMerchTitle(value = '') {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function normalizeMerchBrand(value = '') {
  return normalizeMerchTitle(value).replace(/明日方舟繁中官方|明日方舟官方周邊|明日方舟官方周边/gu, '');
}

function canMergeTaiwanEntries(left, right) {
  const leftTitle = normalizeMerchTitle(left.title);
  const rightTitle = normalizeMerchTitle(right.title);
  if (!leftTitle || !rightTitle) return false;
  if (leftTitle === rightTitle) return true;

  const leftBrand = normalizeMerchBrand(left.brand);
  const rightBrand = normalizeMerchBrand(right.brand);
  if (leftBrand && rightBrand && !leftBrand.includes(rightBrand) && !rightBrand.includes(leftBrand)) return false;
  if (Math.min(leftTitle.length, rightTitle.length) < 4) return false;
  return leftTitle.includes(rightTitle) || rightTitle.includes(leftTitle);
}

function mergeTaiwanEntries(poploongEntries, officialEntries) {
  const merged = [];
  for (const entry of [...poploongEntries, ...officialEntries]) {
    const existing = merged.find((candidate) => canMergeTaiwanEntries(candidate, entry));
    if (!existing) {
      merged.push({ ...entry, sources: [...(entry.sources || [])] });
      continue;
    }

    existing.sources = [...new Map([...(existing.sources || []), ...(entry.sources || [])]
      .map((source) => [source.url, source])).values()];
    existing.keywords = [existing.keywords, entry.keywords].filter(Boolean).join(' ');
    if (!existing.image && entry.image) existing.image = entry.image;
    if (!existing.startsOn && entry.startsOn) existing.startsOn = entry.startsOn;
    if (existing.sourceType !== entry.sourceType) existing.sourceType = 'official+community-enrichment';
  }
  return merged;
}

function mapCategory(value = '') {
  const text = value.toLowerCase();
  if (/圖書|画集|漫畫|漫画|設定集|小说|book|art book|artbook|illustration|일러스트북|서적|도서/.test(text)) return 'book';
  if (/服飾|服装|衣服|上衣|外套|帽子|鞋|袜|围巾|手套|背包|包袋|挎包|双肩包|apparel|t-shirt|티셔츠|버킷햇|의류/.test(text)) return 'apparel';
  if (/餐|飲|杯|碗|家居|生活|毛巾|毯|燈|鼠標墊|mouse pad|home|decor|drinkware|bag|desk|accessor|calendar|마우스|쿠션|담요|컵|우산|리빙|수납|백|가방|스마트톡/.test(text)) return 'lifestyle';
  if (/聯名|联名|合作|品牌|collab|콜라보/.test(text)) return 'collaboration';
  if (/亞克力|亚克力|立牌|掛件|挂件|徽章|手辦|玩偶|明信片|貼紙|贴纸|掛畫|挂画|擺件|摆件|禮盒|礼盒|礼包|特典|卡|文件夾|文件夹|一番賞|通行認證|plush|charm|pin|standee|figure|collectible|keychain|아크릴|스탠드|키링|뱃지|인형|플러시|포토카드|카드|클리어파일/.test(text)) return 'collectible';
  return 'other';
}

function getPrice(product) {
  const price = product.prices?.find((item) => Number.isFinite(Number(item['金额'])));
  if (!price) return undefined;
  const amount = Number(price['金额']);
  const currency = String(price['币种'] || '').toUpperCase();
  return currency && Number.isFinite(amount) ? { amount, currency } : undefined;
}

function getPeriodSource(product, periods) {
  const period = periods.get(product.period);
  const announcementUrl = period?.sources?.[0] || period?.saleWindows?.[0]?.url;
  if (announcementUrl) return [{ name: '原始公告', url: announcementUrl }];
  if (product.coverSource) return [{ name: '原始圖片來源', url: product.coverSource }];
  return [];
}

function getPoploongImage(source, product) {
  const files = source.mediaVersions?.[product.cover];
  if (!Array.isArray(files) || !files.length) return undefined;
  const file = files[1] || files[0];
  return `https://pub-237c50e8a0274f74961bb26f90046211.r2.dev/assets/${file.slice(0, 2)}/${file}`;
}

function makePoploongEntry(source, product, periods, market, lang) {
  const category = String(product.category || product.type || '其他');
  const title = String(product.name || '未命名商品');
  const partners = Array.isArray(product.partners) ? product.partners.filter(Boolean) : [];
  const date = product.date || product.published || periods.get(product.period)?.date || periods.get(product.period)?.published || '';
  const price = getPrice(product);
  return {
    id: `${market.toLowerCase()}-${product.id}`,
    market,
    lang,
    category: mapCategory(category),
    title,
    brand: partners.length ? partners.join(' × ') : market === 'TW' ? '明日方舟官方周邊' : '明日方舟官方周边',
    description: `${category}${partners.length ? ` · ${partners.join(' × ')}` : ''}`,
    keywords: [title, category, ...partners].join(' '),
    ...(date ? { startsOn: date.slice(0, 10) } : {}),
    ...(price ? { price } : {}),
      ...(getPoploongImage(source, product) ? { image: getPoploongImage(source, product) } : {}),
      sourceType: 'community-enrichment',
    sources: getPeriodSource(product, periods),
  };
}

async function importTaiwan() {
  const officialNews = await fetchOfficialTwMerchNews();
  console.log(`Official TW news source is healthy: scanned ${officialNews.scannedCount} announcements; matched ${officialNews.matchedAnnouncementCount} merchandise announcements; imported ${officialNews.announcements.length} official entries.`);

  let sourceUrl = '';
  let source;
  let poploongEntries = [];
  try {
    sourceUrl = extractPoploongCatalogueUrl(await fetchText(POPLOONG_HOME_URL));
    source = await fetchJson(sourceUrl);
    if (!Array.isArray(source.products)) throw new Error(`Poploong catalogue is missing products: ${sourceUrl}`);
    const periods = new Map((source.periods || []).map((period) => [period.id, period]));
    poploongEntries = source.products
      .filter((product) => product.region === '中国台湾' || product.region === '中国台湾 / 中国香港')
      .map((product) => makePoploongEntry(source, product, periods, 'TW', 'zh-Hant'));
  } catch (error) {
    try {
      const previous = JSON.parse(await readFile(resolve(outputDir, 'catalogue-tw.json'), 'utf8'));
      poploongEntries = (previous.entries || []).map((entry) => ({
        ...entry,
        sourceType: entry.sourceType || 'community-enrichment',
      }));
      sourceUrl = previous.sourceUrl || `${POPLOONG_HOME_URL} (unavailable)`;
      console.warn(`::warning::Poploong enrichment was not refreshed; keeping ${poploongEntries.length} previous detailed entries. ${error.message}`);
    } catch {
      console.warn(`::warning::Poploong enrichment was not refreshed and no previous snapshot is available. ${error.message}`);
    }
  }

  const entries = mergeTaiwanEntries(poploongEntries, officialNews.announcements);
  return {
    sourceUrl,
    sourceUrls: [
      ...officialNews.sourceUrls,
      ...(sourceUrl ? [sourceUrl] : []),
    ],
    officialSourceUrls: officialNews.sourceUrls,
    officialAnnouncementsScanned: officialNews.scannedCount,
    officialMerchandiseAnnouncements: officialNews.matchedAnnouncementCount,
    officialArticleFetchFailures: officialNews.articleFetchFailures,
    sourceNote: '繁中官方公告為主；Poploong 僅作歷史商品、圖片與分類補充。',
    entries,
  };
}

function parseUsProducts(markdown) {
  const lines = markdown.split('\n');
  const entries = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^### \[Arknights \| (.+?)\]\((https?:\/\/[^ )]+)(?:\s+"[^"]+")?\)$/);
    if (!match) continue;
    const title = decodeEntities(match[1]);
    const url = match[2];
    const imageLine = lines.slice(Math.max(0, index - 3), index).reverse().find((line) => /!\[[^\]]*\]\(https?:\/\/[^ )]+\)/.test(line));
    const image = imageLine?.match(/!\[[^\]]*\]\((https?:\/\/[^ )]+)\)/)?.[1]?.replace(/([?&])width=\d+/, '$1width=600');
    const priceLine = lines.slice(index + 1, index + 4).find((line) => /\[(?:from )?\$[\d,.]+\]/.test(line));
    const priceMatch = priceLine?.match(/\[(from )?\$([\d,.]+)\]/);
    const amount = priceMatch ? Number(priceMatch[2].replace(/,/g, '')) : undefined;
    entries.push({
      id: slugId('US', new URL(url).pathname.split('/').pop()),
      market: 'US',
      lang: 'en',
      category: mapCategory(title),
      title: `Arknights | ${title}`,
      brand: 'Yostar Official Store US',
      description: `Yostar Official Store US · ${title}`,
      keywords: `Arknights ${title}`,
      ...(amount ? { price: { amount, currency: 'USD' } } : {}),
      ...(image ? { image } : {}),
      sources: [{ name: 'Yostar Official Store US', url }],
    });
  }
  return entries;
}

async function importUnitedStates() {
  const byUrl = new Map();
  for (let page = 1; page <= 12; page += 1) {
    const entries = parseUsProducts(await fetchText(`${usReaderUrl}${page}`));
    if (!entries.length) break;
    for (const entry of entries) {
      const url = entry.sources[0].url;
      if (!byUrl.has(url)) byUrl.set(url, entry);
    }
  }
  return { sourceUrls: [usReaderUrl], entries: [...byUrl.values()] };
}

function parseCafe24Products(html) {
  const starts = [...html.matchAll(/<li id="anchorBoxId_(\d+)"/g)].map((match) => ({ id: match[1], index: match.index }));
  return starts.map((start, index) => {
    const block = html.slice(start.index, starts[index + 1]?.index || html.length);
    const link = block.match(/<a href="([^"]*\/product\/[^\"]+)"/i)?.[1];
    const image = block.match(/<img[^>]+src="([^"]+)"[^>]+alt="([^"]+)"/i);
    const price = block.match(/ec-data-price="([\d.]+)"/i)?.[1];
    const rawTitle = decodeEntities(image?.[2] || '').replace(/^\[명일방주\]\s*/, '');
    if (!link || !rawTitle || !/명일방주|arknights/i.test(`${rawTitle} ${link}`)) return null;
    const sourceUrl = new URL(link, krBaseUrl).href;
    return {
      id: `kr-${start.id}`,
      market: 'KR',
      lang: 'ko',
      category: mapCategory(rawTitle),
      title: rawTitle,
      brand: '요스타 코리아 공식 굿즈 스토어',
      description: `한국 공식 상품 목록 · ${rawTitle}`,
      keywords: `명일방주 Arknights ${rawTitle}`,
      ...(price ? { price: { amount: Number(price), currency: 'KRW' } } : {}),
      ...(image?.[1] ? { image: image[1].startsWith('//') ? `https:${image[1]}` : image[1] } : {}),
      sources: [{ name: '요스타 코리아 공식 굿즈 스토어', url: sourceUrl }],
    };
  }).filter(Boolean);
}

async function importKorea() {
  const byId = new Map();
  for (const categoryPath of krCategoryPaths) {
    for (let page = 1; page <= 20; page += 1) {
      const separator = categoryPath.includes('?') ? '&' : '?';
      const html = await fetchText(`${krBaseUrl}${categoryPath}${separator}page=${page}`);
      const entries = parseCafe24Products(html);
      if (!entries.length) break;
      for (const entry of entries) byId.set(entry.id, entry);
    }
  }
  return { sourceUrls: krCategoryPaths.map((path) => `${krBaseUrl}${path}`), entries: [...byId.values()] };
}

async function writeCatalogue(market, payload) {
  await writeFile(resolve(outputDir, `catalogue-${market.toLowerCase()}.json`), `${JSON.stringify(payload)}\n`, 'utf8');
  console.log(`${market}: ${payload.entries.length} entries`);
}

function assertMinimumEntries(market, payload, minimum) {
  if (payload.entries.length < minimum) {
    throw new Error(`${market} catalogue unexpectedly contains only ${payload.entries.length} entries; refusing to overwrite the previous snapshot.`);
  }
  return payload;
}

await mkdir(outputDir, { recursive: true });

async function updateMarket(market, importer, minimum) {
  const payload = assertMinimumEntries(market, await importer(), minimum);
  await writeCatalogue(market, payload);
}

await updateMarket('TW', importTaiwan, 20);
await updateMarket('US', importUnitedStates, 100);
await updateMarket('KR', importKorea, 50);
