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

$dataDir = $baseDir . DIRECTORY_SEPARATOR . 'data';
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}
$eventsPath = $dataDir . DIRECTORY_SEPARATOR . 'events.json';

/**
 * @return array<string, array<string, mixed>>
 */
function load_events(string $eventsPath): array
{
    if (!is_file($eventsPath)) {
        return [];
    }
    $raw = file_get_contents($eventsPath);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * @param array<string, array<string, mixed>> $events
 */
function save_events(string $eventsPath, array $events): void
{
    file_put_contents($eventsPath, json_encode($events, JSON_THROW_ON_ERROR), LOCK_EX);
}

/**
 * @param array<string, mixed> $ev
 * @return array<string, mixed>
 */
function public_event(array $ev): array
{
    return [
        'id' => (string) ($ev['id'] ?? ''),
        'title' => (string) ($ev['title'] ?? ''),
        'createdAt' => (int) ($ev['createdAt'] ?? 0),
        'expiresAt' => isset($ev['expiresAt']) && $ev['expiresAt'] !== null ? (int) $ev['expiresAt'] : null,
        'items' => array_values(is_array($ev['items'] ?? null) ? $ev['items'] : []),
    ];
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$role = (string) ($session['role'] ?? 'family');

if ($action === 'view' && $method === 'GET') {
    $id = (string) ($_GET['id'] ?? '');
    if ($role === 'guest' && ($session['eventId'] ?? '') !== $id) {
        http_response_code(403);
        echo json_encode(['error' => 'Access denied to this event.']);
        exit;
    }
    $events = load_events($eventsPath);
    if (!isset($events[$id])) {
        http_response_code(404);
        echo json_encode(['error' => 'Event not found.']);
        exit;
    }
    $ev = $events[$id];
    $exp = $ev['expiresAt'] ?? null;
    if ($exp !== null && (int) $exp < time() * 1000) {
        http_response_code(403);
        echo json_encode(['error' => 'This event link has expired.']);
        exit;
    }
    echo json_encode(['event' => public_event($ev)]);
    exit;
}

// All management endpoints require a full family session
if ($role === 'guest') {
    http_response_code(403);
    echo json_encode(['error' => 'Guests cannot manage events.']);
    exit;
}

if ($action === 'list' && $method === 'GET') {
    $events = load_events($eventsPath);
    $list = [];
    foreach ($events as $ev) {
        $list[] = public_event($ev);
    }
    echo json_encode(['events' => $list]);
    exit;
}

if ($action === 'save' && $method === 'POST') {
    $raw = file_get_contents('php://input');
    $body = json_decode($raw !== false ? $raw : '', true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid request body.']);
        exit;
    }

    $title = trim((string) ($body['title'] ?? ''));
    if ($title === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Event title is required.']);
        exit;
    }

    $events = load_events($eventsPath);
    $id = trim((string) ($body['id'] ?? ''));
    if ($id === '' || !preg_match('/^[a-z0-9_-]{4,40}$/i', $id)) {
        $id = 'evt_' . bin2hex(random_bytes(6));
    }

    $existing = $events[$id] ?? null;
    $passcode = trim((string) ($body['passcode'] ?? ''));
    if ($existing === null && $passcode === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Passcode is required for a new event.']);
        exit;
    }

    $passcodeHash = $passcode !== ''
        ? password_hash($passcode, PASSWORD_DEFAULT)
        : (string) ($existing['passcodeHash'] ?? '');

    $expiresAt = array_key_exists('expiresAt', $body) && $body['expiresAt'] !== null
        ? (int) $body['expiresAt']
        : ($existing['expiresAt'] ?? null);

    $items = is_array($body['items'] ?? null)
        ? array_values($body['items'])
        : ($existing['items'] ?? []);

    $events[$id] = [
        'id' => $id,
        'title' => $title,
        'passcodeHash' => $passcodeHash,
        'createdAt' => $existing['createdAt'] ?? (time() * 1000),
        'expiresAt' => $expiresAt,
        'items' => $items,
    ];

    save_events($eventsPath, $events);
    echo json_encode(['ok' => true, 'event' => public_event($events[$id])]);
    exit;
}

if ($action === 'delete' && $method === 'POST') {
    $raw = file_get_contents('php://input');
    $body = json_decode($raw !== false ? $raw : '', true);
    $id = trim((string) ($body['id'] ?? ''));
    $events = load_events($eventsPath);
    unset($events[$id]);
    save_events($eventsPath, $events);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Unknown events endpoint.']);
