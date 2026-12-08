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

        $stmt = $pdo->prepare(
            'SELECT q.*,
                    m.original_name AS answer_media_name,
                    m.file_path AS answer_media_path,
                    m.media_type AS answer_media_type,
                    m.duration_sec AS answer_media_duration,
                    aa.original_name AS answer_audio_name,
                    aa.file_path AS answer_audio_path,
                    aa.media_type AS answer_audio_type,
                    aa.duration_sec AS answer_audio_duration,
                    bg.original_name AS bg_image_name,
                    bg.file_path AS bg_image_path,
                    bg.media_type AS bg_image_type
             FROM questions q
             LEFT JOIN media_files m ON m.id = q.answer_media_id
             LEFT JOIN media_files aa ON aa.id = q.answer_audio_id
             LEFT JOIN media_files bg ON bg.id = q.bg_image_id
             WHERE q.project_id = :pid
             ORDER BY q.category ASC, q.points ASC, q.sort_order ASC, q.id ASC'
        );
        $stmt->execute(['pid' => (int) $projectId]);
        $questions = $stmt->fetchAll();

        if (empty($questions)) {
            Response::json(['success' => true, 'items' => []]);
        }

        $qIds = array_map(fn($q) => (int) $q['id'], $questions);
        $placeholders = implode(',', array_fill(0, count($qIds), '?'));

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
            $q['question_type'] = $q['question_type'] ?? 'choice';
            $q['category'] = $q['category'] ?: 'Общая тема';
            $q['points'] = (int) $q['points'];
            $q['time_limit_sec'] = (int) $q['time_limit_sec'];
            $q['sort_order'] = (int) $q['sort_order'];

            $q['bg_color'] = $q['bg_color'] ?: null;
            $q['card_color'] = $q['card_color'] ?: null;
            $q['show_audio_titles'] = !empty($q['show_audio_titles']) ? 1 : 0;
            $q['bg_image_id'] = $q['bg_image_id'] ? (int) $q['bg_image_id'] : null;
            $q['bg_image'] = $q['bg_image_id'] ? [
                'id'            => (int) $q['bg_image_id'],
                'original_name' => $q['bg_image_name'],
                'url'           => '/' . ltrim($q['bg_image_path'], '/'),
                'media_type'    => $q['bg_image_type'],
            ] : null;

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

            $q['answer_audio_id'] = $q['answer_audio_id'] ? (int) $q['answer_audio_id'] : null;
            $q['answer_audio_start_sec'] = $q['answer_audio_start_sec'] !== null ? (float) $q['answer_audio_start_sec'] : 0;
            $q['answer_audio_end_sec'] = $q['answer_audio_end_sec'] !== null ? (float) $q['answer_audio_end_sec'] : null;
            $q['answer_audio'] = $q['answer_audio_id'] ? [
                'id'            => (int) $q['answer_audio_id'],
                'original_name' => $q['answer_audio_name'],
                'url'           => '/' . ltrim($q['answer_audio_path'], '/'),
                'media_type'    => $q['answer_audio_type'],
                'duration_sec'  => $q['answer_audio_duration'] !== null ? (float) $q['answer_audio_duration'] : null,
            ] : null;

            unset(
                $q['answer_media_name'], $q['answer_media_path'], $q['answer_media_type'], $q['answer_media_duration'],
                $q['answer_audio_name'], $q['answer_audio_path'], $q['answer_audio_type'], $q['answer_audio_duration'],
                $q['bg_image_name'], $q['bg_image_path'], $q['bg_image_type']
            );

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
                 (project_id, title, question_type, category, points, time_limit_sec, sort_order, bg_color, bg_image_id, card_color,
                  show_audio_titles, answer_type, answer_text, answer_media_id, answer_start_sec, answer_end_sec,
                  answer_audio_id, answer_audio_start_sec, answer_audio_end_sec)
                 VALUES
                 (:project_id, :title, :question_type, :category, :points, :time_limit_sec, :sort_order, :bg_color, :bg_image_id, :card_color,
                  :show_audio_titles, :answer_type, :answer_text, :answer_media_id, :answer_start_sec, :answer_end_sec,
                  :answer_audio_id, :answer_audio_start_sec, :answer_audio_end_sec)'
            );
            $stmt->execute([
                'project_id'             => (int) $projectId,
                'title'                  => $data['title'],
                'question_type'          => $data['question_type'],
                'category'               => $data['category'],
                'points'                 => $data['points'],
                'time_limit_sec'         => $data['time_limit_sec'],
                'sort_order'             => $data['sort_order'],
                'bg_color'               => $data['bg_color'],
                'bg_image_id'            => $data['bg_image_id'],
                'card_color'             => $data['card_color'],
                'show_audio_titles'      => $data['show_audio_titles'],
                'answer_type'            => $data['answer_type'],
                'answer_text'            => $data['answer_text'],
                'answer_media_id'        => $data['answer_media_id'],
                'answer_start_sec'       => $data['answer_start_sec'],
                'answer_end_sec'         => $data['answer_end_sec'],
                'answer_audio_id'        => $data['answer_audio_id'],
                'answer_audio_start_sec' => $data['answer_audio_start_sec'],
                'answer_audio_end_sec'   => $data['answer_audio_end_sec'],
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
                     question_type = :question_type,
                     category = :category,
                     points = :points,
                     time_limit_sec = :time_limit_sec,
                     sort_order = :sort_order,
                     bg_color = :bg_color,
                     bg_image_id = :bg_image_id,
                     card_color = :card_color,
                     show_audio_titles = :show_audio_titles,
                     answer_type = :answer_type,
                     answer_text = :answer_text,
                     answer_media_id = :answer_media_id,
                     answer_start_sec = :answer_start_sec,
                     answer_end_sec = :answer_end_sec,
                     answer_audio_id = :answer_audio_id,
                     answer_audio_start_sec = :answer_audio_start_sec,
                     answer_audio_end_sec = :answer_audio_end_sec
                 WHERE id = :id'
            );
            $upd->execute([
                'title'                  => $data['title'],
                'question_type'          => $data['question_type'],
                'category'               => $data['category'],
                'points'                 => $data['points'],
                'time_limit_sec'         => $data['time_limit_sec'],
                'sort_order'             => $data['sort_order'],
                'bg_color'               => $data['bg_color'],
                'bg_image_id'            => $data['bg_image_id'],
                'card_color'             => $data['card_color'],
                'show_audio_titles'      => $data['show_audio_titles'],
                'answer_type'            => $data['answer_type'],
                'answer_text'            => $data['answer_text'],
                'answer_media_id'        => $data['answer_media_id'],
                'answer_start_sec'       => $data['answer_start_sec'],
                'answer_end_sec'         => $data['answer_end_sec'],
                'answer_audio_id'        => $data['answer_audio_id'],
                'answer_audio_start_sec' => $data['answer_audio_start_sec'],
                'answer_audio_end_sec'   => $data['answer_audio_end_sec'],
                'id'                     => (int) $id,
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

    private function sanitizeHexColor(?string $value): ?string
    {
        $v = trim((string) $value);
        if ($v === '') {
            return null;
        }
        return preg_match('/^#[0-9a-fA-F]{3,8}$/', $v) ? $v : null;
    }

    private function validateQuestionPayload(Request $request): array
    {
        $title = trim((string) $request->input('title', ''));
        if ($title === '') {
            Response::error('Введите текст или заголовок вопроса', 422);
        }

        $questionType = (string) $request->input('question_type', 'choice');
        if (!in_array($questionType, ['choice', 'free_text'], true)) {
            $questionType = 'choice';
        }

        $category = trim((string) $request->input('category', ''));
        if ($category === '') {
            $category = 'Общая тема';
        }

        $points = max(10, (int) $request->input('points', 100));
        $timeLimit = min(600, max(5, (int) $request->input('time_limit_sec', 30)));
        $sortOrder = (int) $request->input('sort_order', 0);

        $bgColor = $this->sanitizeHexColor($request->input('bg_color'));
        $cardColor = $this->sanitizeHexColor($request->input('card_color'));
        $bgImageId = $request->input('bg_image_id') ? (int) $request->input('bg_image_id') : null;
        $showAudioTitles = !empty($request->input('show_audio_titles')) ? 1 : 0;

        $answerType = (string) $request->input('answer_type', 'text');
        if (!in_array($answerType, ['text', 'audio', 'video', 'image'], true)) {
            $answerType = 'text';
        }

        $answerText = trim((string) $request->input('answer_text', ''));
        $answerMediaId = $request->input('answer_media_id') ? (int) $request->input('answer_media_id') : null;
        $answerStart = ($request->input('answer_start_sec') !== null && $request->input('answer_start_sec') !== '')
            ? max(0, (float) $request->input('answer_start_sec'))
            : 0.0;
        $answerEnd = ($request->input('answer_end_sec') !== null && $request->input('answer_end_sec') !== '')
            ? max(0, (float) $request->input('answer_end_sec'))
            : null;

        $answerAudioId = $request->input('answer_audio_id') ? (int) $request->input('answer_audio_id') : null;
        $answerAudioStart = ($request->input('answer_audio_start_sec') !== null && $request->input('answer_audio_start_sec') !== '')
            ? max(0, (float) $request->input('answer_audio_start_sec'))
            : 0.0;
        $answerAudioEnd = ($request->input('answer_audio_end_sec') !== null && $request->input('answer_audio_end_sec') !== '')
            ? max(0, (float) $request->input('answer_audio_end_sec'))
            : null;

        $rawCards = $request->input('cards', []);
        if (!is_array($rawCards)) {
            $rawCards = [];
        }

        if ($questionType === 'choice' && count($rawCards) < 1) {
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
                'is_correct'   => $questionType === 'choice' && !empty($c['is_correct']) ? 1 : 0,
                'sort_order'   => $idx,
            ];
        }

        return [
            'title'                  => mb_substr($title, 0, 255),
            'question_type'          => $questionType,
            'category'               => mb_substr($category, 0, 120),
            'points'                 => $points,
            'time_limit_sec'         => $timeLimit,
            'sort_order'             => $sortOrder,
            'bg_color'               => $bgColor,
            'bg_image_id'            => $bgImageId,
            'card_color'             => $cardColor,
            'show_audio_titles'      => $showAudioTitles,
            'answer_type'            => $answerType,
            'answer_text'            => $answerText !== '' ? $answerText : null,
            'answer_media_id'        => $answerMediaId,
            'answer_start_sec'       => $answerStart,
            'answer_end_sec'         => $answerEnd,
            'answer_audio_id'        => $answerAudioId,
            'answer_audio_start_sec' => $answerAudioStart,
            'answer_audio_end_sec'   => $answerAudioEnd,
            'cards'                  => $cards,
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