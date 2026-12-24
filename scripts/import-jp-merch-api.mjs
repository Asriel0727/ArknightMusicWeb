import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputPath = resolve(fileURLToPath(new URL('../public/merch/catalogue-jp.json', import.meta.url)));
const starfolioBaseUrl = 'https://shop.starfolio.co.jp';
const starfolioApiUrl = `${starfolioBaseUrl}/ecshop-api`;
const amnibusTitleUrl = 'https://amnibus.com/products/title/1046';
const amnibusPageSize = 50;
const browserHeaders = {
  accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
  'accept-language': 'ja,en;q=0.8',
  'user-agent': 'Mozilla/5.0 (compatible; ArknightsMusicWeb merch importer)',
};

async function sleep(milliseconds) {
  await new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));
}

async function fetchResponse(url, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: { ...browserHeaders, ...(options.headers || {}) },
      });
      if (response.ok) return response;
      const error = new Error(`${response.status} ${response.statusText} for ${url}`);
      if (response.status !== 429 && response.status < 500) throw error;
      lastError = error;
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await sleep(attempt * 1000);
  }
  throw lastError;
}

async function fetchJson(url, options = {}) {
  return (await fetchResponse(url, options)).json();
}

async function postJson(path, body) {
  return fetchJson(`${starfolioApiUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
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

function normalizeTitle(value = '') {
  return decodeEntities(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/アークナイツ|arknights/g, '')
    .replace(/予約終了|予約受付終了|再販|限定販売/g, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .trim();
}

function slug(value) {
  return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 90);
}

function category(title) {
  const text = title.toLowerCase();
  if (/book|art|ブック|画集|イラスト|設定集/.test(text)) return 'book';
  if (/tシャツ|apparel|帽子|衣|シャツ|パーカー/.test(text)) return 'apparel';
  if (/glass|ボトル|ポーチ|パスケース|マウス|チャージャー|ケース|コースター|テープ|フィルム|ネックピロー|バッグ|タンブラー/.test(text)) return 'lifestyle';
  if (/collab|コラボ|聯名/.test(text)) return 'collaboration';
  return 'collectible';
}

function unixDate(value) {
  if (!value || !Number.isFinite(Number(value))) return undefined;
  return new Date(Number(value) * 1000).toISOString().slice(0, 10);
}

function getSkuPrice(product) {
  const prices = (product.sku_list || [])
    .map((sku) => Number(sku.price))
    .filter((price) => Number.isFinite(price) && price > 0);
  if (!prices.length) return undefined;
  return { amount: Math.min(...prices), currency: 'JPY' };
}

function makeEntry({ id, title, image, price, startsOn, endsOn, brand, sourceName, sourceUrl, sourcePriority }) {
  return {
    id,
    market: 'JP',
    lang: 'ja',
    category: category(title),
    title,
    brand,
    description: `${sourceName} · ${title}`,
    keywords: `アークナイツ Arknights ${title}`,
    ...(image ? { image } : {}),
    ...(price ? { price } : {}),
    ...(startsOn ? { startsOn } : {}),
    ...(endsOn ? { endsOn } : {}),
    sourcePriority,
    sources: [{ name: sourceName, url: sourceUrl }],
  };
}

function findCategory(categories = []) {
  for (const item of categories) {
    if (item.name === 'アークナイツ') return item;
    const nested = findCategory(item.children || []);
    if (nested) return nested;
  }
  return undefined;
}

async function importStarfolio() {
  const categoryResponse = await postJson('/api/v1/category/list', {});
  const categoryItem = findCategory(categoryResponse.data?.category_list || []);
  if (!categoryItem?.id) throw new Error('Unable to find the Arknights category in StarFolio');

  const entries = [];
  const pageSize = 100;
  let page = 1;
  let total = Infinity;
  while (entries.length < total) {
    const response = await postJson('/api/v1/product/list', {
      page: { page, page_size: pageSize },
      available_buy: 0,
      category_id: categoryItem.id,
      keyword: null,
      sort_type: 1,
    });
    const products = response.data?.list || [];
    total = Number(response.data?.paginate?.total || products.length);
    if (!products.length) break;
    for (const product of products) {
      entries.push(makeEntry({
        id: `jp-starfolio-${product.id}`,
        title: String(product.name || `StarFolio 商品 ${product.id}`),
        image: product.head_image,
        price: getSkuPrice(product),
        startsOn: unixDate(product.buy_start_at),
        endsOn: unixDate(product.buy_end_at),
        brand: 'StarFolio SHOP',
        sourceName: 'StarFolio SHOP 官方商店',
        sourceUrl: `${starfolioBaseUrl}/products/detail/${product.id}`,
        sourcePriority: 0,
      }));
    }
    page += 1;
    if (products.length < pageSize) break;
  }
  return { sourceUrls: [`${starfolioApiUrl}/api/v1/category/list`, `${starfolioApiUrl}/api/v1/product/list`], entries };
}

function parseAmnibusProducts(html) {
  const entries = [];
  const cardPattern = /<a href="(https:\/\/amnibus\.com\/products\/detail\/\d+)" class="itemCard">([\s\S]*?)<\/a>/g;
  for (const match of html.matchAll(cardPattern)) {
    const [, sourceUrl, block] = match;
    const title = decodeEntities(block.match(/class="itemCard__desc--title">([\s\S]*?)<\/p>/i)?.[1] || block.match(/<img[^>]+alt="([^"]+)"/i)?.[1] || '');
    const image = block.match(/<img[^>]+src="([^"]+)"/i)?.[1];
    const amount = Number((block.match(/¥\s*([\d,]+)/)?.[1] || '').replace(/,/g, ''));
    if (!title || !image) continue;
    const productId = sourceUrl.match(/\/([^/]+)$/)?.[1] || slug(title);
    entries.push(makeEntry({
      id: `jp-amnibus-${productId}`,
      title,
      image,
      price: Number.isFinite(amount) && amount > 0 ? { amount, currency: 'JPY' } : undefined,
      brand: 'AMNIBUS 官方授權通路',
      sourceName: 'AMNIBUS 日本授權通路',
      sourceUrl,
      sourcePriority: 1,
    }));
  }
  return entries;
}

async function importAmnibus() {
  const entries = [];
  for (let page = 1; page <= 20; page += 1) {
    const url = `${amnibusTitleUrl}?page=${page}`;
    const html = await (await fetchResponse(url, { headers: { accept: 'text/html' } })).text();
    const pageEntries = parseAmnibusProducts(html);
    if (!pageEntries.length) break;
    entries.push(...pageEntries);
    if (pageEntries.length < amnibusPageSize) break;
  }
  return { sourceUrls: [amnibusTitleUrl], entries };
}

async function readPreviousEntries() {
  try {
    const previous = JSON.parse(await readFile(outputPath, 'utf8'));
    return (previous.entries || []).map((entry) => ({
      ...entry,
      sourcePriority: 2,
      sources: entry.sources || [],
    }));
  } catch {
    return [];
  }
}

function mergeEntries(groups) {
  const byTitle = new Map();
  for (const entry of groups.flat()) {
    const key = normalizeTitle(entry.title);
    if (!key) continue;
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, entry);
      continue;
    }
    const preferred = (entry.sourcePriority ?? 9) < (existing.sourcePriority ?? 9) ? entry : existing;
    const fallback = preferred === entry ? existing : entry;
    preferred.image ||= fallback.image;
    preferred.price ||= fallback.price;
    preferred.startsOn ||= fallback.startsOn;
    preferred.endsOn ||= fallback.endsOn;
    preferred.sources = [...new Map([...preferred.sources, ...fallback.sources].map((source) => [source.url, source])).values()];
    byTitle.set(key, preferred);
  }
  return [...byTitle.values()]
    .sort((left, right) => normalizeTitle(left.title).localeCompare(normalizeTitle(right.title), 'ja'))
    .map(({ sourcePriority, ...entry }) => entry);
}

const [starfolio, amnibus, previous] = await Promise.all([
  importStarfolio(),
  importAmnibus(),
  readPreviousEntries(),
]);
const entries = mergeEntries([starfolio.entries, amnibus.entries, previous]);

if (starfolio.entries.length < 20 || amnibus.entries.length < 100 || entries.length < 100) {
  throw new Error(`JP catalogue is unexpectedly small: StarFolio=${starfolio.entries.length}, AMNIBUS=${amnibus.entries.length}, merged=${entries.length}`);
}

await writeFile(outputPath, `${JSON.stringify({
  sourceUrls: [...starfolio.sourceUrls, ...amnibus.sourceUrls],
  sourceNote: 'StarFolio 官方商品 API + AMNIBUS 日本授權通路；同名商品會合併來源，保留先前快照中尚未被新來源取代的商品。',
  entries,
})}\n`, 'utf8');
console.log(`JP: ${entries.length} entries (StarFolio ${starfolio.entries.length}, AMNIBUS ${amnibus.entries.length})`);
