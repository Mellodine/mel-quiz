<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use Throwable;

final class ProjectController
{
    private function decodeTheme(?string $raw): array
    {
        if (!$raw) {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    public function index(Request $request): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare(
            'SELECT p.id, p.title, p.description, p.status, p.theme_settings, p.created_at, p.updated_at,
                    COUNT(q.id) AS questions_count
             FROM projects p
             LEFT JOIN questions q ON q.project_id = p.id
             WHERE p.user_id = :user_id
             GROUP BY p.id
             ORDER BY p.updated_at DESC, p.id DESC'
        );
        $stmt->execute(['user_id' => $admin['id']]);
        $items = $stmt->fetchAll();

        $roomStmt = $pdo->prepare(
            'SELECT id, room_code, host_token, status, created_at
             FROM rooms
             WHERE project_id = :pid
             ORDER BY id DESC
             LIMIT 1'
        );

        foreach ($items as &$item) {
            $item['id'] = (int) $item['id'];
            $item['questions_count'] = (int) $item['questions_count'];
            $item['theme_settings'] = $this->decodeTheme($item['theme_settings'] ?? null);

            $roomStmt->execute(['pid' => $item['id']]);
            $lastRoom = $roomStmt->fetch();

            if ($lastRoom) {
                $item['active_room'] = [
                    'id'         => (int) $lastRoom['id'],
                    'room_code'  => $lastRoom['room_code'],
                    'host_token' => $lastRoom['host_token'],
                    'status'     => $lastRoom['status'],
                    'tv_url'     => '/tv/' . $lastRoom['room_code'],
                    'host_url'   => '/host/' . $lastRoom['room_code'] . '?token=' . $lastRoom['host_token'],
                ];
            } else {
                $item['active_room'] = null;
            }
        }

        Response::json([
            'success' => true,
            'items'   => $items,
        ]);
    }

    public function show(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare(
            'SELECT id, title, description, status, theme_settings, created_at, updated_at
             FROM projects
             WHERE id = :id AND user_id = :user_id
             LIMIT 1'
        );
        $stmt->execute([
            'id'      => (int) $id,
            'user_id' => $admin['id'],
        ]);
        $project = $stmt->fetch();

        if (!$project) {
            Response::error('Проект не найден', 404);
        }

        $project['id'] = (int) $project['id'];
        $project['theme_settings'] = $this->decodeTheme($project['theme_settings'] ?? null);

        Response::json([
            'success' => true,
            'project' => $project,
        ]);
    }

    public function store(Request $request): void
    {
        $admin = Auth::requireAdmin($request);
        $title = trim((string) $request->input('title', ''));
        $description = trim((string) $request->input('description', ''));

        if ($title === '') {
            Response::error('Введите название проекта', 422);
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            'INSERT INTO projects (user_id, title, description, status)
             VALUES (:user_id, :title, :description, :status)'
        );
        $stmt->execute([
            'user_id'     => $admin['id'],
            'title'       => mb_substr($title, 0, 255),
            'description' => $description !== '' ? $description : null,
            'status'      => 'draft',
        ]);

        Response::json([
            'success' => true,
            'id'      => (int) $pdo->lastInsertId(),
        ], 201);
    }

    public function update(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT id, title, description, status, theme_settings FROM projects WHERE id = :id AND user_id = :user_id LIMIT 1');
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);
        $existing = $stmt->fetch();

        if (!$existing) {
            Response::error('Проект не найден', 404);
        }

        $title = trim((string) $request->input('title', $existing['title']));
        $description = $request->input('description', $existing['description']);
        $status = (string) $request->input('status', $existing['status']);
        $incomingTheme = $request->input('theme_settings', null);

        if ($title === '') {
            Response::error('Название проекта не может быть пустым', 422);
        }

        if (!in_array($status, ['draft', 'published'], true)) {
            $status = $existing['status'];
        }

        if ($status === 'published') {
            $qStmt = $pdo->prepare('SELECT COUNT(*) FROM questions WHERE project_id = :pid');
            $qStmt->execute(['pid' => (int) $id]);
            if ((int) $qStmt->fetchColumn() < 1) {
                Response::error('Чтобы опубликовать игру, добавьте хотя бы 1 вопрос', 422);
            }
        }

        $themeJson = $existing['theme_settings'];
        if (is_array($incomingTheme)) {
            $themeJson = json_encode($incomingTheme, JSON_UNESCAPED_UNICODE);
        }

        $upd = $pdo->prepare(
            'UPDATE projects
             SET title = :title, description = :description, status = :status, theme_settings = :theme_settings
             WHERE id = :id'
        );
        $upd->execute([
            'title'          => mb_substr($title, 0, 255),
            'description'    => $description !== null && trim((string) $description) !== '' ? trim((string) $description) : null,
            'status'         => $status,
            'theme_settings' => $themeJson,
            'id'             => (int) $id,
        ]);

        // Увеличиваем state_version активных комнат проекта, чтобы экран ТВ сразу обновил оформление
        $pdo->prepare('UPDATE rooms SET state_version = state_version + 1 WHERE project_id = :pid')
            ->execute(['pid' => (int) $id]);

        Response::json(['success' => true]);
    }

    public function delete(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('DELETE FROM projects WHERE id = :id AND user_id = :user_id');
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);

