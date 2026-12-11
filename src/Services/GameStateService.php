<?php

declare(strict_types=1);

namespace App\Services;

use PDO;

final class GameStateService
{
    public static function getRoomByCode(PDO $pdo, string $roomCode): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT r.*, p.title AS project_title, p.description AS project_description, p.theme_settings AS project_theme_settings
             FROM rooms r
             JOIN projects p ON p.id = r.project_id
             WHERE r.room_code = :code
             LIMIT 1'
        );
        $stmt->execute(['code' => strtoupper(trim($roomCode))]);
        $room = $stmt->fetch();

        return $room ?: null;
    }

    public static function bumpVersion(PDO $pdo, int $roomId): void
    {
        $stmt = $pdo->prepare('UPDATE rooms SET state_version = state_version + 1 WHERE id = :id');
        $stmt->execute(['id' => $roomId]);
    }

    public static function buildState(PDO $pdo, array $room, string $role = 'tv'): array
    {
        $roomId = (int) $room['id'];
        $nowMs = (int) round(microtime(true) * 1000);

        // Проверяем истечение таймера в фазе голосования
        $timerRemainingSec = null;
        if ($room['status'] === 'voting' && !empty($room['timer_ends_at'])) {
            $endsTs = strtotime($room['timer_ends_at']);
            $diff = $endsTs - time();
            $timerRemainingSec = max(0, $diff);

            if ($timerRemainingSec === 0 && !empty($room['current_question_id'])) {
                $qId = (int) $room['current_question_id'];
                $nowMs = (int) round(microtime(true) * 1000);

                $pdo->prepare(
                    'UPDATE room_questions SET is_played = 1, played_at = NOW() WHERE room_id = :rid AND question_id = :qid'
                )->execute(['rid' => $roomId, 'qid' => $qId]);

                $pdo->prepare(
                    'UPDATE rooms
                     SET status = :status,
                         timer_ends_at = NULL,
                         media_command = :cmd,
                         media_command_ts = :ts,
                         state_version = state_version + 1
                     WHERE id = :id'
                )->execute([
                    'status' => 'answer_reveal',
                    'cmd'    => 'play',
                    'ts'     => $nowMs,
                    'id'     => $roomId,
                ]);

                $room['status'] = 'answer_reveal';
                $room['timer_ends_at'] = null;
                $room['media_command'] = 'play';
                $room['media_command_ts'] = $nowMs;
                $room['state_version'] = (int) $room['state_version'] + 1;
                $timerRemainingSec = null;
            }
        }

        // 1. Команды
        $tStmt = $pdo->prepare(
            'SELECT id, name, color, score, captain_player_id, sort_order
             FROM room_teams
             WHERE room_id = :rid
             ORDER BY sort_order ASC, id ASC'
        );
        $tStmt->execute(['rid' => $roomId]);
        $teams = $tStmt->fetchAll();

        // 2. Игроки
        $pStmt = $pdo->prepare(
            'SELECT rp.id, rp.team_id, rp.name, rp.avatar_id, a.file_path AS avatar_path
             FROM room_players rp
             LEFT JOIN avatars a ON a.id = rp.avatar_id
             WHERE rp.room_id = :rid
             ORDER BY rp.id ASC'
        );
        $pStmt->execute(['rid' => $roomId]);
        $players = $pStmt->fetchAll();

        $playersByTeam = [];
        $playersMap = [];
        foreach ($players as $p) {
            $pId = (int) $p['id'];
            $tId = (int) $p['team_id'];
            $item = [
                'id'         => $pId,
                'team_id'    => $tId,
                'name'       => $p['name'],
                'avatar_url' => $p['avatar_path'] ? '/' . ltrim($p['avatar_path'], '/') : null,
            ];
            $playersByTeam[$tId][] = $item;
            $playersMap[$pId] = $item;
        }

        foreach ($teams as &$t) {
            $tId = (int) $t['id'];
            $t['id'] = $tId;
            $t['score'] = (int) $t['score'];
            $t['captain_player_id'] = $t['captain_player_id'] ? (int) $t['captain_player_id'] : null;
            $t['players'] = $playersByTeam[$tId] ?? [];
        }

        // 3. Табло вопросов (группировка по категориям и номиналам)
        $qStmt = $pdo->prepare(
            'SELECT q.id, q.title, q.question_type, q.category, q.points, q.time_limit_sec, q.sort_order, rq.is_played
             FROM room_questions rq
             JOIN questions q ON q.id = rq.question_id
             WHERE rq.room_id = :rid
             ORDER BY q.category ASC, q.points ASC, q.sort_order ASC, q.id ASC'
        );
        $qStmt->execute(['rid' => $roomId]);
        $boardQuestions = $qStmt->fetchAll();
        foreach ($boardQuestions as &$bq) {
            $bq['id'] = (int) $bq['id'];
            $bq['question_type'] = $bq['question_type'] ?? 'choice';
            $bq['category'] = $bq['category'] ?: 'Общая тема';
            $bq['points'] = (int) $bq['points'];
            $bq['time_limit_sec'] = (int) $bq['time_limit_sec'];
            $bq['is_played'] = (int) $bq['is_played'];
            if ($role !== 'host' && (int) $room['current_question_id'] !== $bq['id'] && !$bq['is_played']) {
                $bq['title'] = null;
            }
        }

        // 4. Активный вопрос
        $currentQuestion = null;
        $votes = [];
        $teamAnswers = [];

        if (!empty($room['current_question_id'])) {
            $currQId = (int) $room['current_question_id'];
            $cqStmt = $pdo->prepare(
                'SELECT q.*,
                        m.file_path AS answer_media_path,
                        m.media_type AS answer_media_type,
                        m.original_name AS answer_media_name,
                        aa.file_path AS answer_audio_path,
                        aa.media_type AS answer_audio_type,
                        aa.original_name AS answer_audio_name,
                        bg.file_path AS bg_image_path,
                        bg.media_type AS bg_image_type,
                        bg.original_name AS bg_image_name
                 FROM questions q
                 LEFT JOIN media_files m ON m.id = q.answer_media_id
                 LEFT JOIN media_files aa ON aa.id = q.answer_audio_id
                 LEFT JOIN media_files bg ON bg.id = q.bg_image_id
                 WHERE q.id = :qid LIMIT 1'
            );
            $cqStmt->execute(['qid' => $currQId]);
            $cq = $cqStmt->fetch();

            if ($cq) {
                $cardsStmt = $pdo->prepare(
                    'SELECT c.*, m.file_path AS media_path, m.media_type AS media_type, m.original_name AS media_name
                     FROM question_cards c
                     LEFT JOIN media_files m ON m.id = c.media_id
                     WHERE c.question_id = :qid
                     ORDER BY c.sort_order ASC, c.id ASC'
                );
                $cardsStmt->execute(['qid' => $currQId]);
                $rawCards = $cardsStmt->fetchAll();

                $cards = [];
                $revealAnswer = ($room['status'] === 'answer_reveal' || $role === 'host');

                foreach ($rawCards as $c) {
                    $cards[] = [
                        'id'           => (int) $c['id'],
                        'card_type'    => $c['card_type'],
                        'text_content' => $c['text_content'],
                        'start_sec'    => $c['start_sec'] !== null ? (float) $c['start_sec'] : 0.0,
                        'end_sec'      => $c['end_sec'] !== null ? (float) $c['end_sec'] : null,
                        'is_correct'   => $revealAnswer ? (int) $c['is_correct'] : null,
                        'media'        => $c['media_id'] ? [
                            'url'           => '/' . ltrim($c['media_path'], '/'),
                            'media_type'    => $c['media_type'],
                            'original_name' => $c['media_name'],
                        ] : null,
                    ];
                }

                $currentQuestion = [
                    'id'                => $currQId,
                    'title'             => $cq['title'],
                    'question_type'     => $cq['question_type'] ?? 'choice',
                    'category'          => $cq['category'] ?: 'Общая тема',
                    'points'            => (int) $cq['points'],
                    'time_limit_sec'    => (int) $cq['time_limit_sec'],
                    'bg_color'          => $cq['bg_color'] ?: null,
                    'card_color'        => $cq['card_color'] ?: null,
                    'show_audio_titles' => !empty($cq['show_audio_titles']) ? 1 : 0,
                    'bg_image'          => $cq['bg_image_id'] ? [
                        'url'           => '/' . ltrim($cq['bg_image_path'], '/'),
                        'media_type'    => $cq['bg_image_type'],
                        'original_name' => $cq['bg_image_name'],
                    ] : null,
                    'cards'             => $cards,
                    'answer'            => $revealAnswer ? [
                        'type'            => $cq['answer_type'],
                        'text'            => $cq['answer_text'],
                        'start_sec'       => $cq['answer_start_sec'] !== null ? (float) $cq['answer_start_sec'] : 0.0,
                        'end_sec'         => $cq['answer_end_sec'] !== null ? (float) $cq['answer_end_sec'] : null,
                        'media'           => $cq['answer_media_id'] ? [
                            'url'           => '/' . ltrim($cq['answer_media_path'], '/'),
                            'media_type'    => $cq['answer_media_type'],
                            'original_name' => $cq['answer_media_name'],
                        ] : null,
                        'audio'           => $cq['answer_audio_id'] ? [
                            'url'           => '/' . ltrim($cq['answer_audio_path'], '/'),
                            'media_type'    => $cq['answer_audio_type'],
                            'original_name' => $cq['answer_audio_name'],
                        ] : null,
                        'audio_start_sec' => $cq['answer_audio_start_sec'] !== null ? (float) $cq['answer_audio_start_sec'] : 0.0,
                        'audio_end_sec'   => $cq['answer_audio_end_sec'] !== null ? (float) $cq['answer_audio_end_sec'] : null,
                    ] : null,
                ];
            }

            $vStmt = $pdo->prepare(
                'SELECT pv.player_id, pv.card_id, pv.text_answer, rp.team_id, rp.name AS player_name
                 FROM player_votes pv
                 JOIN room_players rp ON rp.id = pv.player_id
                 WHERE pv.room_id = :rid AND pv.question_id = :qid'
            );
            $vStmt->execute(['rid' => $roomId, 'qid' => $currQId]);
            foreach ($vStmt->fetchAll() as $v) {
                $votes[] = [
                    'player_id'   => (int) $v['player_id'],
                    'player_name' => $v['player_name'],
                    'team_id'     => (int) $v['team_id'],
                    'card_id'     => $v['card_id'] ? (int) $v['card_id'] : null,
                    'text_answer' => $v['text_answer'],
                ];
            }

            $taStmt = $pdo->prepare(
                'SELECT team_id, card_id, text_answer, is_correct, is_reviewed, points_awarded
                 FROM team_answers
                 WHERE room_id = :rid AND question_id = :qid'
            );
            $taStmt->execute(['rid' => $roomId, 'qid' => $currQId]);
            $canSeeAnswers = ($room['status'] === 'answer_reveal' || $role === 'host');
            foreach ($taStmt->fetchAll() as $ta) {
                $teamAnswers[] = [
                    'team_id'        => (int) $ta['team_id'],
                    'card_id'        => $ta['card_id'] ? (int) $ta['card_id'] : null,
                    'text_answer'    => ($canSeeAnswers || $role === 'player') ? $ta['text_answer'] : null,
                    'is_correct'     => $canSeeAnswers ? (int) $ta['is_correct'] : null,
                    'is_reviewed'    => (int) $ta['is_reviewed'],
                    'points_awarded' => (int) $ta['points_awarded'],
                ];
            }
        }

        // 5. Финальная статистика
        $leaderboard = null;
        if ($room['status'] === 'finished') {
            $leaderboard = self::buildFinalLeaderboard($pdo, $roomId, $teams, $playersMap);
        }

        $themeSettings = [];
        if (!empty($room['project_theme_settings'])) {
            $decodedTheme = json_decode((string) $room['project_theme_settings'], true);
            if (is_array($decodedTheme)) {
                $themeSettings = $decodedTheme;
            }
        }

        return [
            'room' => [
                'id'                  => $roomId,
                'room_code'           => $room['room_code'],
                'project_title'       => $room['project_title'],
                'status'              => $room['status'],
                'current_question_id' => $room['current_question_id'] ? (int) $room['current_question_id'] : null,
                'active_card_id'      => $room['active_card_id'] ? (int) $room['active_card_id'] : null,
                'media_command'       => $room['media_command'],
                'media_command_ts'    => (int) $room['media_command_ts'],
                'timer_remaining_sec' => $timerRemainingSec,
                'state_version'       => (int) $room['state_version'],
                'server_time_ms'      => $nowMs,
                'theme'               => $themeSettings,
            ],
            'teams'            => $teams,
            'board_questions'  => $boardQuestions,
            'current_question' => $currentQuestion,
            'votes'            => $votes,
            'team_answers'     => $teamAnswers,
            'leaderboard'      => $leaderboard,
        ];
    }

    private static function buildFinalLeaderboard(PDO $pdo, int $roomId, array $teams, array $playersMap): array
    {
        $sortedTeams = $teams;
        usort($sortedTeams, fn($a, $b) => $b['score'] <=> $a['score']);

        $stmt = $pdo->prepare(
            'SELECT pv.player_id,
                    COUNT(pv.id) AS total_votes,
                    SUM(CASE WHEN qc.is_correct = 1 THEN 1 ELSE 0 END) AS correct_votes
             FROM player_votes pv
             JOIN question_cards qc ON qc.id = pv.card_id
             WHERE pv.room_id = :rid
             GROUP BY pv.player_id'
        );
        $stmt->execute(['rid' => $roomId]);
        $statsByPlayer = [];
        foreach ($stmt->fetchAll() as $row) {
            $statsByPlayer[(int) $row['player_id']] = [
                'total_votes'   => (int) $row['total_votes'],
                'correct_votes' => (int) $row['correct_votes'],
            ];
        }

        $playerStats = [];
        foreach ($playersMap as $pId => $pInfo) {
            $st = $statsByPlayer[$pId] ?? ['total_votes' => 0, 'correct_votes' => 0];
            $accuracy = $st['total_votes'] > 0
                ? (int) round(($st['correct_votes'] / $st['total_votes']) * 100)
                : 0;

            $playerStats[] = [
                'player_id'     => $pId,
                'name'          => $pInfo['name'],
                'team_id'       => $pInfo['team_id'],
                'avatar_url'    => $pInfo['avatar_url'],
                'total_votes'   => $st['total_votes'],
                'correct_votes' => $st['correct_votes'],
                'accuracy'      => $accuracy,
            ];
        }

        usort($playerStats, function ($a, $b) {
            if ($b['correct_votes'] !== $a['correct_votes']) {
                return $b['correct_votes'] <=> $a['correct_votes'];
            }
            return $b['accuracy'] <=> $a['accuracy'];
        });

        return [
            'teams'   => $sortedTeams,
            'players' => $playerStats,
        ];
    }
}