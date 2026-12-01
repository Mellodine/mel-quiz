<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Services\UploadService;
use PDO;
use Throwable;

final class MediaController
{
    public function index(Request $request): void
    {
        Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $search = trim((string) $request->input('search', ''));
        $type = trim((string) $request->input('type', 'all'));
        $page = max(1, (int) $request->input('page', 1));
        $limit = min(60, max(6, (int) $request->input('limit', 18)));
        $offset = ($page - 1) * $limit;

        $where = [];
        $params = [];

        if (in_array($type, ['audio', 'video', 'image'], true)) {
            $where[] = 'media_type = :type';
            $params['type'] = $type;
        }

        if ($search !== '') {
            $where[] = 'original_name LIKE :search';
            $params['search'] = '%' . $search . '%';
        }

        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        // Общее количество для пагинации
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM media_files {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        // Список файлов
        $sql = "SELECT id, original_name, file_path, media_type, mime_type, file_size, duration_sec, created_at
                FROM media_files
                {$whereSql}
                ORDER BY id DESC
                LIMIT :limit OFFSET :offset";

        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(':' . $k, $v);
        }
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        $items = $stmt->fetchAll();
        foreach ($items as &$item) {
            $item['id'] = (int) $item['id'];
            $item['file_size'] = (int) $item['file_size'];
            $item['duration_sec'] = $item['duration_sec'] !== null ? (float) $item['duration_sec'] : null;
            $item['url'] = '/' . ltrim($item['file_path'], '/');
        }

        Response::json([
            'success' => true,
            'items'   => $items,
            'meta'    => [
                'total'       => $total,
                'page'        => $page,
                'limit'       => $limit,
                'total_pages' => (int) ceil($total / $limit),
            ],
        ]);
    }

    public function upload(Request $request): void
    {
        $admin = Auth::requireAdmin($request);

        if (empty($_FILES['files'])) {
            Response::error('Файлы не переданы', 422);
        }

        // Длительности (в секундах), вычисленные браузером для каждого файла по индексу
        $durations = $_POST['durations'] ?? [];

        $pdo = Database::getConnection();
        $uploaded = [];
        $errors = [];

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
                    'duration' => isset($durations[$i]) && is_numeric($durations[$i]) ? (float) $durations[$i] : null,
                ];
            }
        } else {
            $files[] = array_merge($_FILES['files'], [
                'duration' => isset($durations[0]) && is_numeric($durations[0]) ? (float) $durations[0] : null,
            ]);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO media_files (user_id, original_name, file_path, media_type, mime_type, file_size, duration_sec)
             VALUES (:user_id, :original_name, :file_path, :media_type, :mime_type, :file_size, :duration_sec)'
        );

        foreach ($files as $file) {
            try {
                $saved = UploadService::uploadMedia($file);
                $stmt->execute([
                    'user_id'       => $admin['id'],
                    'original_name' => mb_substr($saved['original_name'], 0, 255),
                    'file_path'     => $saved['file_path'],
                    'media_type'    => $saved['media_type'],
                    'mime_type'     => $saved['mime_type'],
                    'file_size'     => $saved['file_size'],
                    'duration_sec'  => $file['duration'],
                ]);

                $id = (int) $pdo->lastInsertId();
                $uploaded[] = [
                    'id'            => $id,
                    'original_name' => $saved['original_name'],
                    'file_path'     => $saved['file_path'],
                    'url'           => '/' . $saved['file_path'],
                    'media_type'    => $saved['media_type'],
                    'file_size'     => $saved['file_size'],
                    'duration_sec'  => $file['duration'],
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

    public function update(Request $request, string $id): void
    {
        Auth::requireAdmin($request);
        $name = trim((string) $request->input('original_name', ''));
        if ($name === '') {
            Response::error('Название не может быть пустым', 422);
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('UPDATE media_files SET original_name = :name WHERE id = :id');
        $stmt->execute([
            'name' => mb_substr($name, 0, 255),
            'id'   => (int) $id,
        ]);

        Response::json(['success' => true]);
    }

    public function delete(Request $request, string $id): void
    {
        Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT file_path FROM media_files WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => (int) $id]);
        $row = $stmt->fetch();

        if (!$row) {
            Response::error('Медиафайл не найден', 404);
        }

        $del = $pdo->prepare('DELETE FROM media_files WHERE id = :id');
        $del->execute(['id' => (int) $id]);

        UploadService::deletePublicFile($row['file_path']);

        Response::json(['success' => true]);
    }
}