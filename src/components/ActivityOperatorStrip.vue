<template>
  <section class="operator-strip-panel" :class="{ 'is-compact': compact }" :aria-label="label">
    <div class="cast-heading"><strong>{{ label }}</strong><span class="cast-count">{{ String(operators.length).padStart(2, '0') }}</span></div>
      <div v-if="operators.length" ref="strip" class="performer-strip" :class="{ 'is-dragging': isDragging }"
        :style="{ '--visible-portraits': operators.length > (compact ? 2 : 3) ? (compact ? 2.4 : 2.7) : operators.length }"
        @pointerdown="startDrag" @pointermove="drag" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"
        @pointerleave="leaveDrag" @click.capture="suppressDragClick" @dragstart.prevent>
        <button v-for="(operator, index) in operators" :key="operator.key" type="button" class="performer"
          :class="{ 'performer-limited': operator.limited }"
          :aria-disabled="!operator.id" :aria-label="`${operator.name} · ${operator.role}${operator.rateWeight ? ` · ${operator.weightLabel} ×${operator.rateWeight}` : ''} · ${'★'.repeat(operator.rarity)}`"
          :title="operator.name" @click="operator.id && $emit('view-operator', operator.source)">
          <span class="performer-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
          <span v-if="operator.rateWeight" class="performer-weight">{{ operator.weightLabel }} ×{{ operator.rateWeight }}</span>
          <span class="performer-art" :style="portraitStyle(operator)">
            <img v-if="imageUrl(operator)" :key="imageUrl(operator)" :src="imageUrl(operator)" alt="" loading="lazy" draggable="false" @load="portraitLoaded(operator, $event)" @error="imageFailed(operator)">
            <span v-else class="performer-placeholder" aria-hidden="true">◇</span>
          </span>
          <span class="performer-copy">
            <small class="performer-role">{{ operator.role }}</small>
            <strong :title="operator.name">{{ operator.name }}</strong>
            <small class="performer-rarity" aria-hidden="true">{{ '★'.repeat(operator.rarity) }}</small>
          </span>
        </button>
      </div>
      
      <p v-if="operators.length > (compact ? 2 : 3)" class="cast-hint"><span aria-hidden="true">↔</span> {{ dragLabel }}</p>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
defineProps({ operators: { type: Array, required: true }, label: String, compact: Boolean, dragLabel: String });
defineEmits(['view-operator']);
const strip = ref(null);
const failures = ref(new Map());
const isDragging = ref(false);
let dragSession = null;
let suppressClick = false;

function imageUrl(operator) { return operator.images[failures.value.get(operator.key) || 0] || ''; }
function portraitStyle(operator) {
  const frame = operator.framing || { x: -50, y: -22, scale: 1.8 };
  return { '--portrait-x': `${frame.x}%`, '--portrait-y': `${frame.y}%`, '--portrait-height': `${frame.scale * 100}%` };
}
function portraitLoaded(operator, event) {
  const image = event.currentTarget;
  const ratio = image.naturalWidth / image.naturalHeight;
  // Reject low-resolution busts and thumbnails; never mix avatars into this strip.
  if (image.naturalWidth < 512 || image.naturalHeight < 512 || ratio < .8 || ratio > 1.25) imageFailed(operator);
}
function imageFailed(operator) {
  const next = new Map(failures.value);
  next.set(operator.key, (next.get(operator.key) || 0) + 1);
  failures.value = next;
}
function startDrag(event) {
  if (event.isPrimary === false || event.button !== 0) return;
  endDrag();
  suppressClick = false;
  const element = strip.value;
  if (!element) return;
  // Even a strip that fits entirely must distinguish dragging from clicking.
  dragSession = { pointerId: event.pointerId, pointerType: event.pointerType,
    x: event.clientX, y: event.clientY, left: element.scrollLeft, element };
}
function drag(event) {
  const session = dragSession;
  if (!session || event.pointerId !== session.pointerId) return;
  if (session.pointerType === 'mouse' && !(event.buttons & 1)) { endDrag(event); return; }
  const distance = event.clientX - session.x;
  if (!isDragging.value && Math.hypot(distance, event.clientY - session.y) < 6) return;
  if (!isDragging.value) {
    if (session.pointerType === 'mouse') session.element.setPointerCapture(event.pointerId);
    isDragging.value = true;
    suppressClick = true;
  }
  // Touch keeps native horizontal panning; mouse dragging updates scrollLeft.
  if (session.pointerType === 'mouse') {
    event.preventDefault();
    session.element.scrollLeft = session.left - distance;
  }
}
function endDrag(event) {
  const session = dragSession;
  if (!session || (event?.pointerId != null && event.pointerId !== session.pointerId)) return;
  if (event?.type === 'pointerup' && Math.hypot(event.clientX - session.x, event.clientY - session.y) >= 6) suppressClick = true;
  dragSession = null;
  isDragging.value = false;
  if (session.element.hasPointerCapture(session.pointerId)) session.element.releasePointerCapture(session.pointerId);
}
function leaveDrag(event) { if (!isDragging.value) endDrag(event); }
function suppressDragClick(event) {
  if (!suppressClick || (event.detail === 0 && !event.pointerType)) return;
  suppressClick = false;
  event.preventDefault();
  event.stopPropagation();
}
function cancelDrag() { endDrag(); }
onMounted(() => window.addEventListener('blur', cancelDrag));
onBeforeUnmount(() => {
  endDrag();
  window.removeEventListener('blur', cancelDrag);
});
</script>

