import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  CURRENT_SCHEMA_VERSION,
  encodeCatalog,
  type Catalog,
  type MediaItem,
  type VersionManifest,
} from '@moialbum/schema';
import { loadAlbumConfig, resolveCollections, type ItemWithRelPath } from './collections.js';
import { exists, hashBytes, hashFile, scanMediaFiles } from './fs-utils.js';
import { processPhoto } from './photoProcessor.js';
import { processVideo } from './videoProcessor.js';

export interface BuildCacheEntry {
  mtimeMs: number;
  size: number;
  id: string;
  w: number;
  h: number;
  takenAt: number;
  duration?: number;
  thumbHashHex: string;
  originalExt: string;
  originalBytes: number;
}

type BuildCacheMap = Record<string, BuildCacheEntry>;

export interface BuildOptions {
  inputDir: string;
  outputDir: string;
  configPath?: string | null;
  albumTitle?: string;
  albumType?: string;
  onProgress?: (msg: string) => void;
}

export interface BuildResult {
  totalFiles: number;
  processedCount: number;
  skippedCount: number;
  catalogFile: string;
  version: string;
}

async function loadBuildCache(cachePath: string): Promise<BuildCacheMap> {
  try {
    const raw = await fs.readFile(cachePath, 'utf8');
    return JSON.parse(raw) as BuildCacheMap;
  } catch {
    return {};
  }
}

async function ensureOutputDirs(outputDir: string): Promise<{
  mediaDir: string;
  dataDir: string;
  cacheDir: string;
}> {
  const mediaDir = path.join(outputDir, 'media');
  const dataDir = path.join(outputDir, 'data');
  const cacheDir = path.join(outputDir, '.moialbum-cache');

  await Promise.all([
    fs.mkdir(path.join(mediaDir, 'thumb'), { recursive: true }),
    fs.mkdir(path.join(mediaDir, 'view'), { recursive: true }),
    fs.mkdir(path.join(mediaDir, 'original'), { recursive: true }),
    fs.mkdir(dataDir, { recursive: true }),
    fs.mkdir(cacheDir, { recursive: true }),
  ]);

  return { mediaDir, dataDir, cacheDir };
}

async function hasAllOutputs(
  mediaDir: string,
  entry: BuildCacheEntry,
  kind: 'photo' | 'video'
): Promise<boolean> {
  const thumbOk = await exists(path.join(mediaDir, 'thumb', `${entry.id}.webp`));
  const viewExt = kind === 'video' ? '.mp4' : '.webp';
  const viewOk = await exists(path.join(mediaDir, 'view', `${entry.id}${viewExt}`));
  const origOk = await exists(
    path.join(mediaDir, 'original', `${entry.id}${entry.originalExt}`)
  );
  return thumbOk && viewOk && origOk;
}

/**
 * Incrementally builds thumbs, views, GPS-stripped originals,
 * MessagePack catalog, and version.json.
 */
export async function buildAlbum(options: BuildOptions): Promise<BuildResult> {
  const log = options.onProgress ?? (() => {});
  const { mediaDir, dataDir, cacheDir } = await ensureOutputDirs(options.outputDir);
  const cachePath = path.join(cacheDir, 'index.json');
  const cache = await loadBuildCache(cachePath);
  const nextCache: BuildCacheMap = {};

  const files = await scanMediaFiles(options.inputDir);
  const defaultConfigPath = path.join(options.inputDir, 'album.yaml');
  const configPath =
    options.configPath !== undefined
      ? options.configPath
      : (await exists(defaultConfigPath))
        ? defaultConfigPath
        : null;
  const albumConfig = await loadAlbumConfig(configPath);
  if (options.albumTitle) {
    const slug = options.albumTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'album';
    if (!albumConfig.collections.some((c) => c.id === slug)) {
      albumConfig.collections.push({
        id: slug,
        type: options.albumType ?? 'vacation',
        title: options.albumTitle,
        files: ['**/*'],
      });
    }
  }

  const itemsWithRel: ItemWithRelPath[] = [];
  let processedCount = 0;
  let skippedCount = 0;

  for (const file of files) {
    const cached = cache[file.relPath];
    if (
      cached &&
      cached.mtimeMs === file.mtimeMs &&
      cached.size === file.size &&
      (await hasAllOutputs(mediaDir, cached, file.kind))
    ) {
      skippedCount++;
      nextCache[file.relPath] = cached;
      itemsWithRel.push({
        relPath: file.relPath,
        item: {
          id: cached.id,
          kind: file.kind,
          w: cached.w,
          h: cached.h,
          takenAt: cached.takenAt,
          ...(cached.duration !== undefined ? { duration: cached.duration } : {}),
          thumbHash: Buffer.from(cached.thumbHashHex, 'hex'),
          originalExt: cached.originalExt,
          originalBytes: cached.originalBytes,
          collections: [],
        },
      });
      continue;
    }

    const id = await hashFile(file.absPath);
    log(`Processing [${file.kind}] ${file.relPath} -> ${id}`);

    let item: MediaItem;
    if (file.kind === 'photo') {
      const meta = await processPhoto({
        srcPath: file.absPath,
        ext: file.ext,
        mtimeMs: file.mtimeMs,
        id,
        outMediaDir: mediaDir,
      });
      item = {
        id,
        kind: 'photo',
        w: meta.w,
        h: meta.h,
        takenAt: meta.takenAt,
        thumbHash: meta.thumbHash,
        originalExt: meta.originalExt,
        originalBytes: meta.originalBytes,
        collections: [],
      };
    } else {
      const meta = await processVideo({
        srcPath: file.absPath,
        ext: file.ext,
        mtimeMs: file.mtimeMs,
        id,
        outMediaDir: mediaDir,
      });
      item = {
        id,
        kind: 'video',
        w: meta.w,
        h: meta.h,
        takenAt: meta.takenAt,
        duration: meta.duration,
        thumbHash: meta.thumbHash,
        originalExt: meta.originalExt,
        originalBytes: meta.originalBytes,
        collections: [],
      };
    }

    processedCount++;
    nextCache[file.relPath] = {
      mtimeMs: file.mtimeMs,
      size: file.size,
      id: item.id,
      w: item.w,
      h: item.h,
      takenAt: item.takenAt,
      ...(item.duration !== undefined ? { duration: item.duration } : {}),
      thumbHashHex: Buffer.from(item.thumbHash).toString('hex'),
      originalExt: item.originalExt,
      originalBytes: item.originalBytes,
    };

    itemsWithRel.push({ relPath: file.relPath, item });
  }

  // Sort newest first for timeline display
  itemsWithRel.sort((a, b) => b.item.takenAt - a.item.takenAt);

  const { items, collections } = resolveCollections(itemsWithRel, albumConfig);
  const generatedAt = Date.now();
  const catalog: Catalog = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    generatedAt,
    items,
    collections,
  };

  const catalogBytes = encodeCatalog(catalog);
  const version = hashBytes(catalogBytes);
  const catalogFile = `catalog.${version}.msgpack`;

  await fs.writeFile(path.join(dataDir, catalogFile), catalogBytes);

  const manifest: VersionManifest = {
    version,
    catalogFile,
    generatedAt,
    itemCount: items.length,
  };
  await fs.writeFile(
    path.join(dataDir, 'version.json'),
    JSON.stringify(manifest, null, 2)
  );
  await fs.writeFile(cachePath, JSON.stringify(nextCache, null, 2));

  return {
    totalFiles: files.length,
    processedCount,
    skippedCount,
    catalogFile,
    version,
  };
}
