<template>
  <section class="timeline" :class="{ 'timeline-preview': preview }" :aria-label="label">
    <header class="timeline-toolbar">
      <div><span class="timeline-eyebrow">{{ preview ? text.preview : text.archive }}</span><p>{{ text.hint }}</p></div>
    </header>
    <div ref="viewport" class="timeline-viewport" :class="{ 'is-dragging': isDragging }" tabindex="0" :aria-label="text.hint"
      @pointerdown="startDrag" @pointermove="drag" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"
      @pointerleave="leaveDrag" @click.capture="suppressDragClick" @dragstart.prevent
      @keydown.self.left.prevent="move(-1)" @keydown.self.right.prevent="move(1)">
      <ol class="timeline-track">
        <li v-for="(activity, index) in items" :key="activity.window.id" class="timeline-event" :class="{ 'event-below': index % 2, 'event-visible': visibleIds.has(String(activity.window.id)) }" :data-event-id="activity.window.id">
          <svg class="timeline-wave wave-desktop" viewBox="0 0 356 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50 C89 116 267 -16 356 50" /></svg>
          <svg class="timeline-wave wave-mobile" viewBox="0 0 36 100" preserveAspectRatio="none" aria-hidden="true"><path d="M18 0 C-2 25 38 75 18 100" /></svg>
          <span class="timeline-node" aria-hidden="true"></span>
          <time class="timeline-date" :datetime="activity.window.start_at">{{ dateLabel(activity.window.start_at) }}</time>
          <div class="timeline-card"><slot :activity="activity" /></div>
        </li>
      </ol>
    </div>
    <div class="timeline-footer"><span>{{ text.past }}</span><span>{{ items.length }} {{ text.events }}</span><span>{{ text.recent }}</span></div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({ items: { type: Array, required: true }, label: { type: String, required: true }, preview: Boolean });
const { locale } = useI18n();
const viewport = ref(null);
const visibleIds = ref(new Set());
const isDragging = ref(false);
let dragSession = null;
let suppressClick = false;
let observer;
let disposed = false;
const TEXT = {
  'zh-TW': { archive: '活動紀事', preview: '陸服未來視', hint: '沿時間軸探索活動 · 左右滑動查看活動', past: '較早', recent: '較新', events: '個活動' },
  'zh-CN': { archive: '活动纪事', preview: '国服未来视', hint: '沿时间轴探索活动 · 左右滑动查看活动', past: '较早', recent: '较新', events: '个活动' },
  en: { archive: 'EVENT CHRONICLE', preview: 'CN PREVIEW', hint: 'Explore the timeline · Swipe horizontally to browse', past: 'EARLIER', recent: 'LATER', events: 'events' },
};
const text = computed(() => TEXT[locale.value] || TEXT.en);
function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}
function move(direction) {
  const element = viewport.value;
  if (!element) return;
  element.scrollBy({ left: direction * 356 * Math.max(1, Math.floor(element.clientWidth / 356)), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
function startDrag(event) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || window.matchMedia('(max-width: 700px)').matches) return;
  endDrag();
  suppressClick = false;
  const element = viewport.value;
  if (!element || element.scrollWidth <= element.clientWidth) return;
  dragSession = { pointerId: event.pointerId, x: event.clientX, scrollLeft: element.scrollLeft, element, snap: element.style.scrollSnapType };
}
function drag(event) {
  const session = dragSession;
  if (!session || event.pointerId !== session.pointerId) return;
  if (!(event.buttons & 1)) { endDrag(); return; }
  const distance = event.clientX - session.x;
  if (!isDragging.value && Math.abs(distance) < 6) return;
  if (!isDragging.value) {
    isDragging.value = true;
    suppressClick = true;
    // Capture only after dragging starts so ordinary card clicks keep their target.
    session.element.setPointerCapture(event.pointerId);
    session.element.style.scrollSnapType = 'none';
  }
  event.preventDefault();
  session.element.scrollLeft = session.scrollLeft - distance;
}
function endDrag(event) {
  const session = dragSession;
  if (!session || (event && event.pointerId !== session.pointerId)) return;
  dragSession = null;
  isDragging.value = false;
  session.element.style.scrollSnapType = session.snap;
  if (session.element.hasPointerCapture(session.pointerId)) session.element.releasePointerCapture(session.pointerId);
}
function leaveDrag(event) {
  if (!isDragging.value) endDrag(event);
}
function suppressDragClick(event) {
  // Keyboard clicks have detail=0 and must remain available after a drag.
  if (!suppressClick || event.detail === 0) return;
  suppressClick = false;
  event.preventDefault();
  event.stopPropagation();
}
async function observeEvents(resetPosition = false) {
  endDrag();
  observer?.disconnect();
  await nextTick();
  if (disposed || !viewport.value) return;
  observer?.disconnect();
  const element = viewport.value;
  if (resetPosition) {
    // Desktop opens near the latest event; mobile keeps native page scrolling.
    element.scrollLeft = window.matchMedia('(max-width: 700px)').matches || props.preview ? 0 : element.scrollWidth;
  }
  visibleIds.value = new Set();
  observer = new IntersectionObserver((entries) => {
    const next = new Set(visibleIds.value);
    for (const entry of entries) {
      const id = entry.target.dataset.eventId;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.15) next.add(id);
      else next.delete(id);
    }
    visibleIds.value = next;
  }, { threshold: [0, 0.15] });
  // The viewport clips horizontally on desktop; the browser viewport also
  // accounts for native vertical page scrolling on mobile.
  element.querySelectorAll('.timeline-event').forEach((event) => observer.observe(event));
}
watch(() => props.items, () => observeEvents(true));
onMounted(() => {
  observeEvents(true);
  window.addEventListener('blur', cancelDrag);
});
function cancelDrag() { endDrag(); }
onBeforeUnmount(() => {
  disposed = true;
  endDrag();
  window.removeEventListener('blur', cancelDrag);
  observer?.disconnect();
});
</script>

