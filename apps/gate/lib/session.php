<?php
declare(strict_types=1);

const MOIALBUM_COOKIE_NAME = 'moialbum_session';
const MOIALBUM_SESSION_TTL = 2592000; // 30 days

function moialbum_base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function moialbum_base64url_decode(string $data): string|false
{
    $padded = str_pad(strtr($data, '-_', '+/'), (int) (ceil(strlen($data) / 4) * 4), '=');
    return base64_decode($padded, true);
}

function moialbum_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    if (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https') {
        return true;
    }
    return isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443;
}

/**
 * @param array<string, mixed> $payload
 */
function moialbum_sign_session(array $payload, string $secret): string
{
    $json = json_encode($payload, JSON_THROW_ON_ERROR);
    $body = moialbum_base64url_encode($json);
    $sig = moialbum_base64url_encode(hash_hmac('sha256', $body, $secret, true));
    return $body . '.' . $sig;
}

/**
 * @return array<string, mixed>|null
 */
function moialbum_verify_session(string $token, string $secret): ?array
{
    if ($secret === '' || !str_contains($token, '.')) {
        return null;
    }
    [$body, $sig] = explode('.', $token, 2);
    $expectedSig = moialbum_base64url_encode(hash_hmac('sha256', $body, $secret, true));
    if (!hash_equals($expectedSig, $sig)) {
        return null;
    }
    $rawJson = moialbum_base64url_decode($body);
    if ($rawJson === false) {
        return null;
    }
    $payload = json_decode($rawJson, true);
    if (!is_array($payload)) {
        return null;
    }
    if (!isset($payload['exp']) || (int) $payload['exp'] < time()) {
        return null;
    }
    return $payload;
}

function moialbum_set_session_cookie(string $token, int $ttl = MOIALBUM_SESSION_TTL): void
{
    setcookie(MOIALBUM_COOKIE_NAME, $token, [
        'expires' => time() + $ttl,
        'path' => '/',
        'secure' => moialbum_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function moialbum_clear_session_cookie(): void
{
    setcookie(MOIALBUM_COOKIE_NAME, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => moialbum_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/**
 * @param array<string, string> $env
 * @return array<string, mixed>|null
 */
function moialbum_current_session(array $env): ?array
{
    $secret = $env['SESSION_SECRET'] ?? '';
    $cookie = $_COOKIE[MOIALBUM_COOKIE_NAME] ?? '';
    if (!is_string($cookie) || $cookie === '') {
        return null;
    }
    return moialbum_verify_session($cookie, $secret);
}
