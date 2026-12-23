<template>
  <Teleport to="body">
    <dialog
      v-if="visible"
      ref="dialog"
      class="christmas-easter-egg"
      aria-labelledby="christmas-greeting"
      @cancel.prevent="close"
    >
      <button
        type="button"
        class="christmas-close"
        aria-label="Skip Christmas animation"
        autofocus
        @click="close"
      >×</button>
      <div class="christmas-scene">
        <canvas ref="canvas" aria-hidden="true"></canvas>
        <h1 id="christmas-greeting" :class="{ 'is-assembled': assembled }">Merry Christmas</h1>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup>
import { nextTick, onMounted, onBeforeUnmount, ref } from 'vue';

const STORAGE_KEY_PREFIX = 'arknight-music:christmas-easter-egg:seen-year';
const LEGACY_STORAGE_KEY = 'arknight-music:christmas-easter-egg:seen';
const DURATION = 11500;
const TRUNK_AT = 0.35;
const BRANCHES_AT = 0.8;
const GIFTS_AT = 4;
const ORNAMENTS_AT = 5.35;
const LIGHTS_AT = 6.95;
const STAR_AT = 8.75;
const GREETING_AT = 9.35;
const WIDTH = 480;
const HEIGHT = 480;
const CELL = 7;
const TURN = Math.PI * 2;
const GREENS = ['#174736', '#24674a', '#318257', '#45a96b', '#6eca83'];
const ORNAMENT_COLORS = ['#ff6558', '#f9c95c', '#bde6ff', '#7c9fff'];
const GIFTS = [
  { columns: 7, rows: 6, color: '#739aff', side: '#344a9b' },
  { columns: 7, rows: 5, color: '#f47869', side: '#8d2e42' },
  { columns: 6, rows: 6, color: '#78bd9f', side: '#306d5f' },
  { columns: 6, rows: 4, color: '#efbf62', side: '#967032' },
  { columns: 5, rows: 5, color: '#cf98e9', side: '#754b91' },
];
const LEAF_GLYPHS = 'xv&%#w';
const visible = ref(false);
const assembled = ref(false);
const dialog = ref(null);
const canvas = ref(null);
let frameId;
let closeTimer;

function close() {
  cancelAnimationFrame(frameId);
  clearTimeout(closeTimer);
  if (dialog.value?.open) dialog.value.close();
  visible.value = false;
}

function reveal(seconds, start, duration) {
  const progress = Math.max(0, Math.min(1, (seconds - start) / duration));
  return progress * progress * (3 - 2 * progress);
}

function treeRadius(height) {
  const tierPosition = height * 5;
  const tierIndex = Math.min(Math.floor(tierPosition), 4);
  return 4 + height * (115 + 37 * (tierPosition - tierIndex));
}

function createTree() {
  const points = [];
  for (let row = 0; row <= 46; row++) {
    const height = row / 46;
    const radius = treeRadius(height);
    const count = Math.ceil(TURN * radius / 4.5);
    for (let i = 0; i < count; i++) {
      const angle = (i + Math.random()) / count * TURN;
      const r = radius * (0.84 + Math.random() * 0.19);
      const ornament = Math.random() < 0.055;
      points.push({
        x: Math.cos(angle) * r,
        y: 99 + row * CELL + Math.random() * 4,
        z: Math.sin(angle) * r,
        glyph: LEAF_GLYPHS[Math.floor(Math.random() * LEAF_GLYPHS.length)],
        ornamentColor: ornament ? ORNAMENT_COLORS[Math.floor(Math.random() * ORNAMENT_COLORS.length)] : null,
        ornamentAt: ORNAMENTS_AT + Math.random() * 1.3,
        shade: Math.random(),
        phase: Math.random() * TURN,
        appearsAt: BRANCHES_AT + (1 - height) * 2.85 + Math.random() * 0.25,
      });
    }
  }
  return points;
}

function drawStar(ctx) {
  const outline = new Path2D();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5 - Math.PI / 2;
    const radius = i % 2 === 0 ? 42 : 19;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  ctx.save();
  ctx.translate(WIDTH / 2, 65);
  ctx.clip(outline);
  ctx.fillStyle = '#ffe368';
  for (let y = -42; y <= 42; y += CELL) {
    for (let x = -42; x <= 42; x += CELL) ctx.fillText('#', x, y);
  }
  ctx.restore();
}

