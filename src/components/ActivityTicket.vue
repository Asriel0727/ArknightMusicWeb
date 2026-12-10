<template>
  <article class="event-ticket" :class="{ 'ticket-preview': previewLabel }">
    <component :is="interactive ? 'button' : 'div'" class="ticket-open" :type="interactive ? 'button' : undefined" :aria-label="interactive ? `${title} · ${openLabel}` : undefined" @click="interactive && $emit('open', $event)">
      <span class="ticket-main">
        <span class="ticket-art">
          <img :src="image" alt="" loading="lazy" draggable="false" @error="$emit('image-error', image)">
          <span v-if="classification" class="ticket-category">{{ classification }}</span>
          <span v-if="previewLabel" class="ticket-preview-label">{{ previewLabel }}</span>
        </span>
        <span class="ticket-copy">
          <strong class="ticket-title">{{ title }}</strong>
          <span class="ticket-bottom"><span class="ticket-period">{{ period }}</span><span class="ticket-action">{{ openLabel }} <span aria-hidden="true">↗</span></span></span>
        </span>
      </span>
      <span class="ticket-stub" aria-hidden="true">
        <span class="stub-year">{{ dateParts.year }}</span>
        <span class="stub-month">{{ dateParts.month }}</span>
        <span class="stub-day">{{ dateParts.day }}</span>
        <span class="stub-caption">EVENT</span>
        <span class="stub-number">{{ serial }}</span>
        <span class="stub-barcode"></span>
      </span>
    </component>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  title: { type: String, required: true }, image: { type: String, required: true },
  start: String, end: String, serial: String, classification: String,
  interactive: { type: Boolean, default: true }, previewLabel: String, openLabel: { type: String, required: true },
});
defineEmits(['open', 'image-error']);
const { locale } = useI18n();
const dateParts = computed(() => {
  const date = new Date(props.start);
  if (Number.isNaN(date.getTime())) return { year: '—', month: '—', day: '—' };
  const parts = new Intl.DateTimeFormat('en', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
});
const period = computed(() => {
  const start = new Date(props.start);
  const end = new Date(props.end);
  const format = (date, year) => new Intl.DateTimeFormat(locale.value, { ...(year ? { year: 'numeric' } : {}), month: '2-digit', day: '2-digit' }).format(date);
  if (Number.isNaN(start.getTime())) return '—';
  if (!props.end || Number.isNaN(end.getTime())) return `${format(start, false)} —`;
  const crossesYear = start.getFullYear() !== end.getFullYear();
  return `${format(start, crossesYear)} — ${format(end, crossesYear)}`;
});
</script>

<style scoped>
.event-ticket{--ticket-paper:#1b3541;--ticket-ink:#d6e4e9;position:relative;filter:drop-shadow(0 10px 12px rgba(0,0,0,.22));transition:filter .2s,transform .2s}
.ticket-open{display:grid;grid-template-columns:minmax(0,1fr) 66px;position:relative;isolation:isolate;width:100%;padding:0;border:0;border-radius:3px;background:var(--ticket-paper);color:var(--ticket-ink);text-align:left;font:inherit;cursor:pointer;
  /* Two genuine transparent cutouts, rather than circles painted to match a background. */
  -webkit-mask:radial-gradient(circle 8px at 0 50%,transparent 98%,#000 100%) 0 0/51% 100% no-repeat,radial-gradient(circle 8px at 100% 50%,transparent 98%,#000 100%) 100% 0/51% 100% no-repeat;
  mask:radial-gradient(circle 8px at 0 50%,transparent 98%,#000 100%) 0 0/51% 100% no-repeat,radial-gradient(circle 8px at 100% 50%,transparent 98%,#000 100%) 100% 0/51% 100% no-repeat}
.ticket-open::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.07;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Cpath fill='%23808080' filter='url(%23n)' opacity='.4' d='M0 0h160v160H0z'/%3E%3C/svg%3E")}
.event-ticket:hover{transform:translateY(-2px);filter:drop-shadow(0 10px 18px rgba(83,192,207,.18))}
.event-ticket:focus-within{outline:2px solid #8ae5e7;outline-offset:5px;border-radius:3px}
.ticket-open:focus-visible{outline:none}
.ticket-main{display:block;min-width:0}
.ticket-art{display:block;position:relative;height:124px;overflow:hidden;background:#aebec1}
.ticket-art img{display:block;width:100%;height:100%;object-fit:cover;object-position:center}
.ticket-art::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 28px rgba(11,33,43,.15);pointer-events:none}
.ticket-category,.ticket-preview-label{position:absolute;top:10px;left:12px;padding:4px 7px;border:1px solid #ffffff45;background:#112a32db;color:#f1eee4;font-size:.62rem;letter-spacing:.08em;line-height:1.2}
.ticket-preview-label{top:auto;bottom:8px;background:#493c1ce8;color:#ffe0a1;border-color:#cda96088}
.ticket-copy{display:grid;gap:10px;min-height:76px;box-sizing:border-box;padding:12px 14px 13px}
.ticket-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-family:Georgia,'Noto Serif TC','Songti TC',serif;font-size:1.18rem;line-height:1.3;letter-spacing:.06em}
.ticket-bottom{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px}
.ticket-period{color:#a2bcc7;font: .7rem/1.4 ui-monospace,monospace;font-variant-numeric:tabular-nums}
.ticket-action{color:#8ec9d4;font-size:.68rem;white-space:nowrap;letter-spacing:.04em}.ticket-action>span{margin-left:4px}
.ticket-stub{display:flex;min-width:0;flex-direction:column;align-items:center;justify-content:center;padding:12px 7px 14px;border-left:2px dashed #62879380;background:#102832;color:#c4dbe3;box-sizing:border-box}
.stub-year{font: .62rem/1.4 ui-monospace,monospace;letter-spacing:.12em;color:#a2c0ca;margin-bottom:6px}
.stub-month,.stub-day{font:2rem/1 Georgia,serif;letter-spacing:-.04em}.stub-month{padding-bottom:4px;border-bottom:1px solid #93bac180}.stub-day{padding-top:4px}
.stub-caption{margin-top:15px;font: .5rem/1.5 ui-monospace,monospace;letter-spacing:.14em}
.stub-number{max-width:100%;overflow:hidden;text-overflow:ellipsis;font:.52rem/1.7 ui-monospace,monospace;color:#a2c0ca}
.stub-barcode{width:34px;height:19px;margin-top:5px;opacity:.75;background:repeating-linear-gradient(90deg,#b0cbd2 0 1px,transparent 1px 3px,#b0cbd2 3px 5px,transparent 5px 6px,#b0cbd2 6px 7px,transparent 7px 10px)}
.ticket-preview{--ticket-paper:#1b3541}.ticket-preview .ticket-stub{border-left-color:#b9ab7180}
@media(max-width:700px){.ticket-open{grid-template-columns:minmax(0,1fr) 57px}.ticket-art{height:auto;aspect-ratio:2.15}.ticket-copy{padding:11px 12px;gap:8px}.ticket-title{font-size:1.05rem}.stub-month,.stub-day{font-size:1.8rem}.ticket-period{font-size:.64rem}.ticket-action{font-size:.64rem}.ticket-category{font-size:.58rem}}
@media(prefers-reduced-motion:reduce){.event-ticket{transition:none}.event-ticket:hover{transform:none}}
</style>
