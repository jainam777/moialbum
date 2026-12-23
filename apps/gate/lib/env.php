<?php
declare(strict_types=1);

/**
 * Read-only .env loader. Never modifies .env.
 * Checks $baseDir/.env first, then dirname($baseDir)/.env.
 *
 * @return array<string, string>
 */
function moialbum_load_env(string $baseDir): array
{
    $candidates = [
        $baseDir . DIRECTORY_SEPARATOR . '.env',
        dirname($baseDir) . DIRECTORY_SEPARATOR . '.env',
    ];

    $envPath = null;
    foreach ($candidates as $candidate) {
        if (is_file($candidate) && is_readable($candidate)) {
            $envPath = $candidate;
            break;
        }
    }

    if ($envPath === null) {
        return [];
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return [];
    }

    $vars = [];
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $eqPos = strpos($trimmed, '=');
        if ($eqPos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $eqPos));
        $val = trim(substr($trimmed, $eqPos + 1));

        if (
            (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
            (str_starts_with($val, "'") && str_ends_with($val, "'"))
        ) {
            $val = substr($val, 1, -1);
        }

        if ($key !== '') {
            $vars[$key] = $val;
        }
    }

    return $vars;
}

/**
 * @param array<string, string> $env
 * @return list<string> Lowercased allowed family member names.
 */
function moialbum_allowed_family_names(array $env): array
{
    $raw = $env['ALLOWED_FAMILY_NAMES'] ?? '';
    if (trim($raw) === '') {
        return [];
    }
    $parts = explode(',', $raw);
    $names = [];
    foreach ($parts as $part) {
        $norm = mb_strtolower(trim($part), 'UTF-8');
        if ($norm !== '') {
            $names[] = $norm;
        }
    }
    return $names;
}