function drawGifts(ctx, gifts, inFront) {
  for (const gift of gifts) {
    if ((gift.depth >= 0) !== inFront) continue;
    const { x, y, scale, columns, rows, color, side, opacity } = gift;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = opacity;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const ribbon = col === Math.floor(columns / 2) || row === 1;
        ctx.fillStyle = ribbon ? '#ffe7ac' : col >= columns - 2 ? side : color;
        ctx.fillText(ribbon ? '+' : row === 0 ? '#' : 'x', (col - (columns - 1) / 2) * CELL, (row - rows + 1) * CELL);
      }
    }
    ctx.fillStyle = '#ffe7ac';
    ctx.fillText('><', 0, -rows * CELL);
    ctx.restore();
  }
}

function createLightHalo() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 48;
  const ctx = surface.getContext('2d');
  const glow = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  glow.addColorStop(0, '#fff8be');
  glow.addColorStop(0.14, '#ffdc78d9');
  glow.addColorStop(0.45, '#ffac4438');
  glow.addColorStop(1, '#ff8c0000');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 48, 48);
  return surface;
}

function drawLights(ctx, lights, halo, seconds, cos, sin, cells, columns) {
  if (seconds <= LIGHTS_AT) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const light of lights) {
    const ignition = reveal(seconds, light.at, 0.25);
    if (ignition === 0) break;
    const depth = light.x * sin + light.z * cos;
    const perspective = 850 / (850 - depth);
    const x = WIDTH / 2 + (light.x * cos - light.z * sin) * perspective;
    const y = 240 + (light.y - 240) * perspective;
    const cell = cells[Math.round(y / CELL) * columns + Math.round(x / CELL)];
    if (cell && cell.depth > depth + 12) continue;
    const pulse = 0.78 + 0.22 * Math.cos(seconds * 4 - light.at * 8);
    const diameter = (20 + pulse * 8) * perspective;
    ctx.globalAlpha = ignition * pulse * (depth < 0 ? 0.4 : 1);
    ctx.drawImage(halo, x - diameter / 2, y - diameter / 2, diameter, diameter);
    ctx.fillStyle = '#fff9d9';
    ctx.fillText(light.sparkle ? '+' : '·', x, y);
  }
  ctx.restore();
}

function createRenderer(surface, ctx) {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  surface.width = WIDTH * scale;
  surface.height = HEIGHT * scale;
  ctx.setTransform(surface.width / WIDTH, 0, 0, surface.height / HEIGHT, 0, 0);
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tree = createTree();
  const halo = createLightHalo();
  const lights = Array.from({ length: 112 }, (_, i) => {
    const progress = i / 111;
    const height = 0.94 - 0.88 * progress;
    const angle = progress * TURN * 4.3;
    const radius = treeRadius(height) + 5;
    return {
      x: Math.cos(angle) * radius,
      y: 101 + height * 46 * CELL,
      z: Math.sin(angle) * radius,
      at: LIGHTS_AT + progress * 1.52,
      sparkle: i % 7 === 0,
    };
  });
  const sky = Array.from({ length: 160 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    phase: Math.random() * TURN,
  }));
  const columns = Math.ceil(WIDTH / CELL);
  const cells = Array.from({ length: columns * Math.ceil(HEIGHT / CELL) }, () => ({
    depth: -Infinity,
    point: null,
    opacity: 0,
  }));

  return (seconds) => {
    const angle = 0.45 + seconds * 0.78;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#a9c2e2';
    for (const star of sky) {
      ctx.globalAlpha = 0.32 + Math.cos(seconds * 1.4 + star.phase) * 0.19;
      ctx.fillText(star.phase > 5 ? '+' : '·', star.x, star.y);
    }
    ctx.globalAlpha = 1;

    const gifts = GIFTS.flatMap((gift, i) => {
      const arrival = seconds - GIFTS_AT - i * 0.24;
      if (arrival <= 0) return [];
      const angle = 0.55 + i / GIFTS.length * TURN + (seconds - GIFTS_AT) * 0.86;
      const depth = Math.sin(angle);
      const drop = 66 * Math.max(0, 1 - arrival / 0.55) ** 2;
      const bounce = Math.max(0, 1 - Math.abs(arrival - 0.68) / 0.13) * 7;
      return [{
        ...gift,
        depth,
        x: WIDTH / 2 + Math.cos(angle) * 175,
        y: 431 + depth * 31 - drop - bounce,
        scale: 0.86 + depth * 0.21,
        opacity: reveal(arrival, 0, 0.2),
      }];
    }).sort((a, b) => a.depth - b.depth);
    drawGifts(ctx, gifts, false);

    for (const cell of cells) cell.depth = -Infinity;
    for (const point of tree) {
      if (seconds <= point.appearsAt) continue;
      const depth = point.x * sin + point.z * cos;
      const perspective = 850 / (850 - depth);
      const x = WIDTH / 2 + (point.x * cos - point.z * sin) * perspective;
      const y = 240 + (point.y - 240) * perspective;
      const cell = cells[Math.round(y / CELL) * columns + Math.round(x / CELL)];
      if (!cell || depth <= cell.depth) continue;
      cell.depth = depth;
      cell.point = point;
      cell.opacity = reveal(seconds, point.appearsAt, 0.24);
    }

    ctx.fillStyle = '#a07757';
    for (let y = 443; y >= 401; y -= CELL) {
      ctx.globalAlpha = reveal(seconds, TRUNK_AT + (443 - y) / 105, 0.22);
      for (let x = 226; x <= 254; x += CELL) ctx.fillText('#', x, y);
    }
    for (let i = 0; i < cells.length; i++) {
      const { depth, point, opacity } = cells[i];
      if (depth === -Infinity) continue;
      const shade = Math.max(0, Math.min(4, Math.floor(2 + depth / 86 + point.shade * 2)));
      const ornament = point.ornamentColor && seconds >= point.ornamentAt;
      ctx.fillStyle = ornament ? point.ornamentColor : GREENS[shade];
      const twinkle = ornament ? 0.85 + Math.cos(seconds * 2.7 + point.phase) * 0.15 : 1;
      ctx.globalAlpha = opacity * twinkle;
      ctx.fillText(ornament ? '@' : point.glyph, i % columns * CELL, Math.floor(i / columns) * CELL);
    }
    ctx.globalAlpha = 1;
    drawLights(ctx, lights, halo, seconds, cos, sin, cells, columns);
    drawGifts(ctx, gifts, true);
    if (seconds > STAR_AT) {
      ctx.globalAlpha = reveal(seconds, STAR_AT, 0.55);
      ctx.drawImage(halo, WIDTH / 2 - 67, -2, 134, 134);
      drawStar(ctx);
    }
    ctx.globalAlpha = 1;
  };
}