<style scoped>
.timeline{--timeline-accent:var(--primary-color,#58a6ff);min-width:0;border-top:1px solid rgba(255,255,255,.12);border-bottom:1px solid rgba(255,255,255,.08);background:radial-gradient(ellipse at 50% 50%,rgba(55,115,175,.09),transparent 70%)}
.timeline-preview{--timeline-accent:#d4b65c}
.timeline-toolbar{position:static;z-index:auto;box-sizing:border-box;width:auto;margin:0;background:transparent;backdrop-filter:none;box-shadow:none;text-align:left;display:flex;flex-direction:row;justify-content:space-between;align-items:center;gap:16px;padding:22px 8px 0}
.timeline-eyebrow{color:var(--timeline-accent);font-size:.78rem;letter-spacing:.16em;font-weight:700}
.timeline-toolbar p{margin:7px 0 0;color:var(--text-secondary);font-size:.8rem}
.timeline-viewport{overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:var(--timeline-accent) transparent;overscroll-behavior-x:contain}
.timeline-viewport:focus-visible{outline:2px solid var(--timeline-accent);outline-offset:3px}
@media(min-width:701px){
  .timeline-viewport{user-select:none;-webkit-user-select:none;cursor:var(--prts-cursor-move,grab)}
  .timeline-viewport :deep(img){-webkit-user-drag:none}
  .timeline-viewport.is-dragging,.timeline-viewport.is-dragging :deep(*){cursor:var(--prts-cursor-move,grabbing)!important}
}
.timeline-track{display:flex;width:max-content;margin:0;padding:0 20px;list-style:none}
.timeline-event{position:relative;flex:0 0 356px;width:356px;height:700px;scroll-snap-align:center}
.timeline-wave{position:absolute;pointer-events:none;fill:none;stroke:var(--timeline-accent);stroke-width:1.4;opacity:.5}
.wave-desktop{left:0;top:300px;width:100%;height:100px}
.timeline-preview .timeline-wave{stroke-dasharray:5 6}
.wave-mobile{display:none}
.timeline-node{position:absolute;left:calc(50% - 5px);top:345px;width:10px;height:10px;border:2px solid var(--timeline-accent);border-radius:50%;background:#101823;box-shadow:0 0 0 6px rgba(105,150,195,.08);box-sizing:border-box}
.timeline-date{position:absolute;top:374px;left:0;width:100%;text-align:center;font-size:.8rem;color:var(--text-secondary);letter-spacing:.04em}
.event-below .timeline-date{top:311px}
.timeline-card{position:absolute;left:18px;right:18px;bottom:400px;opacity:0;transform:translateY(12px);transition:opacity .4s ease,transform .4s ease}
.timeline-card::after{content:'';position:absolute;left:50%;top:100%;height:50px;width:1px;background:linear-gradient(var(--timeline-accent),transparent);opacity:.45;pointer-events:none}
.event-below .timeline-card{bottom:auto;top:400px;transform:translateY(-12px)}
.event-below .timeline-card::after{top:auto;bottom:100%;background:linear-gradient(transparent,var(--timeline-accent))}
.event-visible .timeline-card,.timeline-event:focus-within .timeline-card{opacity:1;transform:none}
.timeline-footer{display:flex;justify-content:space-between;gap:12px;padding:16px 8px;color:var(--text-secondary);font-size:.7rem;letter-spacing:.1em}
@media(max-width:700px){
  .timeline-toolbar{padding:18px 0}.timeline-toolbar p{display:none}
  .timeline-viewport{overflow:visible}.timeline-track{display:block;width:auto;padding:0;overflow:hidden}
  .timeline-event{width:100%;height:auto;min-height:300px;padding:36px 0 24px 42px;box-sizing:border-box}
  .wave-desktop{display:none}.wave-mobile{display:block;left:0;top:0;width:36px;height:100%}
  .timeline-node{left:13px;top:calc(50% - 5px)}
  .timeline-date,.event-below .timeline-date{top:12px;left:44px;width:auto;text-align:left;font-size:.75rem}
  .timeline-card,.event-below .timeline-card{position:relative;inset:auto;transform:translateY(12px)}
  .event-visible .timeline-card,.timeline-event:focus-within .timeline-card{transform:none}
  .timeline-card::after,.event-below .timeline-card::after{top:50%;bottom:auto;left:-24px;width:24px;height:1px;background:var(--timeline-accent)}
}
@media(prefers-reduced-motion:reduce){.timeline-card,.event-below .timeline-card{opacity:1;transform:none;transition:none}}
</style>
