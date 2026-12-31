<template>
  <Teleport to="body">
    <dialog
      v-if="visible"
      ref="dialog"
      class="new-year-easter-egg"
      aria-labelledby="new-year-greeting"
      @cancel.prevent="close"
    >
      <button
        type="button"
        class="new-year-close"
        aria-label="Skip New Year animation"
        autofocus
        @click="close"
      >×</button>
      <div class="new-year-scene">
        <canvas ref="canvas" aria-hidden="true"></canvas>
        <h1 id="new-year-greeting" :class="{ 'is-assembled': assembled }">HAPPY NEW YEAR</h1>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const STORAGE_KEY_PREFIX = 'arknight-music:new-year-easter-egg:seen-year';
const DURATION = 12500;
const COUNTDOWN_AT = 0.65;
const FIREWORK_AT = 3.75;
const YEAR_AT = 4.85;
const CHARACTERS_AT = 0.25;
const GREETING_AT = 10.4;
const WIDTH = 480;
const HEIGHT = 480;
const TURN = Math.PI * 2;
const visible = ref(false);
const assembled = ref(false);
const dialog = ref(null);
const canvas = ref(null);
let frameId;
let closeTimer;

const DINNER_IMAGE_URL = `${import.meta.env.BASE_URL}images/new-year-dinner-source.png`;

function close() {
  cancelAnimationFrame(frameId);
  clearTimeout(closeTimer);
  if (dialog.value?.open) dialog.value.close();
  visible.value = false;
}

function smoothStep(value) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

function createParticleText(text, font, step, spread) {
  const surface = document.createElement('canvas');
  surface.width = 360;
  surface.height = 220;
  const ctx = surface.getContext('2d');
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, surface.width / 2, surface.height / 2);
  const pixels = ctx.getImageData(0, 0, surface.width, surface.height).data;
  const particles = [];
  for (let y = 0; y < surface.height; y += step) {
    for (let x = 0; x < surface.width; x += step) {
      if (pixels[(y * surface.width + x) * 4 + 3] < 100) continue;
      particles.push({
        x: x - surface.width / 2,
        y: y - surface.height / 2,
        startX: (Math.random() - 0.5) * spread,
        startY: (Math.random() - 0.5) * spread,
        glyph: Math.random() > 0.18 ? '#' : '+',
        delay: Math.random() * 0.22,
      });
    }
  }
  return particles;
}

function drawParticleText(ctx, particles, seconds, start, duration, color, scale = 1) {
  const reveal = smoothStep((seconds - start) / duration);
  if (reveal <= 0) return;
  ctx.save();
  ctx.translate(WIDTH / 2, 154);
  ctx.scale(scale, scale);
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const particle of particles) {
    const progress = smoothStep((reveal - particle.delay) / (1 - particle.delay));
    ctx.globalAlpha = progress;
    ctx.fillStyle = color;
    ctx.fillText(
      particle.glyph,
      particle.startX + (particle.x - particle.startX) * progress,
      particle.startY + (particle.y - particle.startY) * progress,
    );
  }
  ctx.restore();
}

function createFireworks() {
  const shells = [
    { x: 240, y: 92, at: FIREWORK_AT, color: '#ffd36a', count: 180, radius: 155 },
    { x: 78, y: 115, at: FIREWORK_AT + 0.55, color: '#ff766a', count: 55, radius: 72 },
    { x: 405, y: 112, at: FIREWORK_AT + 0.82, color: '#83b8ff', count: 55, radius: 72 },
    { x: 120, y: 85, at: FIREWORK_AT + 1.55, color: '#ffd36a', count: 38, radius: 52 },
    { x: 355, y: 78, at: FIREWORK_AT + 1.9, color: '#ff766a', count: 38, radius: 52 },
  ];
  return shells.map(shell => ({
    ...shell,
    particles: Array.from({ length: shell.count }, (_, index) => ({
      angle: index / shell.count * TURN + (Math.random() - 0.5) * 0.07,
      speed: 0.6 + Math.random() * 0.4,
      delay: Math.random() * 0.16,
    })),
  }));
}

