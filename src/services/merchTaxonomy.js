import { normalizeChineseMusicText } from '../utils/s2tApiText.js';

const CHARACTER_TABLE_URL = 'https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData/master/zh_CN/gamedata/excel/character_table.json';
const TAXONOMY_CACHE_KEY = 'merch-character-taxonomy:v1';
const TAXONOMY_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;

// 供 GameData 無法連線時使用；完整角色名單仍會在背景載入後取代這份清單。
const FALLBACK_CHARACTERS = [
  '阿米婭', '可露希爾', '凱爾希', 'Mon3tr', '陳', '嘉維爾', '森蚺', '特米米',
  '極境', '史爾特爾', '羽毛筆', '羅比菈塔', '迷迭香', '琴柳', '靈知', '歸溟幽靈鯊',
  '推進之王', '浊心斯卡蒂', '夜刀', '黑角', '煌', '年', '銀灰', '重岳', '林', '黍',
  '左樂', '黑鍵', '水月', '能天使', '艾雅法拉', '德克薩斯', '拉普蘭德', '塞雷婭',
  '泥岩', '山', '焰尾', '白金', '菲亞梅塔', '瑪恩納', '德克薩斯', '風笛', '桃金娘',
  'Amiya', "Ch'en", 'Kal\'tsit', 'Texas', 'Exusiai', 'SilverAsh', 'Surtr', 'Gavial',
  'Gavial the Invincible', 'Skadi', 'Eyjafjalla', 'Mlynar', 'Thorns', 'Phantom',
].map((name) => {
  const traditional = normalizeChineseMusicText(name, 'zh-TW');
  const simplified = normalizeChineseMusicText(name, 'zh-CN');
  return { name: traditional, aliases: [...new Set([name, traditional, simplified])] };
});

let characterTaxonomyPromise;

function safeText(value) {
  return String(value || '').normalize('NFKC').trim();
}

function normalizedMatchText(value) {
  return safeText(value).toLocaleLowerCase();
}

function buildCharacterAliasList(rows) {
  const byName = new Map();
  for (const row of rows) {
    const rawName = safeText(row?.name);
    const appellation = safeText(row?.appellation);
    if (!rawName) continue;
    const name = normalizeChineseMusicText(rawName, 'zh-TW');
    const aliases = [...new Set([rawName, name, appellation].filter((value) => value.length >= 2))];
    if (!aliases.length) continue;
    const key = normalizedMatchText(name);
    if (!byName.has(key)) byName.set(key, { name, aliases });
    else byName.get(key).aliases = [...new Set([...byName.get(key).aliases, ...aliases])];
  }
  return [...byName.values()].sort((left, right) => Math.max(...right.aliases.map((alias) => alias.length)) - Math.max(...left.aliases.map((alias) => alias.length)));
}

async function fetchCharacterAliases() {
  try {
    const response = await fetch(CHARACTER_TABLE_URL, { signal: AbortSignal.timeout(12000), cache: 'force-cache' });
    if (!response.ok) throw new Error(`Character taxonomy request failed: ${response.status}`);
    const table = await response.json();
    const rows = Object.values(table).filter((row) => (
      row?.name
      && row?.rarity != null
      && row?.isNotObtainable !== true
      && row?.profession !== 'TOKEN'
      && row?.profession !== 'TRAP'
    ));
    const aliases = buildCharacterAliasList(rows);
    if (!aliases.length) throw new Error('Character taxonomy is empty');
    try {
      localStorage.setItem(TAXONOMY_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), aliases }));
    } catch {
      /* Browser storage is optional. */
    }
    return aliases;
  } catch (error) {
    try {
      const cached = JSON.parse(localStorage.getItem(TAXONOMY_CACHE_KEY) || 'null');
      if (cached?.savedAt && Date.now() - cached.savedAt < TAXONOMY_CACHE_TTL && Array.isArray(cached.aliases)) {
        return cached.aliases;
      }
    } catch {
      /* Fall through to the bundled fallback list. */
    }
    console.warn('Merch character taxonomy unavailable; using fallback aliases.', error);
    return FALLBACK_CHARACTERS;
  }
}

export function loadMerchCharacterAliases() {
  if (!characterTaxonomyPromise) characterTaxonomyPromise = fetchCharacterAliases();
  return characterTaxonomyPromise;
}

const GENERIC_SERIES_PREFIXES = new Set([
  '角色', '角色亚克力立牌', '角色亞克力立牌', '半身立牌', '亚克力立牌', '亞克力立牌',
  '亚克力挂件', '亞克力掛件', 'Q版亚克力挂件', 'Q版亞克力掛件', '双闪徽章', '雙閃徽章',
  '角色徽章组', '角色徽章組', '盲盒徽章', '盲盒徽章SP', '盲盒亚克力挂件', '盲盒亞克力掛件',
  '明信片', '明信片套组', '明信片套組', '贴纸包', '貼紙包', '文件夹', '文件夾', '签名板', '簽名板',
  '亚克力摆件', '亞克力擺件', 'Q版冰箱贴', 'Q版冰箱貼', '一番赏', '一番賞', 'Arknights', '明日方舟', 'アークナイツ',
]);

function inferSeries(entry) {
  const explicit = safeText(entry?.series);
  if (explicit) return explicit;
  const title = safeText(entry?.title);
  const parts = title.split(/\s*[-–—|｜丨·:：]\s*/u).map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0];
  if (!GENERIC_SERIES_PREFIXES.has(first)) return first;
  const candidate = parts.find((part, index) => index > 0 && !GENERIC_SERIES_PREFIXES.has(part));
  return candidate || '';
}

function detectCharacters(entry, aliases) {
  const explicit = Array.isArray(entry?.characters) ? entry.characters.map(safeText).filter(Boolean) : [];
  const haystack = normalizedMatchText([entry?.title, entry?.brand, entry?.description, entry?.keywords].join(' '));
  const detected = aliases
    .filter(({ aliases: names }) => names.some((alias) => alias.length >= 2 && haystack.includes(normalizedMatchText(alias))))
    .map(({ name }) => name);
  return [...new Set([...explicit, ...detected])];
}

export function classifyMerchEntry(entry, aliases = FALLBACK_CHARACTERS) {
  return {
    ...entry,
    characters: detectCharacters(entry, aliases),
    series: inferSeries(entry),
  };
}

export function classifyMerchEntries(entries, aliases = FALLBACK_CHARACTERS) {
  return entries.map((entry) => classifyMerchEntry(entry, aliases));
}
