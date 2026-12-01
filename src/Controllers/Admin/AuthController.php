<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;

final class AuthController
{
    public function login(Request $request): void
    {
        $email = trim((string) $request->input('email', ''));
        $password = (string) $request->input('password', '');

        if ($email === '' || $password === '') {
            Response::error('Введите email и пароль', 422);
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id, email, password_hash, name, role FROM users WHERE email = :email LIMIT 1');
        $stmt->execute(['email' => $email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            Response::error('Неверный email или пароль', 401);
        }

        $token = Auth::generateToken($user);

        Response::json([
            'success' => true,
            'token'   => $token,
            'user'    => [
                'id'    => (int) $user['id'],
                'email' => $user['email'],
                'name'  => $user['name'],
                'role'  => $user['role'],
            ],
        ]);
    }

    public function me(Request $request): void
    {
        $payload = Auth::requireAdmin($request);

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id, email, name, role FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $payload['id']]);
        $user = $stmt->fetch();

        if (!$user) {
            Response::error('Пользователь не найден', 401);
        }

        Response::json([
            'success' => true,
            'user'    => [
                'id'    => (int) $user['id'],
                'email' => $user['email'],
                'name'  => $user['name'],
                'role'  => $user['role'],
            ],
        ]);
    }
}