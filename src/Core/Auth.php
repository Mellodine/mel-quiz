<?php

declare(strict_types=1);

namespace App\Core;

final class Auth
{
    // Секретный ключ для подписи токенов (при деплое можно вынести в конфиг)
    private const SECRET_KEY = 'mel_quiz_super_secret_key_change_in_prod_2026';
    private const TOKEN_TTL = 86400 * 7; // 7 дней

    public static function generateToken(array $user): string
    {
        $payload = [
            'id'    => (int) $user['id'],
            'email' => $user['email'],
            'role'  => $user['role'],
            'exp'   => time() + self::TOKEN_TTL,
        ];

        $encodedPayload = rtrim(strtr(base64_encode(json_encode($payload)), '+/', '-_'), '=');
        $signature = hash_hmac('sha256', $encodedPayload, self::SECRET_KEY);

        return $encodedPayload . '.' . $signature;
    }

    public static function verifyToken(?string $token): ?array
    {
        if (!$token || !str_contains($token, '.')) {
            return null;
        }

        [$encodedPayload, $signature] = explode('.', $token, 2);
        $expectedSignature = hash_hmac('sha256', $encodedPayload, self::SECRET_KEY);

        if (!hash_equals($expectedSignature, $signature)) {
            return null;
        }

        $json = base64_decode(strtr($encodedPayload, '-_', '+/'));
        $payload = json_decode($json ?: '', true);

        if (!is_array($payload) || ($payload['exp'] ?? 0) < time()) {
            return null;
        }

        return $payload;
    }

    /**
     * Проверяет авторизацию из заголовка Authorization: Bearer ...
     * Если токен невалиден — прерывает выполнение с 401.
     */
    public static function requireAdmin(Request $request): array
    {
        $authHeader = $request->header('Authorization') ?? '';
        $token = null;

        if (preg_match('/^Bearer\s+(.+)$/i', $authHeader, $matches)) {
            $token = $matches[1];
        }

        $user = self::verifyToken($token);
        if (!$user) {
            Response::error('Необходима авторизация', 401);
        }

        return $user;
    }
}