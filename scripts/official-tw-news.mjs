const OFFICIAL_TW_NEWS_API_URL = 'https://ak.gryphline.com/api/news';
const OFFICIAL_TW_NEWS_BASE_URL = 'https://ak.gryphline.com';
const NEWS_CATEGORIES = ['LATEST', 'ANNOUNCEMENT', 'ACTIVITY', 'NEWS'];

const MERCHANDISE_KEYWORDS = /周邊|周边|商品|特典|立牌|徽章|貼紙|贴纸|吊飾|挂件|收藏卡|卡片|壓克力|亚克力|毛絨|毛绒|模型|玩偶|明信片|海報|海报|圍兜|围兜|杯墊|杯垫|杯套|餐墊|餐垫|飲料籃|饮料篮|冰品|冰淇淋|聯名飲品|联名饮品|套餐|餐點|餐点|販售|抽獎|抽奖|周邊好禮|周边好礼/u;
const VIRTUAL_ONLY_KEYWORDS = /採購中心|采购中心|合成玉|時裝|时装|家具|傢俱|尋訪|寻访|虛寶序號|虚宝序号/u;
const PHYSICAL_KEYWORDS = /周邊|周边|商品|特典|立牌|徽章|貼紙|贴纸|吊飾|挂件|收藏卡|壓克力|亚克力|毛絨|毛绒|模型|玩偶|明信片|海報|海报|圍兜|围兜|杯墊|杯垫|杯套|餐墊|餐垫|飲料籃|饮料篮|冰品|冰淇淋|聯名飲品|联名饮品|周邊好禮|周边好礼/u;
const PRODUCT_CONTEXT = /海苔|虛寶卡|虚宝卡|鐳射票|镭射票|徽章|立牌|吊飾|挂件|收藏卡|貼紙|贴纸|圍兜|围兜|杯墊|杯垫|杯套|餐墊|餐垫|明信片|飲料籃|饮料篮|氣球|气球|冰淇淋|冰品|飲品|饮品|餐點|餐点|套餐|周邊|周边|商品|特典/u;
const VIRTUAL_PRODUCT_TERMS = /虛寶序號|虚宝序号|合成玉|時裝|时装|家具|傢俱|尋訪|寻访/u;
const PRODUCT_TERMS = [
  '角色厚磅透明收藏卡盲包', '角色鐳射票', '角色镭射票', '角色閃色徽章', '角色闪色徽章',
  '聯名壓克力立牌', '联名亚克力立牌', '磁吸壓克力吊飾', '磁吸亚克力挂件',
  '主題日限定貼紙圖鑑', '主题日限定贴纸图鉴', '主題日限定角色打卡棒', '主题日限定角色打卡棒',
  '限量手提飲料籃', '限量手提饮料篮', '聯動限定貼紙', '联动限定贴纸',
  'Q版圖鑑貼紙', 'Q版图鉴贴纸', '特色圍兜', '特色围兜', '聯名限定設計杯套', '联名限定设计杯套',
  '聯名角色杯墊', '联名角色杯垫', '角色壓克力手機座', '角色亚克力手机座',
  '角色立繪閃卡', '角色立绘闪卡', '特供杯墊', '特供杯垫', '紀念明信片', '纪念明信片',
  '山山兔造型氣球', '山山兔造型气球', '遊戲虛寶卡', '游戏虚宝卡', '聯動限定虛寶卡', '联动限定虚宝卡',
  '紙杯墊', '纸杯垫', '餐點插卡', '餐点插卡', '紙餐墊', '纸餐垫', 'Q版便條紙', 'Q版便签纸',
  '冰淇淋', '冰品', '聯名飲品', '联名饮品', '飲品', '饮品', '套餐', '餐點', '餐点', '海苔',
  '虛寶卡', '虚宝卡', '徽章', '立牌', '吊飾', '挂件', '貼紙', '贴纸', '圍兜', '围兜',
  '杯墊', '杯垫', '杯套', '餐墊', '餐垫', '明信片', '周邊', '周边', '商品', '特典',
].sort((a, b) => b.length - a.length);

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchBody(url, accept, attempts = 4) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: {
          accept,
          'user-agent': 'ArknightMusicWeb-official-tw-merch-import/1.0',
        },
        signal: AbortSignal.timeout(30_000),
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { body, contentType: response.headers.get('content-type') || '' };
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(Math.min(10_000, attempt * 2_000));
    }
  }
  throw new Error(`Unable to download ${url} after ${attempts} attempts: ${lastError?.message || 'unknown error'}`);
}

async function fetchJson(url) {
  const { body, contentType } = await fetchBody(url, 'application/json');
  if (!contentType.includes('json') || /^\s*</u.test(body)) {
    throw new Error(`Expected JSON but received ${contentType || 'unknown content'} (${body.slice(0, 80).replace(/\s+/gu, ' ')})`);
  }
  return JSON.parse(body);
}

