<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/env.php';
require_once __DIR__ . '/../lib/session.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$baseDir = dirname(__DIR__);
$env = moialbum_load_env($baseDir);

$session = moialbum_current_session($env);
if ($session === null) {
    http_response_code(401);
    echo json_encode(['error' => 'Authentication required.']);
    exit;
}

if (($session['role'] ?? 'family') === 'guest') {
    http_response_code(403);
    echo json_encode(['error' => 'Guests cannot access or edit the family catalog.']);
    exit;
}

$dataDir = $baseDir . DIRECTORY_SEPARATOR . 'data';
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}
$editsPath = $dataDir . DIRECTORY_SEPARATOR . 'edits.json';

function empty_edits(): array
{
    return [
        'customCategories' => [],
        'customCollections' => [],
        'categoryOverrides' => new stdClass(),
        'deletedCategories' => [],
        'collectionOverrides' => new stdClass(),
        'deletedCollections' => [],
        'itemTags' => new stdClass(),
        'deletedIds' => [],
        'ignoredDuplicateGroups' => [],
        'manualDuplicateGroups' => [],
    ];
}

function delete_media_files(string $baseDir, string $id): void
{
    if (!preg_match('/^[a-f0-9]{8,64}$/i', $id)) {
        return;
    }
    $mediaRoot = realpath($baseDir . DIRECTORY_SEPARATOR . 'media');
    if ($mediaRoot === false) {
        return;
    }
    foreach (['thumb', 'view', 'original'] as $tier) {
        $tierDir = realpath($mediaRoot . DIRECTORY_SEPARATOR . $tier);
        if ($tierDir === false || !str_starts_with($tierDir, $mediaRoot . DIRECTORY_SEPARATOR)) {
            continue;
        }
        $matches = glob($tierDir . DIRECTORY_SEPARATOR . $id . '.*');
        if ($matches === false) {
            continue;
        }
        foreach ($matches as $file) {
            $realFile = realpath($file);
            if ($realFile !== false && str_starts_with($realFile, $tierDir . DIRECTORY_SEPARATOR) && is_file($realFile)) {
                @unlink($realFile);
            }
        }
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    if (!is_file($editsPath)) {
        echo json_encode(empty_edits());
        exit;
    }
    $raw = file_get_contents($editsPath);
    echo $raw !== false && trim($raw) !== '' ? $raw : json_encode(empty_edits());
    exit;
}

if ($method === 'POST') {
    $rawBody = file_get_contents('php://input');
    $payload = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($payload) || !isset($payload['edits']) || !is_array($payload['edits'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid edits payload.']);
        exit;
    }

    $edits = $payload['edits'];
    $sanitized = [
        'customCategories' => array_values(is_array($edits['customCategories'] ?? null) ? $edits['customCategories'] : []),
        'customCollections' => array_values(is_array($edits['customCollections'] ?? null) ? $edits['customCollections'] : []),
        'categoryOverrides' => is_array($edits['categoryOverrides'] ?? null) ? $edits['categoryOverrides'] : new stdClass(),
        'deletedCategories' => array_values(is_array($edits['deletedCategories'] ?? null) ? $edits['deletedCategories'] : []),
        'collectionOverrides' => is_array($edits['collectionOverrides'] ?? null) ? $edits['collectionOverrides'] : new stdClass(),
        'deletedCollections' => array_values(is_array($edits['deletedCollections'] ?? null) ? $edits['deletedCollections'] : []),
        'itemTags' => is_array($edits['itemTags'] ?? null) ? $edits['itemTags'] : new stdClass(),
        'deletedIds' => array_values(is_array($edits['deletedIds'] ?? null) ? $edits['deletedIds'] : []),
        'ignoredDuplicateGroups' => array_values(is_array($edits['ignoredDuplicateGroups'] ?? null) ? $edits['ignoredDuplicateGroups'] : []),
        'manualDuplicateGroups' => array_values(is_array($edits['manualDuplicateGroups'] ?? null) ? $edits['manualDuplicateGroups'] : []),
    ];

    file_put_contents($editsPath, json_encode($sanitized, JSON_THROW_ON_ERROR), LOCK_EX);

    $deleteIds = $payload['deleteMediaIds'] ?? [];
    if (is_array($deleteIds)) {
        foreach ($deleteIds as $delId) {
            if (is_string($delId)) {
                delete_media_files($baseDir, $delId);
            }
        }
    }

    echo json_encode(['ok' => true, 'edits' => $sanitized]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed.']);