        Response::json(['success' => true]);
    }

    public function launch(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT id, title, status FROM projects WHERE id = :id AND user_id = :user_id LIMIT 1');
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);
        $project = $stmt->fetch();

        if (!$project) {
            Response::error('Проект не найден', 404);
        }

        if ($project['status'] !== 'published') {
            Response::error('Нельзя запустить черновик. Сначала опубликуйте проект.', 422);
        }

        $qStmt = $pdo->prepare('SELECT id FROM questions WHERE project_id = :pid ORDER BY points ASC, sort_order ASC, id ASC');
        $qStmt->execute(['pid' => (int) $id]);
        $questionIds = $qStmt->fetchAll(\PDO::FETCH_COLUMN);

        if (count($questionIds) < 1) {
            Response::error('В проекте нет ни одного вопроса для запуска игры', 422);
        }

        $pdo->beginTransaction();
        try {
            $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            $roomCode = '';
            for ($attempt = 0; $attempt < 15; $attempt++) {
                $candidate = '';
                for ($i = 0; $i < 4; $i++) {
                    $candidate .= $alphabet[random_int(0, strlen($alphabet) - 1)];
                }
                $check = $pdo->prepare('SELECT id FROM rooms WHERE room_code = :code LIMIT 1');
                $check->execute(['code' => $candidate]);
                if (!$check->fetch()) {
                    $roomCode = $candidate;
                    break;
                }
            }

            if ($roomCode === '') {
                throw new \RuntimeException('Не удалось сгенерировать код комнаты');
            }

            $hostToken = bin2hex(random_bytes(24));

            $roomIns = $pdo->prepare(
                'INSERT INTO rooms (project_id, room_code, host_token, status)
                 VALUES (:project_id, :room_code, :host_token, :status)'
            );
            $roomIns->execute([
                'project_id' => (int) $id,
                'room_code'  => $roomCode,
                'host_token' => $hostToken,
                'status'     => 'lobby',
            ]);
            $roomId = (int) $pdo->lastInsertId();

            $rqIns = $pdo->prepare('INSERT INTO room_questions (room_id, question_id, is_played) VALUES (:room_id, :question_id, 0)');
            foreach ($questionIds as $qId) {
                $rqIns->execute([
                    'room_id'     => $roomId,
                    'question_id' => (int) $qId,
                ]);
            }

            $pdo->commit();

            Response::json([
                'success'    => true,
                'room_code'  => $roomCode,
                'host_token' => $hostToken,
                'tv_url'     => '/tv/' . $roomCode,
                'host_url'   => '/host/' . $roomCode . '?token=' . $hostToken,
            ]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка запуска комнаты: ' . $e->getMessage(), 500);
        }
    }

    public function resetRoom(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare('SELECT id FROM projects WHERE id = :id AND user_id = :user_id LIMIT 1');
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);
        if (!$stmt->fetch()) {
            Response::error('Проект не найден', 404);
        }

        $rStmt = $pdo->prepare('SELECT id, room_code, host_token FROM rooms WHERE project_id = :pid ORDER BY id DESC LIMIT 1');
        $rStmt->execute(['pid' => (int) $id]);
        $room = $rStmt->fetch();

        if (!$room) {
            Response::error('Активная комната не найдена', 404);
        }

        $roomId = (int) $room['id'];

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM team_answers WHERE room_id = :rid')->execute(['rid' => $roomId]);
            $pdo->prepare('DELETE FROM player_votes WHERE room_id = :rid')->execute(['rid' => $roomId]);
            $pdo->prepare('DELETE FROM room_players WHERE room_id = :rid')->execute(['rid' => $roomId]);
            $pdo->prepare('DELETE FROM room_teams WHERE room_id = :rid')->execute(['rid' => $roomId]);

            $pdo->prepare('DELETE FROM room_questions WHERE room_id = :rid')->execute(['rid' => $roomId]);
            $qStmt = $pdo->prepare('SELECT id FROM questions WHERE project_id = :pid ORDER BY points ASC, sort_order ASC, id ASC');
            $qStmt->execute(['pid' => (int) $id]);
            $rqIns = $pdo->prepare('INSERT INTO room_questions (room_id, question_id, is_played) VALUES (:rid, :qid, 0)');
            foreach ($qStmt->fetchAll(\PDO::FETCH_COLUMN) as $qId) {
                $rqIns->execute(['rid' => $roomId, 'qid' => (int) $qId]);
            }

            $upd = $pdo->prepare(
                'UPDATE rooms
                 SET status = :status,
                     current_question_id = NULL,
                     active_card_id = NULL,
                     media_command = :cmd,
                     media_command_ts = 0,
                     timer_ends_at = NULL,
                     finished_at = NULL,
                     state_version = state_version + 1
                 WHERE id = :rid'
            );
            $upd->execute([
                'status' => 'lobby',
                'cmd'    => 'stop',
                'rid'    => $roomId,
            ]);

            $pdo->commit();

            Response::json([
                'success'    => true,
                'room_code'  => $room['room_code'],
                'host_token' => $room['host_token'],
                'tv_url'     => '/tv/' . $room['room_code'],
                'host_url'   => '/host/' . $room['room_code'] . '?token=' . $room['host_token'],
            ]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка сброса игры: ' . $e->getMessage(), 500);
        }
    }
}