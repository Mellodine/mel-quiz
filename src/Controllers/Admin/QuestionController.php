<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use PDO;
use Throwable;

final class QuestionController
{
    public function index(Request $request, string $projectId): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $this->assertProjectOwner($pdo, (int) $projectId, (int) $admin['id']);

        // Загружаем вопросы с медиафайлом ответа
        $stmt = $pdo->prepare(
            'SELECT q.*,
                    m.original_name AS answer_media_name,
                    m.file_path AS answer_media_path,
                    m.media_type AS answer_media_type,
                    m.duration_sec AS answer_media_duration
             FROM questions q
             LEFT JOIN media_files m ON m.id = q.answer_media_id
             WHERE q.project_id = :pid
             ORDER BY q.points ASC, q.sort_order ASC, q.id ASC'
        );
        $stmt->execute(['pid' => (int) $projectId]);
        $questions = $stmt->fetchAll();

        if (empty($questions)) {
            Response::json(['success' => true, 'items' => []]);
        }

        $qIds = array_map(fn($q) => (int) $q['id'], $questions);
        $placeholders = implode(',', array_fill(0, count($qIds), '?'));

        // Загружаем все карточки для этих вопросов одним запросом
        $cStmt = $pdo->prepare(
            "SELECT c.*,
                    m.original_name AS media_name,
                    m.file_path AS media_path,
                    m.media_type AS media_type,
                    m.duration_sec AS media_duration
             FROM question_cards c
             LEFT JOIN media_files m ON m.id = c.media_id
             WHERE c.question_id IN ({$placeholders})
             ORDER BY c.sort_order ASC, c.id ASC"
        );
        $cStmt->execute($qIds);
        $cards = $cStmt->fetchAll();

        $cardsByQuestion = [];
        foreach ($cards as $card) {
            $qId = (int) $card['question_id'];
            $cardsByQuestion[$qId][] = [
                'id'           => (int) $card['id'],
                'question_id'  => $qId,
                'card_type'    => $card['card_type'],
                'text_content' => $card['text_content'] ?? '',
                'media_id'     => $card['media_id'] ? (int) $card['media_id'] : null,
                'start_sec'    => $card['start_sec'] !== null ? (float) $card['start_sec'] : 0,
                'end_sec'      => $card['end_sec'] !== null ? (float) $card['end_sec'] : null,
                'is_correct'   => (int) $card['is_correct'],
                'sort_order'   => (int) $card['sort_order'],
                'media'        => $card['media_id'] ? [
                    'id'            => (int) $card['media_id'],
                    'original_name' => $card['media_name'],
                    'url'           => '/' . ltrim($card['media_path'], '/'),
                    'media_type'    => $card['media_type'],
                    'duration_sec'  => $card['media_duration'] !== null ? (float) $card['media_duration'] : null,
                ] : null,
            ];
        }

        foreach ($questions as &$q) {
            $qId = (int) $q['id'];
            $q['id'] = $qId;
            $q['project_id'] = (int) $q['project_id'];
            $q['points'] = (int) $q['points'];
            $q['time_limit_sec'] = (int) $q['time_limit_sec'];
            $q['sort_order'] = (int) $q['sort_order'];
            $q['answer_media_id'] = $q['answer_media_id'] ? (int) $q['answer_media_id'] : null;
            $q['answer_start_sec'] = $q['answer_start_sec'] !== null ? (float) $q['answer_start_sec'] : 0;
            $q['answer_end_sec'] = $q['answer_end_sec'] !== null ? (float) $q['answer_end_sec'] : null;
            $q['answer_media'] = $q['answer_media_id'] ? [
                'id'            => (int) $q['answer_media_id'],
                'original_name' => $q['answer_media_name'],
                'url'           => '/' . ltrim($q['answer_media_path'], '/'),
                'media_type'    => $q['answer_media_type'],
                'duration_sec'  => $q['answer_media_duration'] !== null ? (float) $q['answer_media_duration'] : null,
            ] : null;
            unset($q['answer_media_name'], $q['answer_media_path'], $q['answer_media_type'], $q['answer_media_duration']);

            $q['cards'] = $cardsByQuestion[$qId] ?? [];
        }