function decodeEntities(value = '') {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function stripHtml(value = '') {
  return decodeEntities(value
    .replace(/<br\s*\/?>/giu, '\n')
    .replace(/<[^>]+>/gu, ' '))
    .replace(/[ \t\r\f\v]+/gu, ' ')
    .replace(/\s*\n\s*/gu, '\n')
    .trim();
}

function extractArticleText(html = '') {
  const chunks = [...html.matchAll(/<(?:p|h3|li)[^>]*>([\s\S]*?)<\/(?:p|h3|li)>/giu)]
    .map((match) => stripHtml(match[1]))
    .filter(Boolean);
  return [...new Set(chunks)].join('\n');
}

function extractArticleImages(html = '') {
  return [...html.matchAll(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/giu)]
    .map((match) => match[1])
    .filter((url) => /web-static\.hg-cdn\.com\/upload\/image\//u.test(url));
}

function toDate(unixSeconds) {
  const timestamp = Number(unixSeconds);
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

function normalizeText(value = '') {
  return value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
}

function cleanProductName(value = '') {
  return normalizeText(value)
    .replace(/^[：:、，,\s]+|[：:、，,。；;\s]+$/gu, '')
    .replace(/^(?:特製|特制|限定|聯動限定|联动限定|主題日限定|主题日限定|隨餐|随餐|任務|任务|打卡|滿贈|满赠|來店|来店|加購|加购|聯名|联名)[：:、，,\s]*/u, '')
    .trim();
}

function productKey(value = '') {
  return normalizeText(value).replace(/[\s\p{P}\p{S}]+/gu, '');
}

function isUsableProductName(value) {
  const name = cleanProductName(value);
  if (name.length < 2 || name.length > 80) return false;
  if (/^(?:周邊|周边|商品|特典|聯名|联名|套餐|餐點|餐点|飲品|饮品)$/u.test(name)) return false;
  if (VIRTUAL_PRODUCT_TERMS.test(name) && !PHYSICAL_KEYWORDS.test(name)) return false;
  return PRODUCT_CONTEXT.test(name) || /[海苔冰品飲品饮品套餐餐點餐点]/u.test(name);
}

function extractQuotedProducts(text) {
  const names = [];
  for (const match of text.matchAll(/[「『]([^」』]{2,80})[」』]/gu)) {
    const inside = normalizeText(match[1]);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 45);
    const before = text.slice(Math.max(0, match.index - 45), match.index);
    const context = `${before} ${inside} ${after}`;
    if (!PRODUCT_CONTEXT.test(context)) continue;
    const suffix = after.match(/^\s*(海苔|冰淇淋|冰品|飲品|饮品|套餐|餐點|餐点)/u)?.[1] || '';
    const candidate = cleanProductName(`${inside}${suffix}`);
    if (isUsableProductName(candidate)) names.push(candidate);
  }
  return names;
}

function extractTermProducts(text) {
  const names = [];
  for (const term of PRODUCT_TERMS) {
    let offset = 0;
    while (offset < text.length) {
      const index = text.indexOf(term, offset);
      if (index < 0) break;
      const before = text.slice(Math.max(0, index - 55), index);
      const quoted = before.match(/[「『]([^」』]{1,50})[」』]\s*$/u)?.[1];
      const candidate = cleanProductName(quoted && /^(?:山山兔|阿米婭|谢拉格|謝拉格|角色)$/u.test(quoted)
        ? `${quoted}${term}`
        : term);
      if (isUsableProductName(candidate)) names.push(candidate);
      offset = index + term.length;
    }
  }
  return names;
}

function extractProductNames(text) {
  const candidates = [...new Set([...extractQuotedProducts(text), ...extractTermProducts(text)])]
    .filter((name) => name.length >= 2)
    .sort((a, b) => b.length - a.length);
  const byKey = new Map();
  for (const name of candidates) {
    const key = productKey(name);
    if (!byKey.has(key)) byKey.set(key, name);
  }
  const uniqueCandidates = [...byKey.values()];
  return uniqueCandidates.filter((name, index) => {
    if (/^(?:冰品|飲品|饮品|套餐|餐點|餐点)$/u.test(name)
      && uniqueCandidates.some((other) => other !== name && /冰淇淋|聯名飲品|联名饮品|套餐|餐點|餐点/u.test(other))) return false;
    const normalized = productKey(name);
    return !uniqueCandidates.slice(0, index).some((longer) => productKey(longer).includes(normalized));
  });
}

function extractPartners(title, text) {
  const values = [...`${title}\n${text.slice(0, 800)}`.matchAll(/[『「]([^』」]{2,40})[』」]/gu)]
    .map((match) => normalizeText(match[1]))
    .filter((value) => !/明日方舟|Arknights|聯名|联名|限定|活動|活动|主題日|主题日|周邊|周边|特典/u.test(value));
  return [...new Set(values)].slice(0, 4);
}

function mapCategory(value = '') {
  if (/圖書|画集|漫畫|漫画|設定集|设定集|小說|小说|book/u.test(value)) return 'book';
  if (/服飾|服装|衣服|上衣|外套|帽子|鞋|襪|袜|圍巾|围巾|手套|背包|包袋|服裝/u.test(value)) return 'apparel';
  if (/餐|飲|饮|冰品|冰淇淋|杯|碗|家居|生活|毛巾|毯|燈|灯|餐墊|餐垫|杯墊|杯垫|杯套|飲料籃|饮料篮/u.test(value)) return 'lifestyle';
  if (/聯名|联名|合作|品牌|套餐|餐點|餐点/u.test(value)) return 'collaboration';
  if (/亞克力|亚克力|立牌|掛件|挂件|吊飾|徽章|手辦|手办|玩偶|明信片|貼紙|贴纸|掛畫|挂画|擺件|摆件|禮盒|礼盒|特典|卡|文件夾|文件夹|模型|圍兜|围兜/u.test(value)) return 'collectible';
  return 'other';
}

function isMerchandiseAnnouncement(item) {
  const text = `${item.title || ''} ${item.brief || ''}`;
  if (VIRTUAL_ONLY_KEYWORDS.test(text) && !PHYSICAL_KEYWORDS.test(text)) return false;
  return MERCHANDISE_KEYWORDS.test(text) || /聯名|联名|聯動|联动|合作/u.test(text);
}

function makeEntry(item, productName, text, image, partners) {
  const title = productName || String(item.title || `官方公告 ${item.cid}`).replace(/^\[[^\]]+\]\s*/u, '').trim();
  const brand = partners.length ? partners.join(' × ') : '明日方舟繁中官方';
  const sourceUrl = `${OFFICIAL_TW_NEWS_BASE_URL}/news/${item.cid}`;
  return {
    id: `tw-official-${item.cid}-${productName ? encodeURIComponent(productName).toLowerCase() : 'announcement'}`,
    market: 'TW',
    lang: 'zh-Hant',
    category: mapCategory(`${title} ${item.title || ''}`),
    title: productName && partners.length ? `${partners[0]} - ${productName}` : title,
    brand,
    description: `${String(item.title || '').replace(/^\[[^\]]+\]\s*/u, '').trim()} · ${productName || String(item.brief || '').replace(/\s+/gu, ' ').trim()}`,
    keywords: [title, item.title, item.brief, ...partners].filter(Boolean).join(' '),
    ...(toDate(item.displayTime) ? { startsOn: toDate(item.displayTime) } : {}),
    ...(image ? { image } : {}),
    sourceType: 'official',
    sources: [{ name: '明日方舟繁中官方公告', url: sourceUrl }],
  };
}

async function fetchOfficialArticle(item) {
  const url = `${OFFICIAL_TW_NEWS_BASE_URL}/news/${item.cid}`;
  const { body } = await fetchBody(url, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8');
  return {
    text: extractArticleText(body),
    image: extractArticleImages(body)[0] || item.cover || '',
  };
}

export async function fetchOfficialTwMerchNews() {
  const seen = new Map();
  const requestUrls = [];

  for (const category of NEWS_CATEGORIES) {
    for (let page = 1; page <= 20; page += 1) {
      const url = `${OFFICIAL_TW_NEWS_API_URL}?category=${category}&page=${page}`;
      requestUrls.push(url);
      const payload = await fetchJson(url);
      const list = payload.data?.list;
      if (!Array.isArray(list) || !list.length) break;
      for (const item of list) if (item?.cid) seen.set(String(item.cid), item);
      if (payload.data?.end === true) break;
    }
  }

  if (!seen.size) throw new Error('Official TW news API returned no announcements');

  const announcements = [];
  let articleFetchFailures = 0;
  let matchedAnnouncementCount = 0;
  for (const item of [...seen.values()].filter(isMerchandiseAnnouncement)) {
    const fallbackText = `${item.title || ''}\n${item.brief || ''}`;
    let text = fallbackText;
    let image = item.cover || '';
    try {
      const article = await fetchOfficialArticle(item);
      text = article.text || fallbackText;
      image = article.image || image;
    } catch (error) {
      articleFetchFailures += 1;
      console.warn(`::warning::Unable to read official TW article ${item.cid}; using API summary. ${error.message}`);
    }

    if (!MERCHANDISE_KEYWORDS.test(`${item.title || ''} ${text}`)
      || (VIRTUAL_ONLY_KEYWORDS.test(`${item.title || ''} ${text}`)
        && !PHYSICAL_KEYWORDS.test(`${item.title || ''} ${text}`))) continue;
    matchedAnnouncementCount += 1;

    const title = String(item.title || `官方公告 ${item.cid}`).replace(/^\[[^\]]+\]\s*/u, '').trim();
    const partners = extractPartners(title, text);
    const partnerKeys = new Set(partners.map((partner) => productKey(partner)));
    const products = extractProductNames(text).filter((product) => !partnerKeys.has(productKey(product)));
    const entries = products.length ? products : [null];
    for (const productName of entries) announcements.push(makeEntry(item, productName, text, image, partners));
  }

  return {
    sourceUrls: requestUrls,
    announcements,
    scannedCount: seen.size,
    matchedAnnouncementCount,
    articleFetchFailures,
  };
}

export { extractArticleText, extractProductNames, isMerchandiseAnnouncement };
