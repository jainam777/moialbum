import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Client } from 'basic-ftp';
import type { VersionManifest } from '@moialbum/schema';

export interface FtpsPublishConfig {
  outputDir: string;
  host: string;
  port: number;
  user: string;
  password: string;
  remoteDir: string;
  secure?: boolean;
  onProgress?: (msg: string) => void;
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

interface PendingUpload {
  localPath: string;
  remoteDir: string;
  remotePath: string;
}

async function collectPendingUploads(
  client: Client,
  localDir: string,
  remoteDir: string
): Promise<PendingUpload[]> {
  await client.ensureDir(remoteDir);
  const remoteList = await client.list(remoteDir);
  const remoteSizes = new Map<string, number>();
  for (const item of remoteList) {
    if (item.isFile) remoteSizes.set(item.name, item.size);
  }

  const entries = await fs.readdir(localDir, { withFileTypes: true });
  const pending: PendingUpload[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const localPath = path.join(localDir, entry.name);
    const stat = await fs.stat(localPath);
    if (remoteSizes.get(entry.name) === stat.size) {
      continue; // Content-hashed file already on server
    }
    pending.push({
      localPath,
      remoteDir,
      remotePath: `${remoteDir}/${entry.name}`,
    });
  }

  return pending;
}

/**
 * Publishes built media and catalog over FTPS in safe order:
 * 1. media/ (thumb, view, original)
 * 2. data/catalog.<hash>.msgpack
 * 3. data/version.json (last, so clients never see a missing catalog)
 */
export async function publishViaFtps(config: FtpsPublishConfig): Promise<{
  uploadedMedia: number;
}> {
  const log = config.onProgress ?? (() => {});
  const versionPath = path.join(config.outputDir, 'data', 'version.json');
  const manifest = JSON.parse(
    await fs.readFile(versionPath, 'utf8')
  ) as VersionManifest;

  let client = new Client(30_000);
  const baseRemote = config.remoteDir.replace(/\/+$/, '');

  const connect = async (): Promise<Client> => {
    client.close();
    client = new Client(30_000);
    await client.access({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      secure: config.secure ?? true,
      secureOptions: {
        rejectUnauthorized: process.env.FTPS_REJECT_UNAUTHORIZED !== 'false',
      },
    });
    return client;
  };

  try {
    await connect();

    const queue: PendingUpload[] = [];
    for (const tier of ['thumb', 'view', 'original'] as const) {
      const localTierDir = path.join(config.outputDir, 'media', tier);
      const tierPending = await collectPendingUploads(
        client,
        localTierDir,
        `${baseRemote}/media/${tier}`
      );
      queue.push(...tierPending);
    }

    const total = queue.length;
    const startedAt = Date.now();
    let uploadedMedia = 0;

    for (const item of queue) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await client.uploadFrom(item.localPath, item.remotePath);
          uploadedMedia++;
          log(
            renderProgressBar(
              uploadedMedia,
              total,
              startedAt,
              item.remotePath
            )
          );
          break;
        } catch (err) {
          if (attempt === 3) throw err;
          log(`Reconnecting FTPS after error (${(err as Error).message})...`);
          await connect();
          await client.ensureDir(item.remoteDir);
        }
      }
    }

    await client.ensureDir(`${baseRemote}/data`);
    const localCatalogPath = path.join(
      config.outputDir,
      'data',
      manifest.catalogFile
    );
    log(`Uploading ${baseRemote}/data/${manifest.catalogFile}`);
    await client.uploadFrom(
      localCatalogPath,
      `${baseRemote}/data/${manifest.catalogFile}`
    );

    log(`Uploading ${baseRemote}/data/version.json`);
    await client.uploadFrom(versionPath, `${baseRemote}/data/version.json`);

    return { uploadedMedia };
  } finally {
    client.close();
  }
}
