<?php

declare(strict_types=1);

namespace App\Controllers\Game;

use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Services\GameStateService;

final class RoomController
{
    /**
     * Short Polling эндпоинт для ТВ, пульта и игроков.
     * Если передан ?v=12 и state_version в БД == 12 (и не идёт таймер голосования), отдаёт лёгкий ответ.
     */
    public function state(Request $request, string $code): void
    {
        $pdo = Database::getConnection();
        $room = GameStateService::getRoomByCode($pdo, $code);

        if (!$room) {
            Response::error('Комната не найдена', 404);
        }

        $hostToken = $request->header('X-Host-Token') ?? (string) $request->input('token', '');
        $role = 'player';
        if ($hostToken !== '' && hash_equals($room['host_token'], $hostToken)) {
            $role = 'host';
        } elseif ($request->input('role') === 'tv') {
            $role = 'tv';
        }

        $clientVersion = (int) $request->input('v', 0);
        if ($clientVersion > 0 && $clientVersion === (int) $room['state_version'] && $room['status'] !== 'voting') {
            Response::json([
                'success'     => true,
                'not_changed' => true,
                'version'     => $clientVersion,
            ]);
        }

        $state = GameStateService::buildState($pdo, $room, $role);
        $state['success'] = true;
        $state['not_changed'] = false;

        Response::json($state);
    }

    /**
     * Список активных аватаров для экрана регистрации игрока по QR
     */
    public function avatars(Request $request): void
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query('SELECT id, title, file_path FROM avatars WHERE is_active = 1 ORDER BY sort_order ASC, id DESC');
        $items = $stmt->fetchAll();

        foreach ($items as &$item) {
            $item['id'] = (int) $item['id'];
            $item['url'] = '/' . ltrim($item['file_path'], '/');
        }

        Response::json([
            'success' => true,
            'items'   => $items,
        ]);
    }
}