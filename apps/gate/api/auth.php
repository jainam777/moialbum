<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/env.php';
require_once __DIR__ . '/../lib/session.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$baseDir = dirname(__DIR__);
$env = moialbum_load_env($baseDir);

function json_response(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_THROW_ON_ERROR);
    exit;
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function otp_state_path(string $baseDir, string $email): string
{
    $dir = $baseDir . DIRECTORY_SEPARATOR . '.auth_state';
    if (!is_dir($dir)) {
        mkdir($dir, 0700, true);
    }
    return $dir . DIRECTORY_SEPARATOR . hash('sha256', strtolower($email)) . '.json';
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'session' && $method === 'GET') {
    $session = moialbum_current_session($env);
    if ($session === null) {
        json_response(200, ['authenticated' => false]);
    }
    json_response(200, [
        'authenticated' => true,
        'role' => $session['role'] ?? 'family',
        'eventId' => $session['eventId'] ?? null,
        'email' => $session['email'] ?? '',
        'familyName' => $session['familyName'] ?? '',
    ]);
}

if ($action === 'logout' && $method === 'POST') {
    moialbum_clear_session_cookie();
    json_response(200, ['ok' => true]);
}

if ($action === 'request-otp' && $method === 'POST') {
    $body = read_json_body();
    $email = strtolower(trim((string) ($body['email'] ?? '')));

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(400, ['error' => 'Please enter a valid email address.']);
    }

    $stateFile = otp_state_path($baseDir, $email);
    $now = time();
    if (is_file($stateFile)) {
        $existing = json_decode((string) file_get_contents($stateFile), true);
        if (is_array($existing) && isset($existing['sentAt']) && ($now - (int) $existing['sentAt']) < 60) {
            json_response(429, ['error' => 'Please wait 60 seconds before requesting another OTP.']);
        }
    }

    $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $record = [
        'otpHash' => password_hash($otp, PASSWORD_DEFAULT),
        'sentAt' => $now,
        'expiresAt' => $now + 600, // 10 minutes
        'attempts' => 0,
    ];
    file_put_contents($stateFile, json_encode($record, JSON_THROW_ON_ERROR), LOCK_EX);

    $from = $env['MAIL_FROM'] ?? 'MoiAlbum <noreply@localhost>';
    $subject = 'Your MoiAlbum verification code: ' . $otp;
    $message = "Your MoiAlbum one-time verification code is: {$otp}\r\n\r\n"
        . "This code expires in 10 minutes. You will also need to enter your configured Family Member Name to access the album.";
    $headers = [
        'From: ' . $from,
        'Content-Type: text/plain; charset=UTF-8',
        'X-Mailer: PHP/' . PHP_VERSION,
    ];

    $sent = mail($email, $subject, $message, implode("\r\n", $headers));
    if (!$sent) {
        json_response(500, ['error' => 'Failed to send verification email. Check cPanel mail configuration.']);
    }

    json_response(200, ['ok' => true, 'message' => 'OTP sent to your email.']);
}

if ($action === 'verify' && $method === 'POST') {
    $body = read_json_body();
    $email = strtolower(trim((string) ($body['email'] ?? '')));
    $otp = trim((string) ($body['otp'] ?? ''));
    $familyName = trim((string) ($body['familyName'] ?? ''));

    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $otp === '' || $familyName === '') {
        json_response(400, ['error' => 'Email, OTP, and Family Member Name are all required.']);
    }

    $secret = $env['SESSION_SECRET'] ?? '';
    $allowedNames = moialbum_allowed_family_names($env);
    if ($secret === '' || count($allowedNames) === 0) {
        json_response(500, ['error' => 'Server authentication is not configured in .env.']);
    }

    $stateFile = otp_state_path($baseDir, $email);
    if (!is_file($stateFile)) {
        json_response(403, ['error' => 'No active OTP found. Please request a new code.']);
    }

    $record = json_decode((string) file_get_contents($stateFile), true);
    if (!is_array($record)) {
        json_response(403, ['error' => 'Invalid OTP state. Please request a new code.']);
    }

    if ((int) ($record['expiresAt'] ?? 0) < time()) {
        @unlink($stateFile);
        json_response(403, ['error' => 'OTP has expired. Please request a new code.']);
    }

    $attempts = (int) ($record['attempts'] ?? 0);
    if ($attempts >= 5) {
        @unlink($stateFile);
        json_response(429, ['error' => 'Too many failed attempts. Please request a new OTP.']);
    }

    if (!password_verify($otp, (string) ($record['otpHash'] ?? ''))) {
        $record['attempts'] = $attempts + 1;
        file_put_contents($stateFile, json_encode($record, JSON_THROW_ON_ERROR), LOCK_EX);
        json_response(403, ['error' => 'Invalid OTP code.']);
    }

    // Critical check: Family Member Name MUST match .env
    $normalizedFamily = mb_strtolower($familyName, 'UTF-8');
    if (!in_array($normalizedFamily, $allowedNames, true)) {
        json_response(403, ['error' => 'Family Member Name is not authorized to access MoiAlbum.']);
    }

    @unlink($stateFile);

    $token = moialbum_sign_session([
        'email' => $email,
        'familyName' => $familyName,
        'iat' => time(),
        'exp' => time() + MOIALBUM_SESSION_TTL,
    ], $secret);

    moialbum_set_session_cookie($token);

    json_response(200, [
        'authenticated' => true,
        'email' => $email,
        'familyName' => $familyName,
    ]);
}

if ($action === 'guest-login' && $method === 'POST') {
    $body = read_json_body();
    $eventId = trim((string) ($body['eventId'] ?? ''));
    $guestName = trim((string) ($body['guestName'] ?? ''));
    $passcode = trim((string) ($body['passcode'] ?? ''));

    if ($eventId === '' || $guestName === '' || $passcode === '') {
        json_response(400, ['error' => 'Your Name and Event Passcode are required.']);
    }

    $secret = $env['SESSION_SECRET'] ?? '';
    if ($secret === '') {
        json_response(500, ['error' => 'Server session secret is not configured.']);
    }

    $eventsPath = $baseDir . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'events.json';
    $events = is_file($eventsPath) ? json_decode((string) file_get_contents($eventsPath), true) : null;
    if (!is_array($events) || !isset($events[$eventId])) {
        json_response(404, ['error' => 'Event not found.']);
    }

    $ev = $events[$eventId];
    $exp = $ev['expiresAt'] ?? null;
    if ($exp !== null && (int) $exp < time() * 1000) {
        json_response(403, ['error' => 'This event link has expired.']);
    }

    if (!password_verify($passcode, (string) ($ev['passcodeHash'] ?? ''))) {
        json_response(403, ['error' => 'Invalid event passcode.']);
    }

    $token = moialbum_sign_session([
        'role' => 'guest',
        'eventId' => $eventId,
        'email' => '',
        'familyName' => $guestName,
        'iat' => time(),
        'exp' => time() + 86400 * 7, // 7-day guest session
    ], $secret);

    moialbum_set_session_cookie($token, 86400 * 7);

    json_response(200, [
        'authenticated' => true,
        'role' => 'guest',
        'eventId' => $eventId,
        'familyName' => $guestName,
    ]);
}

json_response(404, ['error' => 'Unknown auth endpoint.']);
