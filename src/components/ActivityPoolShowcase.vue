<template>
  <article class="pool-showcase" :class="{ 'has-no-cast': !leads.length && !legacy.length }">
    <div class="showcase-meta">
      <img v-if="image" class="showcase-banner" :src="image" alt="" @error="$emit('image-error', image)">
      <div class="meta-copy">
        <span class="meta-kicker">RECRUITMENT / {{ kind }}</span>
        <h2 :title="name">{{ name }}</h2>
        <span class="meta-rule" aria-hidden="true"></span>
        <p v-if="period" class="meta-period" :title="period"><span>{{ periodLabel }}</span>{{ period }}</p>
        <div v-if="support.length" class="support-cast">
          <span class="support-label">{{ labels.support }}</span>
          <div class="support-list">
            <button v-for="operator in support" :key="operator.key" type="button" :aria-disabled="!operator.id" :title="operator.name"
              @click="operator.id && $emit('view-operator', operator.source)">
              <img v-if="operator.avatar" :src="operator.avatar" alt="" @error="$event.target.style.visibility = 'hidden'">
              <span><strong>{{ operator.name }}</strong><small>{{ '★'.repeat(operator.rarity) }}</small></span>
            </button>
          </div>
        </div>
        <span class="meta-edition" aria-hidden="true">ARKNIGHTS · EVENT TICKET</span>
      </div>
    </div>
    <div v-if="leads.length || legacy.length" class="showcase-cast" :class="{ 'has-legacy': leads.length && legacy.length }">
      <ActivityOperatorStrip v-if="leads.length" :operators="leads" :label="labels.current" :drag-label="dragLabel"
        @view-operator="$emit('view-operator', $event)" />
      <ActivityOperatorStrip v-if="legacy.length" :operators="legacy" :label="labels.legacy" :drag-label="dragLabel" compact
        @view-operator="$emit('view-operator', $event)" />
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ActivityOperatorStrip from './ActivityOperatorStrip.vue';
const props = defineProps({ name: String, kind: String, image: String, period: String, periodLabel: String,
  operators: { type: Array, default: () => [] }, dragLabel: String });
defineEmits(['view-operator', 'image-error']);
const { locale } = useI18n();
const TEXT = {
  'zh-TW': { current: '當期主角', legacy: '歷代限定', support: '其他 UP' },
  'zh-CN': { current: '当期主角', legacy: '历代限定', support: '其他 UP' },
  en: { current: 'FEATURED', legacy: 'RETURNING LIMITED', support: 'ALSO FEATURED' },
};
const labels = computed(() => TEXT[locale.value] || TEXT.en);
const legacy = computed(() => props.operators.filter(operator => operator.limitedRole === 'legacy'));
const leads = computed(() => {
  const current = props.operators.filter(operator => operator.limitedRole !== 'legacy');
  const sixStars = current.filter(operator => operator.rarity >= 6 && operator.featured !== 'secondary');
  return sixStars.length ? sixStars : current;
});
const support = computed(() => props.operators.filter(operator => operator.limitedRole !== 'legacy' && !leads.value.includes(operator)));
</script>

<style scoped>
.pool-showcase{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.65fr);height:100%;min-width:0;min-height:0;gap:24px}
.showcase-meta{position:relative;isolation:isolate;overflow:hidden;min-width:0;border-right:1px solid #84b3c040;padding-right:22px}
.showcase-banner{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.2;filter:saturate(.65);z-index:-2}
.showcase-meta::after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#142e3acc,#1b3541d9 85%),linear-gradient(0deg,#1b3541,transparent 80%)}
.meta-copy{position:relative;display:flex;flex-direction:column;align-items:flex-start;height:100%;padding:4px 0;box-sizing:border-box}
.meta-kicker{font: .75rem/1.4 ui-monospace,monospace;letter-spacing:.12em;color:#8bb3c3}
.meta-copy h2{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:8px 0 10px;font:clamp(1.3rem,2.5vw,1.8rem)/1.2 Georgia,'Noto Serif TC',serif;letter-spacing:.06em;color:#e1edf1}
.meta-rule{width:38px;height:2px;flex-shrink:0;background:#80c4d1}
.meta-period{margin:auto 0 0;padding-top:10px;font:.8rem/1.5 ui-monospace,monospace;color:#aec6d0;overflow-wrap:anywhere}
.meta-period>span{display:block;margin-bottom:4px;font-size:.72rem;letter-spacing:.1em;color:#7ca6b8}
.meta-edition{display:none;margin-top:10px;color:#688c9c;font:.48rem/1.4 ui-monospace,monospace;letter-spacing:.15em}
.showcase-cast{display:grid;grid-template-columns:1fr;min-width:0;min-height:0;gap:18px}
.showcase-cast.has-legacy{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}
.pool-showcase{grid-template-columns:minmax(0,.8fr) minmax(0,1.8fr)}
.pool-showcase.has-no-cast{grid-template-columns:1fr}
.support-cast{margin-top:10px;flex-shrink:0;max-width:100%;width:100%}.support-label{display:block;color:#7ca6b8;font-size:.75rem;letter-spacing:.1em;margin-bottom:5px}
.support-list{display:flex;gap:12px;overflow-x:auto;scrollbar-width:none}.support-list::-webkit-scrollbar{display:none}
.support-list button{display:flex;align-items:center;gap:6px;flex-shrink:0;padding:0;border:0;background:transparent;color:#bdd5df;text-align:left}
.support-list img{width:34px;height:34px;object-fit:cover;border-radius:2px}.support-list button>span{display:flex;flex-direction:column;gap:3px}
.support-list strong{font-size:.9rem;font-weight:400}.support-list small{font-size:.72rem;letter-spacing:.08em;color:#8cb6c7}
.support-list button[aria-disabled=true]{opacity:.6}
@media(min-width:701px) and (max-width:1000px){
  .pool-showcase{gap:14px}.showcase-meta{padding-right:14px}.meta-copy{padding:4px 0}
  .meta-copy h2{font-size:1.3rem;-webkit-line-clamp:2;margin:8px 0}.meta-rule,.meta-edition{display:none}
  .meta-period{font-size:.75rem;line-height:1.5;padding-top:8px}.performer-copy strong{font-size:.85rem}
}
@media(max-width:700px){
  .pool-showcase{grid-template-columns:1fr;grid-template-rows:170px minmax(0,1fr);gap:14px}
  .showcase-meta{padding:0 0 12px;border-right:0;border-bottom:1px solid #84b3c040}.meta-copy{padding:4px 0;display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;align-content:start}
  .meta-kicker{grid-column:1/-1}.meta-copy h2{font-size:1.4rem;margin:4px 0;grid-column:1/-1;-webkit-line-clamp:1}.meta-rule,.meta-edition{display:none}
  .meta-period{grid-column:1/-1;font-size:.75rem;padding:0;margin:0;line-height:1.5;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.meta-period>span{display:none}
  .support-cast{grid-column:1/-1;margin:0}.support-list img{width:30px;height:30px}.support-list strong{font-size:.85rem}
  .showcase-cast.has-legacy{grid-template-columns:1fr;grid-template-rows:minmax(0,1.2fr) minmax(0,1fr);gap:12px}
}

</style>