<style scoped>
.operator-strip-panel{display:flex;flex-direction:column;min-width:0;min-height:0}
.cast-heading{display:flex;align-items:baseline;gap:8px;flex-shrink:0;padding-bottom:8px;margin-bottom:5px;border-bottom:1px solid #729ead25}
.cast-heading strong{font:.85rem/1.4 ui-monospace,monospace;font-weight:400;color:#b3ced9;letter-spacing:.1em}
.cast-count{margin-left:auto;font:.72rem/1.4 ui-monospace,monospace;color:#7097a8}
.performer-strip{display:flex;flex:1;min-height:0;min-width:0;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;touch-action:pan-x;user-select:none;-webkit-user-select:none;cursor:var(--prts-cursor-move,grab)}
.performer-strip::-webkit-scrollbar{display:none}
.performer{position:relative;isolation:isolate;flex:1 0 calc(100% / var(--visible-portraits));min-width:0;height:100%;padding:0;border:0;border-radius:0;background:transparent;color:#d8e8ef;text-align:left;overflow:hidden;cursor:pointer}
.performer+.performer{border-left:1px solid #7ba5b31c}
.performer::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#74a7b515,transparent 65%);clip-path:polygon(15% 0,100% 0,85% 100%,0 100%);transition:background .2s}
.performer::after{content:'';position:absolute;left:12px;right:12px;bottom:0;height:1px;background:#83aebe38}
.performer-weight{position:absolute;z-index:2;right:8px;top:6px;padding:3px 4px;border:1px solid #baa87045;background:#213b43c9;color:#d2bc87;font:.65rem/1.2 ui-monospace,monospace;white-space:nowrap}
.performer-number{position:absolute;z-index:2;top:8px;left:12px;font:.58rem/1 ui-monospace,monospace;color:#8bb2c0}
.performer-art{position:absolute;inset:0 0 100px;overflow:hidden;pointer-events:none}
.performer-art img{position:absolute;top:22%;left:50%;width:auto;max-width:none;height:var(--portrait-height,180%);transform:translate(var(--portrait-x,-50%),var(--portrait-y,-22%));object-fit:contain;filter:drop-shadow(0 7px 9px #06151ca8);transition:translate .25s,filter .25s}
.performer-art::after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,#1b3541 0,transparent 45%)}
.performer-copy{position:absolute;z-index:2;left:12px;right:8px;bottom:9px;display:flex;flex-direction:column;gap:5px}
.performer-role{color:#8cb2c1;font-size:.75rem;letter-spacing:.09em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.performer-limited .performer-role{color:#d2bc87}
.performer-copy strong{font:1.12rem/1.3 Georgia,'Noto Serif TC',serif;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow:hidden;letter-spacing:.04em}
.performer-rarity{font-size:.75rem;letter-spacing:.1em;color:#91bacb}
.performer:hover .performer-art img,.performer:focus-visible .performer-art img{translate:0 -4px;filter:drop-shadow(0 5px 12px #8bcbd52b)}
.performer:hover .performer-copy strong{color:#b4e7ee}.performer:focus-visible{outline:1px solid #94cfdd;outline-offset:-2px}
.performer[aria-disabled=true]{opacity:.6}.performer[aria-disabled=true]:hover .performer-art img{translate:none}
.performer-placeholder{display:grid;place-items:center;width:100%;height:100%;font-size:3rem;color:#6c8c9b4d}
.cast-hint{flex-shrink:0;margin:7px 0 0;text-align:right;font-size:.72rem;color:#7ca3b5;letter-spacing:.05em}.cast-hint>span{margin-right:6px}
.cast-empty{margin:auto;color:#8facb9;font-size:.75rem;line-height:1.8}
.performer-strip.is-dragging,.performer-strip.is-dragging *{cursor:var(--prts-cursor-move,grabbing)!important}

.is-compact .performer-copy strong{font-size:1rem}.is-compact .performer-role{font-size:.72rem}.is-compact .performer-number{font-size:.5rem}
.is-compact .performer-copy{left:8px;gap:4px}.is-compact .performer-art{bottom:100px}
@media(max-width:700px){.performer-copy{left:8px}.performer-copy strong{font-size:1.05rem}.performer-role{font-size:.72rem}.performer-number{left:8px}.is-compact .performer-copy strong{font-size:.95rem}.cast-heading{padding-bottom:5px;margin-bottom:2px}}
@media(prefers-reduced-motion:reduce){.performer-art img,.performer::before{transition:none}.performer:hover .performer-art img{translate:none}}
</style>