        Response::json([
            'success' => true,
            'items'   => $questions,
        ]);
    }

    public function store(Request $request, string $projectId): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();
        $this->assertProjectOwner($pdo, (int) $projectId, (int) $admin['id']);

        $data = $this->validateQuestionPayload($request);

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO questions
                 (project_id, title, points, time_limit_sec, sort_order, answer_type, answer_text, answer_media_id, answer_start_sec, answer_end_sec)
                 VALUES
                 (:project_id, :title, :points, :time_limit_sec, :sort_order, :answer_type, :answer_text, :answer_media_id, :answer_start_sec, :answer_end_sec)'
            );
            $stmt->execute([
                'project_id'       => (int) $projectId,
                'title'            => $data['title'],
                'points'           => $data['points'],
                'time_limit_sec'   => $data['time_limit_sec'],
                'sort_order'       => $data['sort_order'],
                'answer_type'      => $data['answer_type'],
                'answer_text'      => $data['answer_text'],
                'answer_media_id'  => $data['answer_media_id'],
                'answer_start_sec' => $data['answer_start_sec'],
                'answer_end_sec'   => $data['answer_end_sec'],
            ]);

            $questionId = (int) $pdo->lastInsertId();
            $this->syncCards($pdo, $questionId, $data['cards']);

            $pdo->commit();
            Response::json(['success' => true, 'id' => $questionId], 201);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка сохранения вопроса: ' . $e->getMessage(), 500);
        }
    }

    public function update(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare(
            'SELECT q.id FROM questions q
             JOIN projects p ON p.id = q.project_id
             WHERE q.id = :id AND p.user_id = :user_id LIMIT 1'
        );
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);
        if (!$stmt->fetch()) {
            Response::error('Вопрос не найден', 404);
        }

        $data = $this->validateQuestionPayload($request);

        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare(
                'UPDATE questions
                 SET title = :title,
                     points = :points,
                     time_limit_sec = :time_limit_sec,
                     sort_order = :sort_order,
                     answer_type = :answer_type,
                     answer_text = :answer_text,
                     answer_media_id = :answer_media_id,
                     answer_start_sec = :answer_start_sec,
                     answer_end_sec = :answer_end_sec
                 WHERE id = :id'
            );
            $upd->execute([
                'title'            => $data['title'],
                'points'           => $data['points'],
                'time_limit_sec'   => $data['time_limit_sec'],
                'sort_order'       => $data['sort_order'],
                'answer_type'      => $data['answer_type'],
                'answer_text'      => $data['answer_text'],
                'answer_media_id'  => $data['answer_media_id'],
                'answer_start_sec' => $data['answer_start_sec'],
                'answer_end_sec'   => $data['answer_end_sec'],
                'id'               => (int) $id,
            ]);

            $this->syncCards($pdo, (int) $id, $data['cards']);

            $pdo->commit();
            Response::json(['success' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            Response::error('Ошибка обновления вопроса: ' . $e->getMessage(), 500);
        }
    }

    public function delete(Request $request, string $id): void
    {
        $admin = Auth::requireAdmin($request);
        $pdo = Database::getConnection();

        $stmt = $pdo->prepare(
            'DELETE q FROM questions q
             JOIN projects p ON p.id = q.project_id
             WHERE q.id = :id AND p.user_id = :user_id'
        );
        $stmt->execute(['id' => (int) $id, 'user_id' => $admin['id']]);

        Response::json(['success' => true]);
    }

    private function assertProjectOwner(PDO $pdo, int $projectId, int $userId): void
    {
        $stmt = $pdo->prepare('SELECT id FROM projects WHERE id = :id AND user_id = :uid LIMIT 1');
        $stmt->execute(['id' => $projectId, 'uid' => $userId]);
        if (!$stmt->fetch()) {
            Response::error('Проект не найден', 404);
        }
    }

    private function validateQuestionPayload(Request $request): array
    {
        $title = trim((string) $request->input('title', ''));
        if ($title === '') {
            Response::error('Введите текст или заголовок вопроса', 422);
        }

        $points = max(10, (int) $request->input('points', 100));
        $timeLimit = min(600, max(5, (int) $request->input('time_limit_sec', 30)));
        $sortOrder = (int) $request->input('sort_order', 0);

        $answerType = (string) $request->input('answer_type', 'text');
        if (!in_array($answerType, ['text', 'audio', 'video', 'image'], true)) {
            $answerType = 'text';
        }

        $answerText = trim((string) $request->input('answer_text', ''));
        $answerMediaId = $request->input('answer_media_id');
        $answerMediaId = $answerMediaId ? (int) $answerMediaId : null;

        $answerStart = $request->input('answer_start_sec');
        $answerStart = ($answerStart !== null && $answerStart !== '') ? max(0, (float) $answerStart) : 0.0;

        $answerEnd = $request->input('answer_end_sec');
        $answerEnd = ($answerEnd !== null && $answerEnd !== '') ? max(0, (float) $answerEnd) : null;

        $rawCards = $request->input('cards', []);
        if (!is_array($rawCards) || count($rawCards) < 1) {
            Response::error('Добавьте хотя бы одну карточку в вопрос', 422);
        }

        $cards = [];
        foreach ($rawCards as $idx => $c) {
            $cType = in_array($c['card_type'] ?? '', ['text', 'audio', 'video', 'image'], true)
                ? $c['card_type']
                : 'text';
            $cards[] = [
                'card_type'    => $cType,
                'text_content' => isset($c['text_content']) ? trim((string) $c['text_content']) : null,
                'media_id'     => !empty($c['media_id']) ? (int) $c['media_id'] : null,
                'start_sec'    => isset($c['start_sec']) && $c['start_sec'] !== '' ? max(0, (float) $c['start_sec']) : 0.0,
                'end_sec'      => isset($c['end_sec']) && $c['end_sec'] !== '' ? max(0, (float) $c['end_sec']) : null,
                'is_correct'   => !empty($c['is_correct']) ? 1 : 0,
                'sort_order'   => $idx,
            ];
        }

        return [
            'title'            => mb_substr($title, 0, 255),
            'points'           => $points,
            'time_limit_sec'   => $timeLimit,
            'sort_order'       => $sortOrder,
            'answer_type'      => $answerType,
            'answer_text'      => $answerText !== '' ? $answerText : null,
            'answer_media_id'  => $answerMediaId,
            'answer_start_sec' => $answerStart,
            'answer_end_sec'   => $answerEnd,
            'cards'            => $cards,
        ];
    }

    private function syncCards(PDO $pdo, int $questionId, array $cards): void
    {
        $del = $pdo->prepare('DELETE FROM question_cards WHERE question_id = :qid');
        $del->execute(['qid' => $questionId]);

        $ins = $pdo->prepare(
            'INSERT INTO question_cards (question_id, card_type, text_content, media_id, start_sec, end_sec, is_correct, sort_order)
             VALUES (:question_id, :card_type, :text_content, :media_id, :start_sec, :end_sec, :is_correct, :sort_order)'
        );

        foreach ($cards as $card) {
            $ins->execute([
                'question_id'  => $questionId,
                'card_type'    => $card['card_type'],
                'text_content' => $card['text_content'],
                'media_id'     => $card['media_id'],
                'start_sec'    => $card['start_sec'],
                'end_sec'      => $card['end_sec'],
                'is_correct'   => $card['is_correct'],
                'sort_order'   => $card['sort_order'],
            ]);
        }
    }
}