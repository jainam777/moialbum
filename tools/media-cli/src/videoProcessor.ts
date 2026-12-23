import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { generateThumbHash } from './photoProcessor.js';

const execFileAsync = promisify(execFile);

export interface ProcessedVideoMeta {
  w: number;
  h: number;
  takenAt: number;
  duration: number;
  thumbHash: Uint8Array;
  originalExt: string;
  originalBytes: number;
}

interface FfprobeStream {
  codec_type?: string;
  width?: number;
  height?: number;
  tags?: Record<string, string>;
  side_data_list?: Array<{ rotation?: number }>;
}

interface FfprobeResult {
  streams?: FfprobeStream[];
  format?: {
    duration?: string;
    tags?: Record<string, string>;
  };
}

async function probeVideo(srcPath: string): Promise<{
  w: number;
  h: number;
  duration: number;
  takenAt: number | null;
}> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    srcPath,
  ]);

  const data = JSON.parse(stdout) as FfprobeResult;
  const videoStream = data.streams?.find((s) => s.codec_type === 'video');
  if (!videoStream || !videoStream.width || !videoStream.height) {
    throw new Error(`No video stream found in ${srcPath}`);
  }

  let w = videoStream.width;
  let h = videoStream.height;

  // Handle mobile portrait rotation metadata
  const tagRot = Number(videoStream.tags?.rotate ?? 0);
  const sideRot = videoStream.side_data_list?.find((d) => typeof d.rotation === 'number')?.rotation ?? 0;
  const rot = Math.abs(tagRot || sideRot);
  if (rot === 90 || rot === 270) {
    [w, h] = [h, w];
  }

  const duration = Number(data.format?.duration ?? 0);
  const creationTime =
    data.format?.tags?.creation_time ?? videoStream.tags?.creation_time;
  let takenAt: number | null = null;
  if (creationTime) {
    const ms = Date.parse(creationTime);
    if (!Number.isNaN(ms)) takenAt = ms;
  }

  return { w, h, duration, takenAt };
}

/**
 * Extracts a single PNG poster frame via ffmpeg.
 */
async function extractPosterFrame(srcPath: string, seekSec: number): Promise<Buffer> {
  const { stdout } = await execFileAsync(
    'ffmpeg',
    [
      '-ss',
      seekSec.toFixed(2),
      '-i',
      srcPath,
      '-vframes',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBuffer: 25 * 1024 * 1024 }
  );
  return stdout;
}

/**
 * Processes a video into poster thumb (480px WebP), 1080p H.264/AAC MP4 view,
 * and GPS-stripped downloadable original.
 */
export async function processVideo(params: {
  srcPath: string;
  ext: string;
  mtimeMs: number;
  id: string;
  outMediaDir: string;
}): Promise<ProcessedVideoMeta> {
  const { srcPath, ext, mtimeMs, id, outMediaDir } = params;
  const probe = await probeVideo(srcPath);
  const takenAt = probe.takenAt ?? Math.round(mtimeMs);

  const seekSec = probe.duration > 1.5 ? 1.0 : 0;
  const posterPng = await extractPosterFrame(srcPath, seekSec);
  const thumbHash = await generateThumbHash(posterPng);

  const thumbPath = path.join(outMediaDir, 'thumb', `${id}.webp`);
  const viewPath = path.join(outMediaDir, 'view', `${id}.mp4`);
  const originalExt = ext.toLowerCase();
  const originalPath = path.join(outMediaDir, 'original', `${id}${originalExt}`);

  await sharp(posterPng)
    .resize({ height: 480, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(thumbPath);

  // Transcode view tier: 1080p max H.264/AAC faststart, all metadata stripped
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    srcPath,
    '-vf',
    "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2",
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    '-map_metadata',
    '-1',
    viewPath,
  ]);

  // Original: stream-copy with metadata (including GPS/location) stripped
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      srcPath,
      '-c',
      'copy',
      '-map_metadata',
      '-1',
      originalPath,
    ]);
  } catch {
    // Fallback: copy transcoded view if container stream-copy fails
    await fs.copyFile(viewPath, originalPath);
  }

  const origStat = await fs.stat(originalPath);

  return {
    w: probe.w,
    h: probe.h,
    takenAt,
    duration: Math.round(probe.duration * 10) / 10,
    thumbHash,
    originalExt,
    originalBytes: origStat.size,
  };
}
