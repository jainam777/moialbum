#!/usr/bin/env node
import 'dotenv/config';
import path from 'node:path';
import { buildAlbum } from './buildPipeline.js';
import { publishViaFtps } from './publish.js';

function getFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

async function main(): Promise<void> {
  const [, , command, ...args] = process.argv;

  if (command === 'build') {
    const inputDir = path.resolve(getFlag(args, '--input') ?? './originals');
    const outputDir = path.resolve(getFlag(args, '--output') ?? './published');
    const configArg = getFlag(args, '--config');
    const configPath = configArg ? path.resolve(configArg) : undefined;
    const albumTitle = getFlag(args, '--album');
    const albumType = getFlag(args, '--type');
    const merge = args.includes('--merge');
    const recursive = !args.includes('--no-recursive');

    const result = await buildAlbum({
      inputDir,
      outputDir,
      configPath,
      albumTitle,
      albumType,
      merge,
      recursive,
      onProgress: (msg) => console.log(msg),
    });

    console.log(
      `Done: ${result.totalFiles} files (${result.processedCount} processed, ${result.skippedCount} cached). Catalog: ${result.catalogFile}`
    );
    return;
  }

  if (command === 'publish') {
    const outputDir = path.resolve(getFlag(args, '--dir') ?? './published');
    const host = process.env.FTPS_HOST;
    const port = Number(process.env.FTPS_PORT ?? '21');
    const user = process.env.FTPS_USER;
    const password = process.env.FTPS_PASS;
    const remoteDir = process.env.FTPS_REMOTE_DIR ?? '/public_html/album';

    if (!host || !user || !password) {
      throw new Error(
        'Missing FTPS_HOST, FTPS_USER, or FTPS_PASS environment variables.'
      );
    }

    const res = await publishViaFtps({
      outputDir,
      host,
      port,
      user,
      password,
      remoteDir,
      onProgress: (msg) => console.log(msg),
    });

    console.log(`Published via FTPS (${res.uploadedMedia} new media files).`);
    return;
  }

  console.error(
    'Usage:\n  moialbum-cli build --input <dir> --output <dir> [--config <album.yaml>]\n  moialbum-cli publish --dir <outputDir>'
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
