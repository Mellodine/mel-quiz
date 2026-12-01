<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Services\UploadService;
use Throwable;

final class AvatarController
{
    public function index(Request $request): void
    {
        Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->query('SELECT id, title, file_path, is_active, sort_order, created_at FROM avatars ORDER BY sort_order ASC, id DESC');
        $items = $stmt->fetchAll();

        foreach ($items as &$item) {
            $item['id'] = (int) $item['id'];
            $item['is_active'] = (int) $item['is_active'];
            $item['url'] = '/' . ltrim($item['file_path'], '/');
        }

        Response::json([
            'success' => true,
            'items'   => $items,
        ]);
    }

    public function upload(Request $request): void
    {
        Auth::requireAdmin($request);

        if (empty($_FILES['files'])) {
            Response::error('Файлы не переданы', 422);
        }

        $pdo = Database::getConnection();
        $uploaded = [];
        $errors = [];

        // Нормализуем массив $_FILES['files'] для одиночной и множественной загрузки
        $files = [];
        if (is_array($_FILES['files']['name'])) {
            $count = count($_FILES['files']['name']);
            for ($i = 0; $i < $count; $i++) {
                $files[] = [
                    'name'     => $_FILES['files']['name'][$i],
                    'type'     => $_FILES['files']['type'][$i],
                    'tmp_name' => $_FILES['files']['tmp_name'][$i],
                    'error'    => $_FILES['files']['error'][$i],
                    'size'     => $_FILES['files']['size'][$i],
                ];
            }
        } else {
            $files[] = $_FILES['files'];
        }

        $stmt = $pdo->prepare('INSERT INTO avatars (title, file_path, is_active) VALUES (:title, :file_path, 1)');

        foreach ($files as $file) {
            try {
                $saved = UploadService::uploadAvatar($file);
                $stmt->execute([
                    'title'     => mb_substr($saved['original_name'], 0, 100),
                    'file_path' => $saved['file_path'],
                ]);
                $id = (int) $pdo->lastInsertId();
                $uploaded[] = [
                    'id'        => $id,
                    'title'     => $saved['original_name'],
                    'file_path' => $saved['file_path'],
                    'url'       => '/' . $saved['file_path'],
                    'is_active' => 1,
                ];
            } catch (Throwable $e) {
                $errors[] = ($file['name'] ?? 'Файл') . ': ' . $e->getMessage();
            }
        }

        if (empty($uploaded) && !empty($errors)) {
            Response::error(implode('; ', $errors), 422);
        }

        Response::json([
            'success'  => true,
            'uploaded' => $uploaded,
            'errors'   => $errors,
        ]);
    }

    public function toggle(Request $request, string $id): void
    {
        Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('UPDATE avatars SET is_active = 1 - is_active WHERE id = :id');
        $stmt->execute(['id' => (int) $id]);

        Response::json(['success' => true]);
    }

    public function delete(Request $request, string $id): void
    {
        Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT file_path FROM avatars WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => (int) $id]);
        $row = $stmt->fetch();

        if (!$row) {
            Response::error('Аватар не найден', 404);
        }

        $del = $pdo->prepare('DELETE FROM avatars WHERE id = :id');
        $del->execute(['id' => (int) $id]);

        UploadService::deletePublicFile($row['file_path']);

        Response::json(['success' => true]);
    }
}