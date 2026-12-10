import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function ticket({ reduced = false } = {}) {
  const source = readFileSync(new URL('../src/components/ActivityTicketDialog.vue', import.meta.url), 'utf8');
  const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import[^;]*;\r?\n/gm, '');
  const lifecycle = {}, pending = [], emitted = [];
  let focused = 0;
  const preference = { matches: reduced, addEventListener() {}, removeEventListener() {} };
  const root = { style: { overflow: 'auto' } };
  const timeline = { isConnected: true, scrollLeft: 1234 };
  const scrolls = [];
  const origin = { isConnected: true, closest: () => timeline, getBoundingClientRect: () => ({ left: 100, top: 300, width: 384, height: 200, bottom: 500 }), focus: () => { focused++; } };
  const animate = () => {
    let resolve, reject;
    const animation = { finished: new Promise((yes, no) => { resolve = yes; reject = no; }),
      done: false, cancel() { this.done = true; reject(new Error('canceled')); }, complete() { this.done = true; resolve(); } };
    pending.push(animation);
    return animation;
  };
  const element = { animate, style: {}, offsetWidth: 880, offsetHeight: 640, getBoundingClientRect: () => ({ left: 200, top: 100, width: 880, height: 640 }) };
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const context = vm.createContext({
    ref: value => ({ value }), defineProps: () => ({ origin }), defineEmits: () => event => emitted.push(event), defineExpose() {},
    nextTick: fn => Promise.resolve().then(fn), onMounted: fn => { lifecycle.mount = fn; }, onBeforeUnmount: fn => { lifecycle.unmount = fn; },
    window: { matchMedia: () => preference, innerHeight: 1080, innerWidth: 1440, scrollX: 0, scrollY: 200, scrollTo: (...args) => scrolls.push(args) }, document: { documentElement: root, querySelector: () => null },
    getComputedStyle: () => ({ transform: 'matrix(1,0,0,1,0,0)' }),
  });
  vm.runInContext(`${script}\nthis.api = { dialog, lift, rotor, closeButton, phase, showsBack, close, dismiss, preferenceChanged };`, context);
  const api = context.api;
  api.dialog.value = modal; api.lift.value = element; api.rotor.value = element; api.closeButton.value = { focus() {} };
  lifecycle.mount();
  return { ...api, modal, pending, emitted, lifecycle, root, preference, timeline, scrolls, get focused() { return focused; },
    complete() { const animation = pending.find(animation => !animation.done); assert.ok(animation, 'expected a pending animation'); animation.complete(); } };
}
async function flush() { for (let i = 0; i < 12; i++) await Promise.resolve(); }

test('ticket finishes lift and flip before enabling its back, then closes once', async () => {
  const t = ticket();
  assert.equal(t.phase.value, 'opening');
  t.complete(); await flush();
  assert.equal(t.phase.value, 'flipping');
  t.complete(); await flush();
  assert.equal(t.phase.value, 'ready');
  t.timeline.scrollLeft = 1300;
  t.close(); t.close();
  await flush(); t.complete(); await flush(); t.complete(); await flush();
  assert.deepEqual(t.emitted, ['closed']);
  assert.equal(t.modal.open, false);
  assert.equal(t.focused, 1);
  assert.equal(t.timeline.scrollLeft, 1234);
  assert.deepEqual(t.scrolls, [[0, 200]]);
  t.lifecycle.unmount();
  assert.equal(t.root.style.overflow, 'auto');
});

test('closing during entry cancels the old completion and never opens the back', async () => {
  const t = ticket();
  t.close(); await flush();
  assert.equal(t.pending[0].done, true);
  assert.equal(t.phase.value, 'closing');
  t.complete(); await flush();
  assert.equal(t.showsBack.value, false);
  assert.equal(t.phase.value, 'closed');
  assert.deepEqual(t.emitted, ['closed']);
  t.lifecycle.unmount();
});

test('unmount during a flip cancels all work without emitting normal completion', async () => {
  const t = ticket();
  t.complete(); await flush();
  assert.equal(t.phase.value, 'flipping');
  t.lifecycle.unmount(); await flush();
  assert.ok(t.pending.every(animation => animation.done));
  assert.notEqual(t.phase.value, 'ready');
  assert.deepEqual(t.emitted, []);
  assert.equal(t.root.style.overflow, 'auto');
});

test('reduced motion opens the reverse and closes without animation waits', async () => {
  const t = ticket({ reduced: true }); await flush();
  assert.equal(t.phase.value, 'ready');
  assert.equal(t.pending.length, 0);
  await t.close(); await flush();
  assert.deepEqual(t.emitted, ['closed']);
  t.lifecycle.unmount();
});

test('operator navigation dismisses the native modal before a later completion', async () => {
  const t = ticket();
  t.complete(); await flush();
  t.dismiss(); await flush();
  assert.equal(t.modal.open, false);
  assert.equal(t.focused, 0);
  assert.deepEqual(t.emitted, ['closed']);
  assert.ok(t.pending.every(animation => animation.done));
  t.lifecycle.unmount();
});

test('turning reduced motion on mid-flight settles the current operation', async () => {
  const t = ticket();
  t.preference.matches = true; t.preferenceChanged(); await flush();
  assert.equal(t.phase.value, 'ready');
  assert.equal(t.showsBack.value, true);
  assert.ok(t.pending.every(animation => animation.done));
  await t.close(); await flush();
  assert.deepEqual(t.emitted, ['closed']);
  t.lifecycle.unmount();
});
