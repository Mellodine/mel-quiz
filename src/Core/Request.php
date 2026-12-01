<?php

declare(strict_types=1);

namespace App\Core;

final class Request
{
    private array $jsonBody;

    public function __construct()
    {
        $raw = file_get_contents('php://input');
        $decoded = $raw ? json_decode($raw, true) : [];
        $this->jsonBody = is_array($decoded) ? $decoded : [];
    }

    public function method(): string
    {
        return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    }

    public function path(): string
    {
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        return rtrim($path, '/') ?: '/';
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return $this->jsonBody[$key] ?? $_POST[$key] ?? $_GET[$key] ?? $default;
    }

    public function all(): array
    {
        return array_merge($_GET, $_POST, $this->jsonBody);
    }

    public function header(string $name): ?string
    {
        $upper = strtoupper(str_replace('-', '_', $name));
        $key = 'HTTP_' . $upper;

        if (isset($_SERVER[$key])) {
            return $_SERVER[$key];
        }

        if (isset($_SERVER['REDIRECT_' . $key])) {
            return $_SERVER['REDIRECT_' . $key];
        }

        if (function_exists('apache_request_headers')) {
            $headers = apache_request_headers();
            foreach ($headers as $hName => $hValue) {
                if (strcasecmp($hName, $name) === 0) {
                    return $hValue;
                }
            }
        }

        return null;
    }
}