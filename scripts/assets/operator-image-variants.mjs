import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Increment when changing encoding settings so existing derivatives are refreshed.
const VERSION = 1;

export async function optimizeOperatorImage(entry, bucket, projectRoot) {
  const source = await readFile(path.join(projectRoot, entry.relativePath));
  const sourceHash = createHash('sha256').update(source).digest('hex');
  const sizes = bucket === 'portraits' ? { thumbnail: 256, display: 1440 } : { display: 256 };
  const variants = {};
  for (const [name, size] of Object.entries(sizes)) {
    const fingerprint = `${sourceHash.slice(0, 16)}-v${VERSION}`;
    const filename = `${path.parse(entry.relativePath).name}-${fingerprint}-${name}.webp`;
    const relativePath = `public/images/operators/optimized/${bucket}/${filename}`;
    const absolutePath = path.join(projectRoot, relativePath);
    const previous = entry.variants?.[name];
    if (previous?.relativePath === relativePath && await stat(absolutePath).then(s => s.isFile()).catch(() => false)) {
      variants[name] = previous;
      continue;
    }
    // Resume an interrupted batch without re-encoding completed files.
    const existing = await readFile(absolutePath).then(async buffer => {
      // Reading only metadata can accept a truncated WebP from an interrupted run.
      await sharp(buffer).stats();
      return sharp(buffer).metadata();
    }).catch(() => null);
    if (existing?.format === 'webp' && existing.width && existing.height) {
      variants[name] = {
        publicPath: relativePath.slice('public'.length), relativePath,
        size: (await stat(absolutePath)).size, width: existing.width, height: existing.height,
      };
      continue;
    }
    await mkdir(path.dirname(absolutePath), { recursive: true });
    const { data, info } = await sharp(source)
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 100 })
      .toBuffer({ resolveWithObject: true });
    await writeFile(`${absolutePath}.tmp`, data);
    await rename(`${absolutePath}.tmp`, absolutePath);
    variants[name] = {
      publicPath: relativePath.slice('public'.length), relativePath,
      size: info.size, width: info.width, height: info.height,
    };
  }
  return { ...entry, variants };
}