onMounted(async () => {
  const now = new Date();
  if (now.getMonth() !== 11) return;

  const currentYear = now.getFullYear();
  const storageKey = `${STORAGE_KEY_PREFIX}:${currentYear}`;

  try {
    if (localStorage.getItem(storageKey) !== null) return;
    if (localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
      localStorage.setItem(storageKey, String(currentYear));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return;
    }
    visible.value = true;
    await nextTick();
    if (!dialog.value || !canvas.value) return;

    const ctx = canvas.value.getContext('2d');
    if (!ctx || localStorage.getItem(storageKey) !== null) {
      close();
      return;
    }

    const render = createRenderer(canvas.value, ctx);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    assembled.value = reducedMotion;
    render(reducedMotion ? GREETING_AT : 0);
    dialog.value.showModal();
    localStorage.setItem(storageKey, String(currentYear));

    closeTimer = window.setTimeout(close, DURATION);
    if (reducedMotion) return;

    const start = performance.now();
    let lastDraw = start;
    function animate(now) {
      if (now - lastDraw >= 30) {
        const seconds = (now - start) / 1000;
        render(seconds);
        if (seconds >= GREETING_AT && !assembled.value) assembled.value = true;
        lastDraw = now;
      }
      frameId = requestAnimationFrame(animate);
    }
    frameId = requestAnimationFrame(animate);
  } catch {
    close();
  }
});

onBeforeUnmount(close);
</script>

<style scoped>
.christmas-easter-egg {
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  overflow: hidden;
  color: #e6ebf7;
  background:
    radial-gradient(ellipse at 50% 58%, #10282280, transparent 65%),
    radial-gradient(circle, #9fbdd426 0.6px, transparent 0.9px) 0 0 / 12px 12px,
    #070a12;
}

.christmas-easter-egg[open] {
  display: grid;
  place-items: center;
}

.christmas-scene {
  width: min(94vw, calc(100dvh - 5.5rem), 540px);
  text-align: center;
}

.christmas-scene canvas {
  display: block;
  width: 100%;
  height: auto;
}

.christmas-scene h1 {
  margin: 0;
  color: #ff7568;
  font: 700 clamp(0.9rem, 4vw, 1.85rem) / 1.2 monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-shadow: 0 0 12px #ff4d4770;
  opacity: 0;
  transition: opacity 350ms ease-out;
}

.christmas-scene h1.is-assembled {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .christmas-scene h1 {
    transition: none;
  }
}

.christmas-close {
  position: absolute;
  z-index: 1;
  top: max(0.75rem, env(safe-area-inset-top));
  right: max(0.75rem, env(safe-area-inset-right));
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  place-items: center;
  border: 1px solid #91a5bf70;
  border-radius: 50%;
  background: #101925;
  color: inherit;
  font: 1.5rem / 1 monospace;
  cursor: pointer;
}

.christmas-close:focus-visible {
  outline: 2px solid #bde6ff;
  outline-offset: 3px;
}
</style>
