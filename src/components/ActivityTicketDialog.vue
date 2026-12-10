<template>
  <dialog ref="dialog" class="ticket-dialog" :aria-label="`${title} · ${backLabel}`" @cancel.prevent="close" @click.self="close" @keydown="trapFocus">
    <div class="ticket-stage" @click.self="close">
      <div ref="lift" class="ticket-lift" :data-phase="phase">
        <button ref="closeButton" class="ticket-close" type="button" :aria-label="closeLabel" :title="closeLabel" @click="close">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 4v7h7M3 11a9 9 0 1 1 2.64 6.36" />
          </svg>
        </button>
        <div ref="rotor" class="ticket-rotor" :class="{ 'shows-back': showsBack }">
          <div class="ticket-face ticket-front" aria-hidden="true" inert><slot name="front" /></div>
          <section class="ticket-face ticket-back" :inert="phase !== 'ready'" :aria-hidden="phase !== 'ready'">
            <div class="ticket-back-main">
              <div class="ticket-back-heading"><span>{{ title }}</span><strong>{{ backLabel }}</strong></div>
              <div class="ticket-back-content"><slot /></div>
            </div>
            <aside class="ticket-back-stub" aria-hidden="true"><span>EVENT</span><span class="stub-side">RECRUITMENT</span><span>{{ serial }}</span><i></i></aside>
          </section>
        </div>
      </div>
    </div>
  </dialog>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({ title: String, backLabel: String, closeLabel: String, serial: String, origin: Object });
const emit = defineEmits(['closed']);
const dialog = ref(null);
const lift = ref(null);
const rotor = ref(null);
const closeButton = ref(null);
const phase = ref('opening');
const showsBack = ref(false);
const animations = new Set();
let revision = 0;
let disposed = false;
let finished = false;
let previousOverflow;
let motionPreference;
let savedScroll;

