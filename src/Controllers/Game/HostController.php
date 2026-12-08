<?php

declare(strict_types=1);

namespace App\Controllers\Game;

use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Services\GameStateService;
use PDO;

final class HostController
{
    private function requireHostRoom(PDO $pdo, Request $request, string $code): array
    {
        $room = GameStateService::getRoomByCode($pdo, $code);
        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        $token = $request->header('X-Host-Token') ?? (string) $request->input('token', '');
        if ($token === '' || !hash_equals($room['host_token'], $token)) {
            Response::error('Неверный токен ведущего', 403);
        }

        return $room;
    }

    public function createTeam(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $name = trim((string) $request->input('name', ''));
        $color = trim((string) $request->input('color', '#6366F1'));

        if ($name === '') {
            Response::error('Введите название команды', 422);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO room_teams (room_id, name, color) VALUES (:rid, :name, :color)'
        );
        $stmt->execute([
            'rid'   => (int) $room['id'],
            'name'  => mb_substr($name, 0, 100),
            'color' => $color ?: '#6366F1',
        ]);

        GameStateService::bumpVersion($pdo, (int) $room['id']);
        Response::json(['success' => true, 'id' => (int) $pdo->lastInsertId()]);
    }

    public function deleteTeam(Request $request, string $code, string $teamId): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $stmt = $pdo->prepare('DELETE FROM room_teams WHERE id = :tid AND room_id = :rid');
        $stmt->execute(['tid' => (int) $teamId, 'rid' => (int) $room['id']]);

