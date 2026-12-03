import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as gameSource from '../src/services/gameDataSource.js';

const id = 'char_4152_morphs';
const character = { name: '莫菲丝', appellation: 'Morpheus', profession: 'CASTER', subProfessionId: 'soulcaster', rarity: 'TIER_6', phases: [{ attributesKeyFrames: [] }], skills: [], description: 'Trait' };

async function loadApi(t, fetcher) {
  const key = `operatorTest_${crypto.randomUUID()}`;
  const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
  const names = [...source.matchAll(/^import \{([\s\S]*?)\} from '[^']+';/gm)]
    .flatMap(match => match[1].split(',').map(s => s.trim()).filter(Boolean));
  const dependencies = Object.fromEntries(names.map(name => [name, () => '']));
  Object.assign(dependencies, gameSource, {
    toTraditionalGameDataText: text => text,
    normalizeEscapedNewlines: text => text,
    loadOperatorAssetManifest: async () => ({}),
    resolveFactionId: () => '',
  });
  globalThis[key] = dependencies;
  t.after(() => delete globalThis[key]);
  t.mock.method(globalThis, 'fetch', fetcher);
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const executable = source.replace(/^import[\s\S]*?from '[^']+';\r?\n/gm, '').replaceAll('import.meta.env', '({})');
  return import(`data:text/javascript;base64,${Buffer.from(`const {${names.join(',')}} = globalThis[${JSON.stringify(key)}];\n${executable}\n//# sourceURL=operator-api-test-${key}.js`).toString('base64')}`);
}

function response(url, table) {
  if (url.endsWith('/character_table.json')) return Response.json(table);
  if (url.endsWith('/uniequip_table.json')) return Response.json({ subProfDict: { soulcaster: { subProfessionName: '塑灵术师' } } });
  if (url.includes('/api/recruit/operators')) return Response.json({ operators: [{ id, ...character }] });
  if (url.includes('/api/recruit/releases')) return Response.json({ releases: [] });
  if (url.includes('prts.wiki')) return Response.json({ query: { results: { 莫菲丝: { fulltext: '莫菲丝', fullurl: '//prts.wiki/w/莫菲丝', printouts: { 干员id: [id], 干员上线时间: [{ raw: '1/2026/12/2/12/0/0/0', timestamp: '1796212800' }] } } } } });
  return Response.json({});
}

test('a stale table is refreshed once when details request a missing operator', async t => {
  const calls = [];
  const skillCalls = [];
  const api = await loadApi(t, async (url, options = {}) => {
    if (url.endsWith('/skill_table.json')) skillCalls.push(options.cache);
    if (url.endsWith('/character_table.json')) {
      calls.push(options.cache);
      return response(url, options.cache === 'reload' ? { [id]: character } : {});
    }
    return response(url, {});
  });
  const details = await api.fetchCharacterDetails(id);
  assert.equal(details.phases.length, 1);
  assert.equal(details.subProfessionId, 'soulcaster');
  assert.deepEqual(calls, ['no-cache', 'reload']);
  assert.deepEqual(skillCalls, ['no-cache', 'reload']);
});

test('a nonexistent operator refreshes only once instead of looping', async t => {
  let requests = 0;
  const api = await loadApi(t, async url => {
    if (url.endsWith('/character_table.json')) requests++;
    return response(url, {});
  });
  await assert.rejects(api.fetchCharacterDetails('char_missing'), /角色不存在/);
  assert.equal(requests, 2);
});

test('a current character table cannot silently use an older skill table for a new operator', async t => {
  const current = { ...character, skills: [{ skillId: 'new_skill' }] };
  const api = await loadApi(t, async (url, options = {}) => {
    if (url.endsWith('/skill_table.json')) return Response.json(options.cache === 'reload'
      ? { new_skill: { levels: [{ name: 'New skill', description: '' }] } } : {});
    return response(url, { [id]: current });
  });
  const details = await api.fetchCharacterDetails(id);
  assert.equal(details.skills.length, 1);
  assert.equal(details.skills[0].name, 'New skill');
});

test('PRTS failure leaves unknown dates unknown without hiding the operator', async t => {
  const api = await loadApi(t, async url => url.includes('prts.wiki')
    ? new Response('', { status: 503 }) : response(url, { [id]: character }));
  const operator = (await api.fetchRecruitCharacters('cn')).find(c => c.id === id);
  assert.equal(operator.subProfessionId, 'soulcaster');
  assert.equal(operator.releaseAt, null);
});

test('many missing dates use a simple paginated PRTS query instead of exceeding query depth limits', async t => {
  const ids = Array.from({ length: 16 }, (_, index) => `char_test_${index}`);
  let requests = 0;
  const api = await loadApi(t, async url => {
    if (url.includes('/api/recruit/operators')) return Response.json({ operators: ids.map(id => ({ id, ...character })) });
    if (url.includes('prts.wiki')) {
      requests++;
      const query = new URL(url).searchParams.get('query');
      if (query.includes('||')) return Response.json({ error: { query: ['Query too complex'] } });
      return Response.json({ query: { results: Object.fromEntries(ids.map(id => [id, {
        fulltext: id, printouts: { 干员id: [id], 干员上线时间: [{ raw: '1/2026/12/2/12/0/0/0' }] },
      }])) } });
    }
    return response(url, Object.fromEntries(ids.map(id => [id, character])));
  });
  const operators = await api.fetchRecruitCharacters('cn');
  assert.equal(operators.filter(operator => operator.releaseAt === '2026-12-02T04:00:00.000Z').length, 16);
  assert.equal(requests, 1);
});

test('a new Worker operator gets a refreshed branch and a verified CN date without changing other servers', async t => {
  const calls = [];
  const api = await loadApi(t, async (url, options = {}) => {
    if (url.endsWith('/character_table.json')) calls.push(options.cache);
    return response(url, options.cache === 'reload' ? { [id]: character } : {});
  });
  const cn = (await api.fetchRecruitCharacters('cn')).find(c => c.id === id);
  assert.equal(cn.subProfessionId, 'soulcaster');
  assert.equal(cn.releaseAt, '2026-12-02T04:00:00.000Z');
  assert.equal(cn.isReleased, true);
  const global = (await api.fetchRecruitCharacters('global')).find(c => c.id === id);
  assert.equal(global.releaseAt, null);
  assert.equal(global.cnReleaseAt, cn.releaseAt);
  assert.equal(global.isReleased, false);
  assert.ok(calls.includes('reload'));
});

test('optional table fallback cannot hide a required concurrent request failure', async t => {
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  const api = await loadApi(t, async (url) => {
    if (url.endsWith('/character_table.json')) { await gate; throw new Error('Source offline'); }
    return response(url, {});
  });
  const list = api.fetchRecruitCharacters('cn').catch(() => []);
  const details = api.fetchCharacterDetails(id);
  const rejected = assert.rejects(details, /Source offline/);
  unblock();
  await rejected;
  await list;
});
