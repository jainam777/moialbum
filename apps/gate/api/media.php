<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/env.php';
require_once __DIR__ . '/../lib/session.php';

$baseDir = dirname(__DIR__);
$env = moialbum_load_env($baseDir);

$session = moialbum_current_session($env);
if ($session === null) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['error' => 'Authentication required.']);
    exit;
}

$relPath = ltrim((string) ($_GET['path'] ?? ''), '/');

// Strict allowlist for protected paths
$allowedPattern = '#^(data/(version\.json|catalog\.[a-f0-9]+\.msgpack)|media/(thumb/[a-f0-9]+\.webp|view/[a-f0-9]+\.(webp|mp4)|original/[a-f0-9]+\.[a-z0-9]+))$#i';
if (!preg_match($allowedPattern, $relPath)) {
    http_response_code(404);
    exit;
}

$targetPath = $baseDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relPath);
$realTarget = realpath($targetPath);
$realData = realpath($baseDir . DIRECTORY_SEPARATOR . 'data');
$realMedia = realpath($baseDir . DIRECTORY_SEPARATOR . 'media');

$inData = $realData !== false && $realTarget !== false && str_starts_with($realTarget, $realData . DIRECTORY_SEPARATOR);
$inMedia = $realMedia !== false && $realTarget !== false && str_starts_with($realTarget, $realMedia . DIRECTORY_SEPARATOR);

if ($realTarget === false || !is_file($realTarget) || (!$inData && !$inMedia)) {
    http_response_code(404);
    exit;
}

$ext = strtolower(pathinfo($realTarget, PATHINFO_EXTENSION));
$mimeMap = [
    'webp' => 'image/webp',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'avif' => 'image/avif',
    'tif' => 'image/tiff',
    'tiff' => 'image/tiff',
    'mp4' => 'video/mp4',
    'mov' => 'video/quicktime',
    'm4v' => 'video/x-m4v',
    'webm' => 'video/webm',
    'mkv' => 'video/x-matroska',
    'json' => 'application/json; charset=utf-8',
    'msgpack' => 'application/x-msgpack',
];
$contentType = $mimeMap[$ext] ?? 'application/octet-stream';

$size = filesize($realTarget);
if ($size === false) {
    http_response_code(500);
    exit;
}

header('Content-Type: ' . $contentType);
header('Accept-Ranges: bytes');
header('X-Content-Type-Options: nosniff');

if ($relPath === 'data/version.json') {
    header('Cache-Control: no-cache');
} else {
    header('Cache-Control: private, max-age=31536000, immutable');
}

if (isset($_GET['download']) && $_GET['download'] === '1') {
    $safeName = 'moialbum-' . basename($realTarget);
    header('Content-Disposition: attachment; filename="' . $safeName . '"');
}

// Handle HTTP Range requests for smooth video seeking
$rangeHeader = $_SERVER['HTTP_RANGE'] ?? null;
if (is_string($rangeHeader) && preg_match('/bytes=(\d*)-(\d*)/', $rangeHeader, $matches)) {
    $start = $matches[1] !== '' ? (int) $matches[1] : 0;
    $end = $matches[2] !== '' ? (int) $matches[2] : ($size - 1);

    if ($start > $end || $start >= $size) {
        http_response_code(416);
        header("Content-Range: bytes */{$size}");
        exit;
    }

    $end = min($end, $size - 1);
    $length = $end - $start + 1;

    http_response_code(206);
    header("Content-Range: bytes {$start}-{$end}/{$size}");
    header("Content-Length: {$length}");

    $fp = fopen($realTarget, 'rb');
    if ($fp === false) {
        exit;
    }
    fseek($fp, $start);
    $remaining = $length;
    while ($remaining > 0 && !feof($fp)) {
        $chunkSize = min(65536, $remaining);
        $buf = fread($fp, $chunkSize);
        if ($buf === false) {
            break;
        }
        echo $buf;
        $remaining -= strlen($buf);
    }
    fclose($fp);
    exit;
}

header("Content-Length: {$size}");
readfile($realTarget);