        GameStateService::bumpVersion($pdo, (int) $room['id']);
        Response::json(['success' => true]);
    }

    public function setCaptain(Request $request, string $code, string $teamId): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);
        $playerId = (int) $request->input('player_id', 0);

        $stmt = $pdo->prepare(
            'UPDATE room_teams SET captain_player_id = :pid WHERE id = :tid AND room_id = :rid'
        );
        $stmt->execute([
            'pid' => $playerId > 0 ? $playerId : null,
            'tid' => (int) $teamId,
            'rid' => (int) $room['id'],
        ]);

        GameStateService::bumpVersion($pdo, (int) $room['id']);
        Response::json(['success' => true]);
    }

    public function startGame(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 current_question_id = NULL,
                 active_card_id = NULL,
                 media_command = :cmd,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status' => 'board',
            'cmd'    => 'stop',
            'id'     => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    public function selectQuestion(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);
        $questionId = (int) $request->input('question_id', 0);

        $check = $pdo->prepare('SELECT question_id FROM room_questions WHERE room_id = :rid AND question_id = :qid LIMIT 1');
        $check->execute(['rid' => (int) $room['id'], 'qid' => $questionId]);
        if (!$check->fetch()) {
            Response::error('Вопрос не найден в этой комнате', 404);
        }

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 current_question_id = :qid,
                 active_card_id = NULL,
                 media_command = :cmd,
                 timer_ends_at = NULL,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status' => 'presentation',
            'qid'    => $questionId,
            'cmd'    => 'stop',
            'id'     => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Фаза 1: Ведущий по очереди запускает воспроизведение карточек вопроса на экране ТВ
     */
    public function playCard(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $cardId = $request->input('card_id');
        $command = (string) $request->input('command', 'play'); // play | pause | stop
        if (!in_array($command, ['play', 'pause', 'stop'], true)) {
            $command = 'play';
        }

        $nowMs = (int) round(microtime(true) * 1000);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET active_card_id = :cid,
                 media_command = :cmd,
                 media_command_ts = :ts,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'cid' => $cardId ? (int) $cardId : null,
            'cmd' => $command,
            'ts'  => $nowMs,
            'id'  => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Фаза 2: Запуск таймера голосования для команд и игроков
     */
    public function startVoting(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        if (empty($room['current_question_id'])) {
            Response::error('Сначала выберите вопрос', 422);
        }

        $qStmt = $pdo->prepare('SELECT time_limit_sec FROM questions WHERE id = :qid LIMIT 1');
        $qStmt->execute(['qid' => (int) $room['current_question_id']]);
        $seconds = (int) ($qStmt->fetchColumn() ?: 30);

        $endsAt = date('Y-m-d H:i:s', time() + $seconds);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 timer_ends_at = :ends_at,
                 media_command = :cmd,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status'  => 'voting',
            'ends_at' => $endsAt,
            'cmd'     => 'stop',
            'id'      => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Фаза 3: Показ правильного ответа и воспроизведение мультимедиа ответа на ТВ
     */
    public function revealAnswer(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        if (empty($room['current_question_id'])) {
            Response::error('Нет активного вопроса', 422);
        }

        $qId = (int) $room['current_question_id'];
        $nowMs = (int) round(microtime(true) * 1000);

        // Помечаем вопрос как сыгранный на табло
        $rq = $pdo->prepare(
            'UPDATE room_questions SET is_played = 1, played_at = NOW() WHERE room_id = :rid AND question_id = :qid'
        );
        $rq->execute(['rid' => (int) $room['id'], 'qid' => $qId]);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 timer_ends_at = NULL,
                 media_command = :cmd,
                 media_command_ts = :ts,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status' => 'answer_reveal',
            'cmd'    => 'play',
            'ts'     => $nowMs,
            'id'     => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Возврат на игровое табло («Своя игра»)
     */
    public function backToBoard(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 current_question_id = NULL,
                 active_card_id = NULL,
                 media_command = :cmd,
                 timer_ends_at = NULL,
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status' => 'board',
            'cmd'    => 'stop',
            'id'     => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Завершение игры и показ финального рейтинга + личной статистики
     */
    public function finishGame(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        $upd = $pdo->prepare(
            'UPDATE rooms
             SET status = :status,
                 current_question_id = NULL,
                 active_card_id = NULL,
                 media_command = :cmd,
                 finished_at = NOW(),
                 state_version = state_version + 1
             WHERE id = :id'
        );
        $upd->execute([
            'status' => 'finished',
            'cmd'    => 'stop',
            'id'     => (int) $room['id'],
        ]);

        Response::json(['success' => true]);
    }

    /**
     * Ручная проверка текстового ответа команды ведущим (вопросы типа free_text).
     * Верный ответ: +points, неверный ответ: -points.
     */
    public function gradeTeamAnswer(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = $this->requireHostRoom($pdo, $request, $code);

        if (empty($room['current_question_id'])) {
            Response::error('Нет активного вопроса', 422);
        }

        $teamId = (int) $request->input('team_id', 0);
        $isCorrect = !empty($request->input('is_correct'));
        $qId = (int) $room['current_question_id'];
        $roomId = (int) $room['id'];

        $qStmt = $pdo->prepare('SELECT points FROM questions WHERE id = :qid LIMIT 1');
        $qStmt->execute(['qid' => $qId]);
        $questionPoints = (int) ($qStmt->fetchColumn() ?: 0);

        $taStmt = $pdo->prepare(
            'SELECT id, points_awarded FROM team_answers WHERE room_id = :rid AND question_id = :qid AND team_id = :tid LIMIT 1'
        );
        $taStmt->execute(['rid' => $roomId, 'qid' => $qId, 'tid' => $teamId]);
        $existingAnswer = $taStmt->fetch();

        if (!$existingAnswer) {
            Response::error('Команда не отправила ответ на этот вопрос', 422);
        }

        $oldAwarded = (int) $existingAnswer['points_awarded'];
        $newAwarded = $isCorrect ? $questionPoints : -$questionPoints;
        $delta = $newAwarded - $oldAwarded;

        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare(
                'UPDATE team_answers
                 SET is_correct = :correct,
                     is_reviewed = 1,
                     points_awarded = :pts
                 WHERE id = :id'
            );
            $upd->execute([
                'correct' => $isCorrect ? 1 : 0,
                'pts'     => $newAwarded,
                'id'      => (int) $existingAnswer['id'],
            ]);

            if ($delta !== 0) {
                $scoreUpd = $pdo->prepare('UPDATE room_teams SET score = score + :delta WHERE id = :tid AND room_id = :rid');
                $scoreUpd->execute([
                    'delta' => $delta,
                    'tid'   => $teamId,
                    'rid'   => $roomId,
                ]);
            }

            GameStateService::bumpVersion($pdo, $roomId);
            $pdo->commit();

            Response::json(['success' => true]);
        } catch (\Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка оценки ответа: ' . $e->getMessage(), 500);
        }
    }
}