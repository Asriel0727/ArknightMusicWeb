import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { reactive } from 'vue';
import vm from 'node:vm';

async function loadStore(t, fetchCharacterDetails) {
  const key = `detailTest_${crypto.randomUUID()}`;
  const source = await readFile(new URL('../src/stores/player.js', import.meta.url), 'utf8');
  const names = [...source.matchAll(/^import \{([\s\S]*?)\} from '[^']+';/gm)]
    .flatMap(match => match[1].split(',').map(s => s.trim()).filter(Boolean));
  globalThis[key] = { ...Object.fromEntries(names.map(name => [name, () => {}])), reactive, fetchCharacterDetails,
    i18n: { global: { t: key => key, locale: 'zh-TW' } } };
  t.after(() => delete globalThis[key]);
  t.mock.method(console, 'error', () => {});
  const executable = source.replace(/^import[\s\S]*?from '[^']+';\r?\n/gm, '');
  return import(`data:text/javascript;base64,${Buffer.from(`const {${names.join(',')}} = globalThis[${JSON.stringify(key)}];\n${executable}\n//# sourceURL=detail-store-test.js`).toString('base64')}`);
}

test('detail errors persist and an explicit retry clears them and forces refresh', async t => {
  const calls = [];
  const store = await loadStore(t, async (id, excel, refresh) => {
    calls.push(refresh);
    if (!refresh) throw new Error('Offline');
    return { id, phases: [{}] };
  });
  store.characterState.currentCharacterDetails = { id: 'char_A' };
  Object.assign(store.modalState, { isOpen: true, currentView: 'character' });
  await store.refreshCurrentCharacterDetails();
  assert.equal(store.characterState.loadError, true);
  assert.equal(store.characterState.isLoading, false);
  await store.refreshCurrentCharacterDetails(true);
  assert.equal(store.characterState.loadError, false);
  assert.equal(store.characterState.currentCharacterDetails.phases.length, 1);
  assert.deepEqual(calls, [false, true]);
});

test('an older request cannot overwrite a new character or report an error after closing', async t => {
  const pending = new Map();
  const store = await loadStore(t, id => new Promise((resolve, reject) => pending.set(id, { resolve, reject })));
  Object.assign(store.modalState, { isOpen: true, currentView: 'character' });
  store.characterState.currentCharacterDetails = { id: 'char_A' };
  const a = store.refreshCurrentCharacterDetails();
  store.characterState.currentCharacterDetails = { id: 'char_B' };
  const b = store.refreshCurrentCharacterDetails();
  pending.get('char_A').reject(new Error('Late A failure'));
  await a;
  assert.equal(store.characterState.loadError, false);
  assert.equal(store.characterState.isLoading, true);
  pending.get('char_B').resolve({ id: 'char_B', phases: [{}] });
  await b;
  assert.equal(store.characterState.currentCharacterDetails.id, 'char_B');
  const closed = store.refreshCurrentCharacterDetails();
  store.modalState.isOpen = false;
  pending.get('char_B').reject(new Error('Closed'));
  await closed;
  assert.equal(store.characterState.loadError, false);
});

test('album marquee cancels its pending timer and tolerates refs removed before callback', async () => {
  const source = await readFile(new URL('../src/components/AlbumCard.vue', import.meta.url), 'utf8');
  const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import[^;]*;\r?\n/gm, '');
  const refs = [], lifecycle = {};
  let callback, cleared;
  vm.runInNewContext(script, {
    ref: value => { const ref = { value }; refs.push(ref); return ref; },
    onMounted: fn => { lifecycle.mount = fn; }, onBeforeUnmount: fn => { lifecycle.unmount = fn; },
    useI18n: () => ({ t: key => key }), defineProps: () => ({}), defineEmits: () => () => {},
    setTimeout: fn => { callback = fn; return 0; }, clearTimeout: id => { cleared = id; },
  });
  refs[0].value = { clientWidth: 100, style: {} };
  refs[1].value = { scrollWidth: 200, style: {} };
  lifecycle.mount();
  lifecycle.unmount();
  assert.equal(cleared, 0);
  refs.forEach(ref => { ref.value = null; });
  assert.doesNotThrow(() => callback());
});

test('changing servers cannot let a slower previous list overwrite the new server list', async () => {
  const source = await readFile(new URL('../src/components/CharacterList.vue', import.meta.url), 'utf8');
  const functionStart = source.indexOf('const loadCharacters = async () => {');
  const tokenStart = source.indexOf('let characterListLoadToken =');
  const start = tokenStart >= 0 ? tokenStart : functionStart;
  const pending = new Map();
  const state = {
    characters: { value: [] }, isLoading: { value: false }, error: { value: null },
    releaseServer: { value: 'tw' }, avatarIndexMap: { value: new Map() },
    fetchRecruitCharacters: server => new Promise(resolve => pending.set(server, resolve)),
    t: key => key, console: { error() {} },
  };
  vm.runInNewContext(source.slice(start, source.indexOf('onMounted(async () => {', functionStart)) + ';globalThis.load = loadCharacters;', state);
  const old = state.load();
  state.releaseServer.value = 'cn';
  const current = state.load();
  pending.get('cn')([{ id: 'morpheus' }]);
  await current;
  pending.get('tw')([{ id: 'older-tw-only' }]);
  await old;
  assert.equal(state.characters.value[0].id, 'morpheus');
});