function reducedMotion() { return motionPreference?.matches ?? true; }
function cancelAnimations() {
  for (const animation of animations) animation.cancel();
  animations.clear();
}
async function play(element, frames, duration, token) {
  if (disposed || token !== revision) return false;
  if (reducedMotion()) return true;
  const animation = element.animate(frames, { duration, easing: 'cubic-bezier(.22,.7,.25,1)' });
  animations.add(animation);
  try { await animation.finished; }
  catch { return false; } // Cancellation never means successful completion.
  finally { animations.delete(animation); }
  return !disposed && token === revision;
}
function originTransform() {
  const origin = props.origin;
  if (!origin?.isConnected) return 'translateY(20px) scale(.94)';
  const from = origin.getBoundingClientRect();
  // Use the untransformed frame so an interrupted entry can fly straight back.
  const width = lift.value.offsetWidth;
  const height = lift.value.offsetHeight;
  const to = { width, height, left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2 };
  if (!from.width || !from.height || from.bottom < 0 || from.top > window.innerHeight) return 'translateY(20px) scale(.94)';
  return `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}
async function open() {
  const token = ++revision;
  dialog.value.showModal();
  closeButton.value.focus({ preventScroll: true });
  const from = originTransform();
  if (!await play(lift.value, [{ transform: from, opacity: .65 }, { transform: 'none', opacity: 1 }], 260, token)) return;
  if (disposed || token !== revision) return;
  phase.value = 'flipping';
  showsBack.value = true;
  await nextTick();
  if (!await play(rotor.value, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], 520, token)) return;
  phase.value = 'ready';
}
function finish(restoreFocus = true) {
  if (finished || disposed) return;
  finished = true;
  phase.value = 'closed';
  dialog.value?.close();
  emit('closed');
  // Keep both horizontal timeline position and native page scroll unchanged.
  nextTick(() => {
    if (document.querySelector('dialog[open]')) return;
    if (savedScroll?.timeline?.isConnected) savedScroll.timeline.scrollLeft = savedScroll.left;
    if (savedScroll) window.scrollTo(savedScroll.x, savedScroll.y);
    if (restoreFocus && props.origin?.isConnected) props.origin.focus({ preventScroll: true });
  });
}
async function close() {
  if (disposed || finished || phase.value === 'closing') return;
  const token = ++revision;
  const currentRotation = getComputedStyle(rotor.value).transform;
  const currentLift = getComputedStyle(lift.value).transform;
  const entering = phase.value === 'opening';
  // Hold the current lift position when canceling its animation, avoiding a jump.
  lift.value.style.transform = currentLift;
  cancelAnimations();
  phase.value = 'closing';
  showsBack.value = false;
  await nextTick();
  if (!entering && !await play(rotor.value, [{ transform: currentRotation }, { transform: 'rotateY(0deg)' }], 300, token)) return;
  if (!await play(lift.value, [{ transform: currentLift, opacity: 1 }, { transform: originTransform(), opacity: .45 }], 220, token)) return;
  finish();
}
function dismiss() {
  // Operator navigation opens another modal; release this native modal first.
  ++revision;
  cancelAnimations();
  finish(false);
}
function preferenceChanged() {
  if (!reducedMotion() || finished) return;
  ++revision;
  cancelAnimations();
  if (phase.value === 'closing') finish();
  else { showsBack.value = true; phase.value = 'ready'; }
}
function trapFocus(event) {
  if (event.key !== 'Tab') return;
  const elements = [...dialog.value.querySelectorAll('button:not(:disabled),a[href],input,select,[tabindex="0"]')]
    .filter(element => !element.closest('[inert]') && element.getClientRects().length);
  const first = elements[0];
  const last = elements.at(-1);
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}
onMounted(() => {
  const timeline = props.origin?.closest('.timeline-viewport');
  savedScroll = { timeline, left: timeline?.scrollLeft, x: window.scrollX, y: window.scrollY };
  previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionPreference.addEventListener('change', preferenceChanged);
  open();
});
onBeforeUnmount(() => {
  disposed = true;
  ++revision;
  cancelAnimations();
  motionPreference?.removeEventListener('change', preferenceChanged);
  dialog.value?.close();
  document.documentElement.style.overflow = previousOverflow;
});
defineExpose({ close, dismiss });
</script>

<style scoped>
.ticket-dialog{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;margin:0;padding:0;border:0;background:transparent;color:#d9e9ed;overflow:hidden;cursor:var(--prts-cursor-normal,default)}
.ticket-dialog::backdrop{background:#061219c9;backdrop-filter:blur(7px)}
.ticket-stage{display:grid;place-items:center;width:100%;height:100%;padding:32px;box-sizing:border-box;perspective:1800px}
.ticket-lift{position:relative;width:min(1040px,100%);height:auto;aspect-ratio:8/3;max-height:82dvh;transform-origin:center;filter:drop-shadow(0 28px 50px #0008)}
.ticket-close{position:absolute;z-index:5;top:8px;right:10px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:2px;background:transparent;color:#8db3c2;cursor:pointer}
.ticket-close:hover{color:#d1eff5;background:#8bbdc50d}
.ticket-close:focus-visible{color:#d1eff5;outline:1px solid #89cfd7;outline-offset:-5px}
.ticket-rotor{display:grid;width:100%;height:100%;position:relative;transform-style:preserve-3d;transform:rotateY(0deg)}
.ticket-rotor.shows-back{transform:rotateY(180deg)}
.ticket-face{grid-area:1/1;min-width:0;min-height:0;width:100%;height:100%;box-sizing:border-box;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.ticket-front{transform:rotateY(0deg)}
.ticket-front :deep(.event-ticket),.ticket-front :deep(.ticket-open){height:100%;filter:none;transition:none}
.ticket-front :deep(.event-ticket:hover){transform:none}
.ticket-front :deep(.ticket-open){grid-template-columns:minmax(0,1fr) 64px;cursor:inherit}
.ticket-front :deep(.ticket-main){display:flex;flex-direction:column}
.ticket-front :deep(.ticket-art){flex:1;height:auto;min-height:0}
.ticket-front :deep(.ticket-title){font-size:1.8rem}.ticket-front :deep(.ticket-action){display:none}
.ticket-back{transform:rotateY(180deg);display:grid;grid-template-columns:minmax(0,1fr) 64px;background:#1b3541;color:#d6e4e9;border-radius:3px;
  -webkit-mask:radial-gradient(circle 9px at 0 50%,transparent 98%,#000 100%) 0 0/51% 100% no-repeat,radial-gradient(circle 9px at 100% 50%,transparent 98%,#000 100%) 100% 0/51% 100% no-repeat;
  mask:radial-gradient(circle 9px at 0 50%,transparent 98%,#000 100%) 0 0/51% 100% no-repeat,radial-gradient(circle 9px at 100% 50%,transparent 98%,#000 100%) 100% 0/51% 100% no-repeat}
.ticket-back-main{display:flex;flex-direction:column;min-width:0;min-height:0;padding:22px 24px}
.ticket-back-heading{display:flex;flex-direction:row;align-items:baseline;justify-content:space-between;gap:12px;flex-shrink:0;padding:0 0 10px;border-bottom:1px solid #6d99a645}
.ticket-back-heading>span{font-size:.9rem;color:#a5c0cb;letter-spacing:.06em}
.ticket-back-heading>strong{font:1rem/1.4 Georgia,'Noto Serif TC',serif;letter-spacing:.08em}
.ticket-back-content{display:flex;flex:1;min-height:0;overflow:hidden;padding:12px 0 0}
.ticket-back-stub{display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:62px 8px 20px;border-left:2px dashed #8eafb985;background:#102832;color:#a7c9d5;font:.62rem/1.5 ui-monospace,monospace;letter-spacing:.08em}
.stub-side{writing-mode:vertical-rl;letter-spacing:.32em;font-size:.7rem}
.ticket-back-stub>i{width:40px;height:24px;background:repeating-linear-gradient(90deg,#b0cbd2 0 1px,transparent 1px 3px,#b0cbd2 3px 5px,transparent 5px 6px,#b0cbd2 6px 7px,transparent 7px 10px)}
@media(max-width:700px){.ticket-stage{padding:26px 18px}.ticket-lift{height:84dvh}.ticket-close{right:2px;top:6px}.ticket-front :deep(.ticket-open),.ticket-back{grid-template-columns:minmax(0,1fr) 47px}.ticket-back-main{padding:18px 14px}.ticket-back-heading{flex-direction:column;gap:6px}.ticket-back-heading>strong{font-size:1rem}.ticket-back-heading>span{font-size:.85rem}.ticket-back-stub{padding:56px 4px 24px;font-size:.5rem}.ticket-back-stub>i{width:24px;height:22px}.ticket-front :deep(.ticket-title){font-size:1.25rem}}
@media(prefers-reduced-motion:reduce){.ticket-rotor{transition:none}}
</style>
