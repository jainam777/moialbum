import { promises as fs } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const gateRoot = path.resolve(import.meta.dirname);

describe('PHP 8.x Auth Gate & .htaccess invariants', () => {
  const phpFiles = [
    'lib/env.php',
    'lib/session.php',
    'api/auth.php',
    'api/media.php',
    'api/catalog.php',
    'api/events.php',
  ];

  it.each(phpFiles)('%s has strict_types and balanced braces', async (rel) => {
    const content = await fs.readFile(path.join(gateRoot, rel), 'utf8');
    expect(content.startsWith('<?php')).toBe(true);
    expect(content).toContain('declare(strict_types=1);');

    // Never write to .env
    expect(content).not.toMatch(/file_put_contents\([^)]*\.env/);
    expect(content).not.toMatch(/fopen\([^)]*\.env[^)]*['"]w/);

    let depth = 0;
    for (const ch of content) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });

  it('.htaccess blocks .env and forces data/ and media/ through media.php', async () => {
    const htaccess = await fs.readFile(path.join(gateRoot, '.htaccess'), 'utf8');
    expect(htaccess).toContain('RewriteRule ^\\.env - [F,L]');
    expect(htaccess).toContain('RewriteRule ^(\\.auth_state|lib)/ - [F,L]');
    expect(htaccess).toContain(
      'RewriteRule ^(data/.+|media/.+)$ api/media.php?path=$1 [QSA,L]'
    );
    expect(htaccess).toContain(
      'RewriteRule ^api/auth/(session|request-otp|verify|logout|guest-login)$ api/auth.php?action=$1 [QSA,L]'
    );
    expect(htaccess).toContain(
      'RewriteRule ^api/events$ api/events.php [QSA,L]'
    );
  });

  it('media.php enforces session auth, path allowlist, Range, and download', async () => {
    const mediaPhp = await fs.readFile(
      path.join(gateRoot, 'api/media.php'),
      'utf8'
    );
    expect(mediaPhp).toContain('moialbum_current_session($env)');
    expect(mediaPhp).toContain('http_response_code(401)');
    expect(mediaPhp).toContain('http_response_code(206)');
    expect(mediaPhp).toContain('Content-Disposition: attachment');
    expect(mediaPhp).toContain('realpath');
  });
});
