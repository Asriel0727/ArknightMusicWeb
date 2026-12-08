import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function timeline({ mobile = false } = {}) {
  const source = readFileSync(new URL('../src/components/ActivityTimeline.vue', import.meta.url), 'utf8');
  const script = source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import[^;]*;\r?\n/gm, '');
  const lifecycle = {};
  const captured = new Set();
  const element = { scrollLeft: 1000, scrollWidth: 5000, clientWidth: 1000, style: { scrollSnapType: '' },
    setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id), releasePointerCapture: id => captured.delete(id) };
  const context = vm.createContext({
    ref: value => ({ value }), computed: fn => ({ get value() { return fn(); } }),
    defineProps: () => ({ items: [] }), useI18n: () => ({ locale: { value: 'zh-TW' } }),
    watch: () => {}, onMounted: fn => { lifecycle.mount = fn; }, onBeforeUnmount: fn => { lifecycle.unmount = fn; },
    nextTick: async () => {}, window: { matchMedia: () => ({ matches: mobile }), addEventListener() {}, removeEventListener() {} },
  });
  vm.runInContext(`${script}\nthis.handlers = { viewport, startDrag, drag, endDrag, suppressDragClick };`, context);
  const handlers = context.handlers;
  handlers.viewport.value = element;
  return { ...handlers, element, captured, lifecycle };
}
function pointer(overrides = {}) {
  return { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 300, clientY: 200, detail: 1,
    prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...overrides };
}

test('mouse drag changes scroll position and suppresses the release click', () => {
  const t = timeline();
  t.startDrag(pointer());
  const move = pointer({ clientX: 500 });
  t.drag(move);
  assert.equal(t.element.scrollLeft, 800);
  assert.equal(move.prevented, true);
  t.endDrag(pointer({ clientX: 500 }));
  const click = pointer();
  t.suppressDragClick(click);
  assert.equal(click.stopped, true);
  assert.equal(t.captured.size, 0);
  assert.equal(t.element.style.scrollSnapType, '');
});

test('small movements remain clicks and the next real click works after dragging', () => {
  const t = timeline();
  t.startDrag(pointer()); t.drag(pointer({ clientX: 303 })); t.endDrag(pointer());
  const click = pointer(); t.suppressDragClick(click);
  assert.equal(click.stopped, false);
  assert.equal(t.element.scrollLeft, 1000);
  t.startDrag(pointer()); t.drag(pointer({ clientX: 500 })); t.endDrag(pointer());
  t.startDrag(pointer()); t.endDrag(pointer());
  const nextClick = pointer(); t.suppressDragClick(nextClick);
  assert.equal(nextClick.stopped, false);
});

test('touch, mobile mouse and right button keep native behavior', () => {
  for (const [options, event] of [[{}, { pointerType: 'touch' }], [{ mobile: true }, {}], [{}, { button: 2 }]]) {
    const t = timeline(options);
    t.startDrag(pointer(event)); t.drag(pointer({ ...event, clientX: 500 }));
    assert.equal(t.element.scrollLeft, 1000);
    assert.equal(t.captured.size, 0);
  }
});

test('cancellation, pointer mismatch and unmount release drag ownership', () => {
  const t = timeline();
  t.startDrag(pointer()); t.drag(pointer({ clientX: 500 }));
  t.drag(pointer({ pointerId: 2, clientX: 800 }));
  assert.equal(t.element.scrollLeft, 800);
  t.endDrag(pointer({ type: 'pointercancel' }));
  t.drag(pointer({ clientX: 900 }));
  assert.equal(t.element.scrollLeft, 800);
  t.startDrag(pointer()); t.drag(pointer({ clientX: 500 }));
  t.lifecycle.unmount();
  assert.equal(t.captured.size, 0);
  assert.equal(t.element.style.scrollSnapType, '');
});

test('keyboard activation remains available after dragging', () => {
  const t = timeline();
  t.startDrag(pointer()); t.drag(pointer({ clientX: 500 })); t.endDrag(pointer());
  const keyboardClick = pointer({ detail: 0 }); t.suppressDragClick(keyboardClick);
  assert.equal(keyboardClick.stopped, false);
});
