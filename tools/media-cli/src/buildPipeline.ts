import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  CURRENT_SCHEMA_VERSION,
  decodeCatalog,
  encodeCatalog,
  type Catalog,
  type Collection,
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
  merge?: boolean;
  recursive?: boolean;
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

function formatDurationShort(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function renderProgressBar(
  done: number,
  total: number,
  startedAt: number,
  label: string
): string {
  const width = 20;
  const ratio = total > 0 ? Math.min(1, done / total) : 1;
  const filled = Math.round(ratio * width);
  const bar = '#'.repeat(filled) + '-'.repeat(width - filled);
  const pending = Math.max(0, total - done);
  const elapsedMs = Date.now() - startedAt;
  const etaMs = done > 0 ? (elapsedMs / done) * pending : 0;
  const etaText = done > 0 ? formatDurationShort(etaMs) : '--';
  return `[${bar}] ${done}/${total} (${pending} pending) | elapsed ${formatDurationShort(elapsedMs)} | eta ${etaText} | ${label}`;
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

  const files = await scanMediaFiles(
    options.inputDir,
    options.recursive ?? true
  );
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
  let completedCount = 0;
  const startedAt = Date.now();

  for (const file of files) {
    const cached = cache[file.relPath];
    if (
      cached &&
      cached.mtimeMs === file.mtimeMs &&
      cached.size === file.size &&
      (await hasAllOutputs(mediaDir, cached, file.kind))
    ) {
      skippedCount++;
      completedCount++;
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

    let item: MediaItem;
    try {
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
    } catch (err) {
      completedCount++;
      log(
        `Warning: skipping ${file.relPath} (${err instanceof Error ? err.message : String(err)})`
      );
      continue;
    }

    processedCount++;
    completedCount++;
    log(renderProgressBar(completedCount, files.length, startedAt, file.relPath));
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

  let { items, collections } = resolveCollections(itemsWithRel, albumConfig);

  if (options.merge) {
    const versionPath = path.join(dataDir, 'version.json');
    if (await exists(versionPath)) {
      const prevManifest = JSON.parse(
        await fs.readFile(versionPath, 'utf8')
      ) as VersionManifest;
      const prevCatalogPath = path.join(dataDir, prevManifest.catalogFile);
      if (await exists(prevCatalogPath)) {
        const prevCatalog = decodeCatalog(await fs.readFile(prevCatalogPath));

        const itemMap = new Map<string, MediaItem>();
        for (const prev of prevCatalog.items) {
          itemMap.set(prev.id, prev);
        }
        for (const next of items) {
          const existing = itemMap.get(next.id);
          if (existing) {
            const mergedCols = Array.from(
              new Set([...existing.collections, ...next.collections])
            );
            itemMap.set(next.id, { ...next, collections: mergedCols });
          } else {
            itemMap.set(next.id, next);
          }
        }
        items = Array.from(itemMap.values()).sort(
          (a, b) => b.takenAt - a.takenAt
        );

        const colMap = new Map<string, Collection>();
        for (const col of prevCatalog.collections) colMap.set(col.id, col);
        for (const col of collections) colMap.set(col.id, col);
        collections = Array.from(colMap.values());
      }
    }
  }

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
