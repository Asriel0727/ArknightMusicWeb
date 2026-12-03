import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizeOperatorImage } from './operator-image-variants.mjs';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../', import.meta.url));
const manifestPath = path.join(root, 'public/images/manifest/operator-assets.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
let count = 0;
let originalBytes = 0;
let displayBytes = 0;
let thumbnailBytes = 0;
sharp.concurrency(2);
const queue = ['avatars', 'portraits'].flatMap(bucket =>
  Object.entries(manifest.assets[bucket] || {}).map(([key, entry]) => ({ bucket, key, entry })));
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) {
    const { bucket, key, entry } = queue.shift();
    const optimized = await optimizeOperatorImage(entry, bucket, root);
    manifest.assets[bucket][key] = optimized;
    originalBytes += entry.size || 0;
    displayBytes += optimized.variants.display.size;
    thumbnailBytes += optimized.variants.thumbnail?.size || 0;
    count++;
    if (count % 50 === 0) console.log(`Optimized ${count} images`);
  }
}));
// Publish the new paths only after every derivative was generated successfully.
await writeFile(`${manifestPath}.tmp`, `${JSON.stringify(manifest, null, 2)}\n`);
await rename(`${manifestPath}.tmp`, manifestPath);
console.log(JSON.stringify({ count, originalBytes, displayBytes, thumbnailBytes }, null, 2));
