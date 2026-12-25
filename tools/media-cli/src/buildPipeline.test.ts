import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodeCatalog, type VersionManifest } from '@moialbum/schema';
import { buildAlbum } from './buildPipeline.js';
import { resolveCollections } from './collections.js';

const execFileAsync = promisify(execFile);

describe('collections resolution', () => {
  it('assigns folder, glob, dateRange, and independent fallback', () => {
    const { items, collections } = resolveCollections(
      [
        {
          relPath: 'trips/goa/IMG_01.jpg',
          item: {
            id: 'p1',
            kind: 'photo',
            w: 100,
            h: 100,
            takenAt: Date.parse('2025-01-10T10:00:00Z'),
            thumbHash: new Uint8Array([1]),
            originalExt: '.jpg',
            originalBytes: 100,
            collections: [],
          },
        },
        {
          relPath: 'misc/random.jpg',
          item: {
            id: 'p2',
            kind: 'photo',
            w: 100,
            h: 100,
            takenAt: Date.parse('2025-06-01T10:00:00Z'),
            thumbHash: new Uint8Array([2]),
            originalExt: '.jpg',
            originalBytes: 100,
            collections: [],
          },
        },
      ],
      {
        collections: [
          {
            id: 'goa-2025',
            type: 'vacation',
            title: 'Goa 2025',
            folder: 'trips/goa',
          },
          {
            id: 'asha',
            type: 'character',
            title: 'Asha',
            files: ['trips/goa/IMG_01*.jpg'],
          },
        ],
      }
    );

    expect(items[0].collections).toEqual(['goa-2025', 'asha']);
    expect(items[1].collections).toEqual(['independent']);
    expect(collections.map((c) => c.id)).toEqual([
      'goa-2025',
      'asha',
      'independent',
    ]);
  });
});

describe('buildAlbum incremental pipeline (photo + video)', () => {
  let tmpRoot = '';
  let inputDir = '';
  let outputDir = '';

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'moialbum-test-'));
    inputDir = path.join(tmpRoot, 'originals');
    outputDir = path.join(tmpRoot, 'published');
    await fs.mkdir(path.join(inputDir, 'trips', 'goa'), { recursive: true });

    await fs.writeFile(
      path.join(inputDir, 'album.yaml'),
      [
        'collections:',
        '  - id: goa-2025',
        '    type: vacation',
        '    title: Goa 2025',
        '    folder: trips/goa',
      ].join('\n')
    );

    // Create a synthetic JPEG photo
    await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 40, g: 120, b: 200 },
      },
    })
      .jpeg({ quality: 90 })
      .toFile(path.join(inputDir, 'trips', 'goa', 'sunset.jpg'));

    // Create a synthetic 1-second MP4 video via ffmpeg
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1:size=640x360:rate=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      path.join(inputDir, 'clip.mp4'),
    ]);
  }, 30000);

  afterAll(async () => {
    if (tmpRoot) {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it('processes photos and videos, writes catalog, and skips on incremental rebuild', async () => {
    const first = await buildAlbum({ inputDir, outputDir });
    expect(first.totalFiles).toBe(2);
    expect(first.processedCount).toBe(2);
    expect(first.skippedCount).toBe(0);

    const manifestRaw = await fs.readFile(
      path.join(outputDir, 'data', 'version.json'),
      'utf8'
    );
    const manifest = JSON.parse(manifestRaw) as VersionManifest;
    expect(manifest.itemCount).toBe(2);
    expect(manifest.catalogFile).toBe(first.catalogFile);

    const catalogBytes = await fs.readFile(
      path.join(outputDir, 'data', manifest.catalogFile)
    );
    const catalog = decodeCatalog(catalogBytes);
    expect(catalog.items).toHaveLength(2);

    const photo = catalog.items.find((i) => i.kind === 'photo');
    const video = catalog.items.find((i) => i.kind === 'video');
    expect(photo).toBeDefined();
    expect(video).toBeDefined();
    expect(photo?.collections).toContain('goa-2025');
    expect(video?.collections).toContain('independent');
    expect(video?.duration).toBeGreaterThan(0);

    // Verify generated media files exist
    await fs.access(path.join(outputDir, 'media', 'thumb', `${photo!.id}.webp`));
    await fs.access(path.join(outputDir, 'media', 'view', `${photo!.id}.webp`));
    await fs.access(
      path.join(outputDir, 'media', 'original', `${photo!.id}${photo!.originalExt}`)
    );
    await fs.access(path.join(outputDir, 'media', 'thumb', `${video!.id}.webp`));
    await fs.access(path.join(outputDir, 'media', 'view', `${video!.id}.mp4`));
    await fs.access(
      path.join(outputDir, 'media', 'original', `${video!.id}${video!.originalExt}`)
    );

    // Incremental rebuild should skip both files
    const second = await buildAlbum({ inputDir, outputDir });
    expect(second.totalFiles).toBe(2);
    expect(second.processedCount).toBe(0);
    expect(second.skippedCount).toBe(2);
  }, 30000);
});
