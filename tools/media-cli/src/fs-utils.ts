import { createHash } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';

export const PHOTO_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
  '.avif',
  '.tif',
  '.tiff',
]);

export const VIDEO_EXTS = new Set([
  '.mp4',
  '.mov',
  '.m4v',
  '.webm',
  '.mkv',
  '.avi',
]);

export function classifyExtension(ext: string): 'photo' | 'video' | null {
  const lower = ext.toLowerCase();
  if (PHOTO_EXTS.has(lower)) return 'photo';
  if (VIDEO_EXTS.has(lower)) return 'video';
  return null;
}

/**
 * Computes a 16-character SHA-256 content hash for a file via streaming.
 */
export async function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').slice(0, 16)));
  });
}

export function hashBytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 16);
}

export async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export interface DiscoveredFile {
  absPath: string;
  relPath: string;
  ext: string;
  kind: 'photo' | 'video';
  size: number;
  mtimeMs: number;
}

/**
 * Scans a directory for supported photo and video files.
 * Set recursive=false to skip subdirectories.
 */
export async function scanMediaFiles(
  rootDir: string,
  recursive = true
): Promise<DiscoveredFile[]> {
  const results: DiscoveredFile[] = [];

  async function walk(currentDir: string): Promise<void> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const absPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) {
          await walk(absPath);
        }
        continue;
      }
      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      const kind = classifyExtension(ext);
      if (!kind) continue;

      const stat = await fs.stat(absPath);
      const relPath = path.relative(rootDir, absPath).replace(/\\/g, '/');
      results.push({
        absPath,
        relPath,
        ext,
        kind,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }
  }

  await walk(rootDir);
  results.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return results;
}
