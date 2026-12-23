import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import exifr from 'exifr';
import { rgbaToThumbHash } from 'thumbhash';

export interface ProcessedPhotoMeta {
  w: number;
  h: number;
  takenAt: number;
  thumbHash: Uint8Array;
  originalExt: string;
  originalBytes: number;
}

/**
 * Generates a compact ThumbHash from an already-rotated Sharp pipeline.
 */
export async function generateThumbHash(imageBuffer: Buffer): Promise<Uint8Array> {
  const { data, info } = await sharp(imageBuffer)
    .rotate()
    .resize(100, 100, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return rgbaToThumbHash(info.width, info.height, data);
}

/**
 * Decodes HEIC/HEIF to JPEG buffer so Sharp prebuilt binaries can process it.
 */
async function normalizeInputBuffer(srcPath: string, ext: string): Promise<{
  rawBytes: Buffer;
  sharpInput: Buffer;
  isHeic: boolean;
}> {
  const rawBytes = await fs.readFile(srcPath);
  const lower = ext.toLowerCase();
  if (lower === '.heic' || lower === '.heif') {
    const heicConvert = (await import('heic-convert')).default;
    const output = await heicConvert({
      buffer: rawBytes,
      format: 'JPEG',
      quality: 0.95,
    });
    return {
      rawBytes,
      sharpInput: Buffer.from(output),
      isHeic: true,
    };
  }
  return { rawBytes, sharpInput: rawBytes, isHeic: false };
}

/**
 * Processes a photo into thumb (480px WebP), view (2560px WebP),
 * GPS-stripped original, and returns metadata + ThumbHash.
 */
export async function processPhoto(params: {
  srcPath: string;
  ext: string;
  mtimeMs: number;
  id: string;
  outMediaDir: string;
}): Promise<ProcessedPhotoMeta> {
  const { srcPath, ext, mtimeMs, id, outMediaDir } = params;
  const { rawBytes, sharpInput, isHeic } = await normalizeInputBuffer(srcPath, ext);

  let takenAt = Math.round(mtimeMs);
  try {
    const parsed = await exifr.parse(rawBytes, {
      tiff: true,
      exif: true,
      gps: false,
    });
    const dt = parsed?.DateTimeOriginal ?? parsed?.CreateDate;
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      takenAt = dt.getTime();
    }
  } catch {
    // Fallback to file mtime if EXIF parsing fails
  }

  const thumbPath = path.join(outMediaDir, 'thumb', `${id}.webp`);
  const viewPath = path.join(outMediaDir, 'view', `${id}.webp`);

  const originalExt = isHeic ? '.jpg' : ext.toLowerCase();
  const originalPath = path.join(outMediaDir, 'original', `${id}${originalExt}`);

  const thumbHash = await generateThumbHash(sharpInput);

  // Thumb: 480px high WebP q82
  await sharp(sharpInput)
    .rotate()
    .resize({ height: 480, withoutEnlargement: true })
    .keepIccProfile()
    .webp({ quality: 82 })
    .toFile(thumbPath);

  // View: 2560px long edge WebP q90
  const viewInfo = await sharp(sharpInput)
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .keepIccProfile()
    .webp({ quality: 90 })
    .toFile(viewPath);

  // Original: GPS-stripped, auto-rotated, ICC profile preserved
  const origPipeline = sharp(sharpInput).rotate().keepIccProfile();
  if (originalExt === '.png') {
    await origPipeline.png().toFile(originalPath);
  } else if (originalExt === '.webp') {
    await origPipeline.webp({ quality: 95 }).toFile(originalPath);
  } else if (originalExt === '.avif') {
    await origPipeline.avif({ quality: 85 }).toFile(originalPath);
  } else if (originalExt === '.tif' || originalExt === '.tiff') {
    await origPipeline.tiff().toFile(originalPath);
  } else {
    await origPipeline.jpeg({ quality: 95 }).toFile(originalPath);
  }

  const origStat = await fs.stat(originalPath);

  return {
    w: viewInfo.width,
    h: viewInfo.height,
    takenAt,
    thumbHash,
    originalExt,
    originalBytes: origStat.size,
  };
}