function drawFireworks(ctx, fireworks, seconds) {
  ctx.save();
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const burst of fireworks) {
    const elapsed = seconds - burst.at;
    if (elapsed < -0.65 || elapsed > 4.2) continue;
    if (elapsed < 0) {
      const ascent = 1 + elapsed / 0.65;
      ctx.fillStyle = burst.color;
      ctx.shadowColor = burst.color;
      ctx.shadowBlur = 10;
      for (let trail = 0; trail < 6; trail++) {
        ctx.globalAlpha = (1 - trail / 6) * ascent;
        ctx.fillText(trail % 2 ? ':' : '|', burst.x, burst.y + 140 * (1 - ascent) + trail * 7);
      }
      continue;
    }
    if (elapsed < 0.2) {
      ctx.fillStyle = '#fff8df';
      ctx.globalAlpha = 1 - elapsed / 0.2;
      ctx.shadowColor = burst.color;
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, 17 + elapsed * 70, 0, TURN);
      ctx.fill();
    }
    ctx.shadowColor = burst.color;
    ctx.shadowBlur = 7;
    ctx.fillStyle = burst.color;
    for (const particle of burst.particles) {
      const age = elapsed - particle.delay;
      if (age <= 0) continue;
      for (let trail = 0; trail < 4; trail++) {
        const previousAge = Math.max(0, age - trail * 0.09);
        const previousSpread = burst.radius * (1 - Math.exp(-previousAge * 1.45)) * particle.speed;
        const previousFall = Math.max(0, previousAge - 0.65) ** 2 * 27;
        ctx.globalAlpha = Math.max(0, 1 - age / 4.2) * (1 - trail / 4);
        ctx.fillText(
          trail === 0 ? '+' : '·',
          burst.x + Math.cos(particle.angle) * previousSpread,
          burst.y + Math.sin(particle.angle) * previousSpread + previousFall,
        );
      }
    }
  }
  ctx.restore();
}

function loadDinnerImage() {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('New Year dinner image failed to load'));
    image.src = DINNER_IMAGE_URL;
  });
}

function createAsciiDinner(image) {
  const columns = 112;
  const rows = Math.round(columns * image.height / image.width);
  const sample = document.createElement('canvas');
  sample.width = columns;
  sample.height = rows;
  const sampleContext = sample.getContext('2d', { willReadFrequently: true });
  sampleContext.drawImage(image, 0, 0, columns, rows);
  const pixels = sampleContext.getImageData(0, 0, columns, rows).data;

  const cell = 4;
  const surface = document.createElement('canvas');
  surface.width = columns * cell;
  surface.height = rows * cell;
  const ctx = surface.getContext('2d');
  ctx.font = 'bold 6px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const glyphs = '.,:;+=*#%@';

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = (row * columns + column) * 4;
      const alpha = pixels[index + 3] / 255;
      if (alpha < 0.25) continue;

      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      const brightness = (red * 0.299 + green * 0.587 + blue * 0.114) / 255;
      const glyph = glyphs[Math.min(glyphs.length - 1, Math.floor(brightness * glyphs.length))];
      ctx.fillStyle = `rgba(${Math.max(75, red)}, ${Math.max(65, green)}, ${Math.max(65, blue)}, ${alpha})`;
      ctx.fillText(glyph, (column + 0.5) * cell, (row + 0.5) * cell);
    }
  }
  return surface;
}

function drawDinner(ctx, asciiDinner, seconds) {
  const reveal = smoothStep((seconds - CHARACTERS_AT) / 0.8);
  if (reveal <= 0) return;
  ctx.save();
  ctx.globalAlpha = reveal;
  const bob = Math.sin(seconds * 2.2) * 2;
  ctx.drawImage(asciiDinner, (WIDTH - asciiDinner.width) / 2, 199 + (1 - reveal) * 25 + bob);
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fce9b7';
  for (let index = 0; index < 4; index++) {
    const phase = (seconds * 0.75 + index / 4) % 1;
    ctx.globalAlpha = reveal * (1 - phase) * 0.65;
    ctx.fillText(index % 2 ? '~' : '∿', 174 + index * 25 + Math.sin(seconds * 2 + index) * 5, 342 - phase * 45);
  }
  ctx.restore();
}

function drawConfetti(ctx, seconds) {
  if (seconds < YEAR_AT) return;
  ctx.save();
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const colors = ['#e85d55', '#f4c85f', '#78aaff'];
  for (let index = 0; index < 45; index++) {
    const x = (index * 71 + seconds * (18 + index % 4 * 5)) % WIDTH;
    const y = 285 + ((index * 47 + seconds * 26) % 128);
    ctx.globalAlpha = 0.3 + ((index % 3) * 0.2);
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillText(index % 2 ? '/' : '+', x, y);
  }
  ctx.restore();
}

