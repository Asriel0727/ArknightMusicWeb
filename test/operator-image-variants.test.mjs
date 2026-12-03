import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { optimizeOperatorImage } from '../scripts/assets/operator-image-variants.mjs';

test('operator derivatives preserve alpha and aspect ratio, resume, and invalidate on source changes', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'operator-images-'));
  try {
    const relativePath = 'public/images/operators/portraits/test.png';
    const original = path.join(root, relativePath);
    await mkdir(path.dirname(original), { recursive: true });
    await sharp({ create: { width: 1800, height: 2400, channels: 4, background: '#ffaa0080' } }).png().toFile(original);
    const source = await readFile(original);
    const entry = await optimizeOperatorImage({ relativePath, publicPath: '/images/operators/portraits/test.png' }, 'portraits', root);
    for (const [name, size] of [['thumbnail', 256], ['display', 1440]]) {
      const variant = entry.variants[name];
      const metadata = await sharp(await readFile(path.join(root, variant.relativePath))).metadata();
      assert.equal(metadata.format, 'webp');
      assert.equal(metadata.hasAlpha, true);
      assert.equal(metadata.height, size);
      assert.equal(metadata.width / metadata.height, 0.75);
      assert.ok(variant.size < source.length);
    }
    assert.deepEqual(await readFile(original), source, 'original must remain intact');
    const output = path.join(root, entry.variants.display.relativePath);
    const before = (await stat(output)).mtimeMs;
    const resumed = await optimizeOperatorImage({ ...entry, variants: undefined }, 'portraits', root);
    assert.deepEqual(resumed.variants, entry.variants);
    assert.equal((await stat(output)).mtimeMs, before, 'resume must reuse completed files');
    await writeFile(output, (await readFile(output)).subarray(0, 32));
    const repaired = await optimizeOperatorImage({ ...entry, variants: undefined }, 'portraits', root);
    assert.equal(repaired.variants.display.size, entry.variants.display.size, 'resume must regenerate truncated images');
    await sharp(await readFile(output)).stats();
    await sharp({ create: { width: 100, height: 200, channels: 4, background: '#00aaff80' } }).png().toFile(original);
    const updated = await optimizeOperatorImage(entry, 'portraits', root);
    assert.notEqual(updated.variants.display.publicPath, entry.variants.display.publicPath);
    assert.equal(updated.variants.display.height, 200, 'small sources must not be enlarged');
  } finally {
    assert.ok(path.resolve(root).startsWith(`${path.resolve(tmpdir())}${path.sep}operator-images-`));
    await rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
});
