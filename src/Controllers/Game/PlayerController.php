<?php

declare(strict_types=1);

namespace App\Controllers\Game;

use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Services\GameStateService;
use Throwable;

final class PlayerController
{
    public function join(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = GameStateService::getRoomByCode($pdo, $code);

        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        $name = trim((string) $request->input('name', ''));
        $teamId = (int) $request->input('team_id', 0);
        $avatarId = $request->input('avatar_id') ? (int) $request->input('avatar_id') : null;
        $sessionToken = trim((string) $request->input('session_token', ''));

        if ($name === '') {
            Response::error('Введите ваше имя', 422);
        }
        if ($teamId <= 0) {
            Response::error('Выберите команду', 422);
        }

        // Проверяем, что команда принадлежит этой комнате
        $tStmt = $pdo->prepare('SELECT id, captain_player_id FROM room_teams WHERE id = :tid AND room_id = :rid LIMIT 1');
        $tStmt->execute(['tid' => $teamId, 'rid' => (int) $room['id']]);
        $team = $tStmt->fetch();

        if (!$team) {
            Response::error('Команда не найдена', 404);
        }

        if ($sessionToken === '') {
            $sessionToken = bin2hex(random_bytes(24));
        }

        $pdo->beginTransaction();
        try {
            // Проверяем, не заходил ли уже этот браузер в эту комнату
            $existStmt = $pdo->prepare('SELECT id FROM room_players WHERE room_id = :rid AND session_token = :tok LIMIT 1');
            $existStmt->execute(['rid' => (int) $room['id'], 'tok' => $sessionToken]);
            $existingPlayer = $existStmt->fetch();

            if ($existingPlayer) {
                $playerId = (int) $existingPlayer['id'];
                $upd = $pdo->prepare(
                    'UPDATE room_players SET name = :name, team_id = :tid, avatar_id = :aid WHERE id = :id'
                );
                $upd->execute([
                    'name' => mb_substr($name, 0, 60),
                    'tid'  => $teamId,
                    'aid'  => $avatarId,
                    'id'   => $playerId,
                ]);
            } else {
                $ins = $pdo->prepare(
                    'INSERT INTO room_players (room_id, team_id, avatar_id, name, session_token)
                     VALUES (:rid, :tid, :aid, :name, :tok)'
                );
                $ins->execute([
                    'rid'  => (int) $room['id'],
                    'tid'  => $teamId,
                    'aid'  => $avatarId,
                    'name' => mb_substr($name, 0, 60),
                    'tok'  => $sessionToken,
                ]);
                $playerId = (int) $pdo->lastInsertId();
            }

            // Если у команды ещё нет капитана — первый вошедший становится капитаном
            if (empty($team['captain_player_id'])) {
                $capUpd = $pdo->prepare('UPDATE room_teams SET captain_player_id = :pid WHERE id = :tid');
                $capUpd->execute(['pid' => $playerId, 'tid' => $teamId]);
            }

            GameStateService::bumpVersion($pdo, (int) $room['id']);
            $pdo->commit();

            Response::json([
                'success'       => true,
                'player_id'     => $playerId,
                'session_token' => $sessionToken,
            ]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка входа в игру: ' . $e->getMessage(), 500);
        }
    }

    public function me(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = GameStateService::getRoomByCode($pdo, $code);
        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        $token = $request->header('X-Player-Token') ?? (string) $request->input('session_token', '');
        if ($token === '') {
            Response::json(['success' => true, 'player' => null]);
        }

        $stmt = $pdo->prepare(
            'SELECT rp.id, rp.team_id, rp.name, rp.avatar_id, a.file_path AS avatar_path
             FROM room_players rp
             LEFT JOIN avatars a ON a.id = rp.avatar_id
             WHERE rp.room_id = :rid AND rp.session_token = :tok
             LIMIT 1'
        );
        $stmt->execute(['rid' => (int) $room['id'], 'tok' => $token]);
        $player = $stmt->fetch();

        if (!$player) {
            Response::json(['success' => true, 'player' => null]);
        }

        Response::json([
            'success' => true,
            'player'  => [
                'id'         => (int) $player['id'],
                'team_id'    => (int) $player['team_id'],
                'name'       => $player['name'],
                'avatar_url' => $player['avatar_path'] ? '/' . ltrim($player['avatar_path'], '/') : null,
            ],
        ]);
    }

    /**
     * Голос-подсказка игрока внутри команды в Фазе 2
     */
    public function vote(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = GameStateService::getRoomByCode($pdo, $code);
        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        if ($room['status'] !== 'voting' || empty($room['current_question_id'])) {
            Response::error('Голосование сейчас закрыто', 422);
        }

        $token = $request->header('X-Player-Token') ?? (string) $request->input('session_token', '');
        $pStmt = $pdo->prepare('SELECT id, team_id FROM room_players WHERE room_id = :rid AND session_token = :tok LIMIT 1');
        $pStmt->execute(['rid' => (int) $room['id'], 'tok' => $token]);
        $player = $pStmt->fetch();

        if (!$player) {
            Response::error('Игрок не авторизован в комнате', 401);
        }

        $cardId = (int) $request->input('card_id', 0);
        $qId = (int) $room['current_question_id'];

        $ins = $pdo->prepare(
            'INSERT INTO player_votes (room_id, question_id, player_id, card_id)
             VALUES (:rid, :qid, :pid, :cid)
             ON DUPLICATE KEY UPDATE card_id = VALUES(card_id)'
        );
        $ins->execute([
            'rid' => (int) $room['id'],
            'qid' => $qId,
            'pid' => (int) $player['id'],
            'cid' => $cardId,
        ]);

        GameStateService::bumpVersion($pdo, (int) $room['id']);
        Response::json(['success' => true]);
    }

    /**
     * Фиксация итогового ответа команды Капитаном в Фазе 2
     */
    public function submitTeamAnswer(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = GameStateService::getRoomByCode($pdo, $code);
        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        if ($room['status'] !== 'voting' || empty($room['current_question_id'])) {
            Response::error('Приём ответов закрыт', 422);
        }

        $token = $request->header('X-Player-Token') ?? (string) $request->input('session_token', '');
        $pStmt = $pdo->prepare(
            'SELECT rp.id, rp.team_id, rt.captain_player_id
             FROM room_players rp
             JOIN room_teams rt ON rt.id = rp.team_id
             WHERE rp.room_id = :rid AND rp.session_token = :tok
             LIMIT 1'
        );
        $pStmt->execute(['rid' => (int) $room['id'], 'tok' => $token]);
        $player = $pStmt->fetch();

        if (!$player) {
            Response::error('Игрок не найден', 401);
        }

        if ((int) $player['captain_player_id'] !== (int) $player['id']) {
            Response::error('Только капитан может зафиксировать ответ команды', 403);
        }

        $cardId = (int) $request->input('card_id', 0);
        $qId = (int) $room['current_question_id'];
        $teamId = (int) $player['team_id'];

        // Проверяем карточку и номинал вопроса
        $cStmt = $pdo->prepare(
            'SELECT qc.is_correct, q.points
             FROM question_cards qc
             JOIN questions q ON q.id = qc.question_id
             WHERE qc.id = :cid AND qc.question_id = :qid
             LIMIT 1'
        );
        $cStmt->execute(['cid' => $cardId, 'qid' => $qId]);
        $cardInfo = $cStmt->fetch();

        if (!$cardInfo) {
            Response::error('Вариант ответа не найден', 404);
        }

        $isCorrect = (int) $cardInfo['is_correct'] === 1;
        $pointsAwarded = $isCorrect ? (int) $cardInfo['points'] : 0;

        $pdo->beginTransaction();
        try {
            // Записываем и свой голос капитана в player_votes для личной статистики
            $vIns = $pdo->prepare(
                'INSERT INTO player_votes (room_id, question_id, player_id, card_id)
                 VALUES (:rid, :qid, :pid, :cid)
                 ON DUPLICATE KEY UPDATE card_id = VALUES(card_id)'
            );
            $vIns->execute([
                'rid' => (int) $room['id'],
                'qid' => $qId,
                'pid' => (int) $player['id'],
                'cid' => $cardId,
            ]);

            // Фиксируем ответ команды (один раз за раунд)
            $taCheck = $pdo->prepare('SELECT id FROM team_answers WHERE room_id = :rid AND question_id = :qid AND team_id = :tid LIMIT 1');
            $taCheck->execute(['rid' => (int) $room['id'], 'qid' => $qId, 'tid' => $teamId]);
            if ($taCheck->fetch()) {
                $pdo->rollBack();
                Response::error('Ответ вашей команды уже зафиксирован', 422);
            }

            $taIns = $pdo->prepare(
                'INSERT INTO team_answers (room_id, question_id, team_id, card_id, is_correct, points_awarded)
                 VALUES (:rid, :qid, :tid, :cid, :correct, :pts)'
            );
            $taIns->execute([
                'rid'     => (int) $room['id'],
                'qid'     => $qId,
                'tid'     => $teamId,
                'cid'     => $cardId,
                'correct' => $isCorrect ? 1 : 0,
                'pts'     => $pointsAwarded,
            ]);

            if ($pointsAwarded > 0) {
                $scoreUpd = $pdo->prepare('UPDATE room_teams SET score = score + :pts WHERE id = :tid');
                $scoreUpd->execute(['pts' => $pointsAwarded, 'tid' => $teamId]);
            }

            GameStateService::bumpVersion($pdo, (int) $room['id']);
            $pdo->commit();

            Response::json(['success' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка отправки ответа: ' . $e->getMessage(), 500);
        }
    }
}