function createRenderer(surface, ctx, year, asciiDinner) {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  surface.width = WIDTH * scale;
  surface.height = HEIGHT * scale;
  ctx.setTransform(surface.width / WIDTH, 0, 0, surface.height / HEIGHT, 0, 0);
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const sky = Array.from({ length: 190 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    phase: Math.random() * TURN,
  }));
  const digits = ['3', '2', '1'].map(value => createParticleText(value, 'bold 180px monospace', 5, 420));
  const yearParticles = createParticleText(String(year), 'bold 110px monospace', 5, 450);
  const fireworks = createFireworks();

  return (seconds) => {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#a9c2e2';
    for (const star of sky) {
      ctx.globalAlpha = 0.28 + Math.cos(seconds * 1.3 + star.phase) * 0.16;
      ctx.fillText(star.phase > 5 ? '+' : '·', star.x, star.y);
    }
    ctx.globalAlpha = 1;
    drawFireworks(ctx, fireworks, seconds);

    const countdownIndex = Math.min(2, Math.floor(Math.max(0, seconds - COUNTDOWN_AT) / 1.02));
    const countdownStart = COUNTDOWN_AT + countdownIndex * 1.02;
    if (seconds < FIREWORK_AT + 0.1) {
      drawParticleText(ctx, digits[countdownIndex], seconds, countdownStart, 0.7, '#ffd86d', 0.9);
    }
    drawParticleText(ctx, yearParticles, seconds, YEAR_AT, 1.35, '#ffe69a', 0.86);
    drawConfetti(ctx, seconds);
    drawDinner(ctx, asciiDinner, seconds);
  };
}

onMounted(async () => {
  const now = new Date();
  const previewMode = new URL(window.location.href).searchParams.get('preview') === 'new-year';
  if (!previewMode && now.getMonth() !== 0) return;
  const currentYear = now.getFullYear();
  const storageKey = `${STORAGE_KEY_PREFIX}:${currentYear}`;

  try {
    if (!previewMode && localStorage.getItem(storageKey) !== null) return;
    visible.value = true;
    await nextTick();
    if (!dialog.value || !canvas.value) return;
    const ctx = canvas.value.getContext('2d');
    if (!ctx || (!previewMode && localStorage.getItem(storageKey) !== null)) {
      close();
      return;
    }

    const image = await loadDinnerImage();
    if (!dialog.value || !canvas.value) return;
    const render = createRenderer(canvas.value, ctx, currentYear, createAsciiDinner(image));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    assembled.value = reducedMotion;
    render(reducedMotion ? GREETING_AT : 0);
    dialog.value.showModal();
    if (!previewMode) localStorage.setItem(storageKey, String(currentYear));
    closeTimer = window.setTimeout(close, DURATION);
    if (reducedMotion) return;

    const start = performance.now();
    let lastDraw = start;
    function animate(nowValue) {
      if (nowValue - lastDraw >= 30) {
        const seconds = (nowValue - start) / 1000;
        render(seconds);
        if (seconds >= GREETING_AT && !assembled.value) assembled.value = true;
        lastDraw = nowValue;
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
.new-year-easter-egg {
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
    radial-gradient(ellipse at 50% 42%, #32241f80, transparent 62%),
    radial-gradient(circle, #9fbdd426 0.6px, transparent 0.9px) 0 0 / 12px 12px,
    #070a12;
}

.new-year-easter-egg[open] {
  display: grid;
  place-items: center;
}

.new-year-scene {
  width: min(94vw, calc(100dvh - 5.5rem), 540px);
  text-align: center;
}

.new-year-scene canvas {
  display: block;
  width: 100%;
  height: auto;
}

.new-year-scene h1 {
  margin: 0;
  color: #ffcf63;
  font: 700 clamp(0.85rem, 4vw, 1.75rem) / 1.2 monospace;
  letter-spacing: 0.08em;
  text-shadow: 0 0 12px #ffb23f90;
  opacity: 0;
  transition: opacity 350ms ease-out;
}

.new-year-scene h1.is-assembled {
  opacity: 1;
}

.new-year-close {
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

.new-year-close:focus-visible {
  outline: 2px solid #ffe69a;
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .new-year-scene h1 {
    transition: none;
  }
}
</style>
