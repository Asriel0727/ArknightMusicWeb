import OpenCC from 'opencc-js';
import { translateLyricsOnServer } from './api.js';

const SUPPORTED_LOCALES = new Set(['zh-TW', 'zh-CN', 'en', 'ja', 'ko']);
// Bump the cache namespace when normalization rules change so stale simplified
// Chinese translations are not reused in the Traditional Chinese UI.
const CACHE_PREFIX = 'merch-translation:v2:';
const BATCH_SIZE = 60;
const GOOGLE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';

let toTraditional;
let toSimplified;

function normalizeLocale(locale) {
  return SUPPORTED_LOCALES.has(locale) ? locale : 'zh-TW';
}

function sourceLocale(entry) {
  if (entry?.lang === 'zh-Hans') return 'zh-CN';
  if (entry?.lang === 'zh-Hant') return 'zh-TW';
  if (entry?.lang === 'ja') return 'ja';
  if (entry?.lang === 'ko') return 'ko';
  return 'en';
}

function normalizeChineseText(text, locale) {
  if (!text) return '';
  if (locale === 'zh-TW') {
    toTraditional ||= OpenCC.Converter({ from: 'cn', to: 'twp' });
    return toTraditional(text);
  }
  if (locale === 'zh-CN') {
    toSimplified ||= OpenCC.Converter({ from: 'tw', to: 'cn' });
    return toSimplified(text);
  }
  return text;
}

function cacheKey(entry, locale) {
  return `${CACHE_PREFIX}${locale}:${entry.id}`;
}

function fingerprint(entry) {
  return [entry.title, entry.brand, entry.description].map((value) => String(value || '')).join('\u001f');
}

function readCache(entry, locale) {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey(entry, locale)) || 'null');
    return cached?.fingerprint === fingerprint(entry) ? cached.translation : null;
  } catch {
    return null;
  }
}

function writeCache(entry, locale, translation) {
  try {
    localStorage.setItem(cacheKey(entry, locale), JSON.stringify({ fingerprint: fingerprint(entry), translation }));
  } catch {
    /* A full or unavailable browser cache should not block the catalogue. */
  }
}

function canConvertLocally(entry, locale) {
  const source = sourceLocale(entry);
  return source === locale || (source.startsWith('zh-') && locale.startsWith('zh-'));
}

function localTranslation(entry, locale) {
  const source = sourceLocale(entry);
  if (source.startsWith('zh-') && locale.startsWith('zh-')) {
    return {
      title: normalizeChineseText(entry.title, locale),
      brand: normalizeChineseText(entry.brand, locale),
      description: normalizeChineseText(entry.description, locale),
    };
  }
  if (source === locale) {
    return { title: entry.title, brand: entry.brand, description: entry.description };
  }
  return null;
}

function readGoogleTranslation(data) {
  if (!Array.isArray(data) || !Array.isArray(data[0])) return '';
  return data[0].map((part) => (Array.isArray(part) ? part[0] : '')).filter(Boolean).join('').trim();
}

async function translateWithGoogle(lines, locale) {
  const googleLocale = locale === 'zh-TW' ? 'zh-CN' : locale;
  const query = lines.map((line) => line.text).join('\n');
  const params = new URLSearchParams({ client: 'gtx', sl: 'auto', tl: googleLocale, dt: 't', q: query });
  const response = await fetch(`${GOOGLE_ENDPOINT}?${params.toString()}`, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Google translation failed: ${response.status}`);
  const translated = readGoogleTranslation(await response.json()).split('\n');
  if (translated.length !== lines.length) throw new Error('Google translation returned an unexpected line count');
  return translated.map((text) => normalizeChineseText(text, locale));
}

async function translateBatch(lines, locale) {
  try {
    const response = await translateLyricsOnServer(lines.map(({ text }) => ({ text })), locale);
    const translations = Array.isArray(response?.translations) ? response.translations : [];
    if (response?.ok !== false && translations.length === lines.length && translations.some(Boolean)) {
      return translations.map((text, index) => normalizeChineseText(text || lines[index].text, locale));
    }
  } catch {
    /* Try the browser-safe fallback below. */
  }
  try {
    return await translateWithGoogle(lines, locale);
  } catch {
    return lines.map(({ text }) => normalizeChineseText(text, locale));
  }
}

export async function translateMerchEntries(entries, locale) {
  const targetLocale = normalizeLocale(locale);
  const translations = {};
  const pending = [];

  for (const entry of entries) {
    const cached = readCache(entry, targetLocale);
    const local = localTranslation(entry, targetLocale);
    if (cached) {
      translations[entry.id] = cached;
    } else if (local) {
      translations[entry.id] = local;
      writeCache(entry, targetLocale, local);
    } else if (canConvertLocally(entry, targetLocale)) {
      translations[entry.id] = {
        title: entry.title,
        brand: entry.brand,
        description: entry.description,
      };
    } else {
      pending.push(entry);
    }
  }

  for (let index = 0; index < pending.length; index += Math.floor(BATCH_SIZE / 3)) {
    const batchEntries = pending.slice(index, index + Math.floor(BATCH_SIZE / 3));
    const lines = batchEntries.flatMap((entry) => [
      { entry, field: 'title', text: String(entry.title || '') },
      { entry, field: 'brand', text: String(entry.brand || '') },
      { entry, field: 'description', text: String(entry.description || '') },
    ]);
    const translated = await translateBatch(lines, targetLocale);
    const grouped = new Map();
    lines.forEach((line, lineIndex) => {
      if (!grouped.has(line.entry.id)) grouped.set(line.entry.id, {});
      grouped.get(line.entry.id)[line.field] = translated[lineIndex] || line.text;
    });
    for (const entry of batchEntries) {
      const translation = grouped.get(entry.id);
      translations[entry.id] = translation;
      writeCache(entry, targetLocale, translation);
    }
  }

  return translations;
}
