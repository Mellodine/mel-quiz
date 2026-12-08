<?php

declare(strict_types=1);

use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Controllers\Admin\AuthController;
use App\Controllers\Admin\AvatarController;
use App\Controllers\Admin\MediaController;
use App\Controllers\Admin\ProjectController;
use App\Controllers\Admin\QuestionController;
use App\Controllers\Game\RoomController;
use App\Controllers\Game\HostController;
use App\Controllers\Game\PlayerController;

// 1. Простой PSR-4 автозагрузчик для пространства имён App\ -> src/
spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    $baseDir = dirname(__DIR__) . '/src/';

    if (strncmp($prefix, $class, strlen($prefix)) !== 0) {
        return;
    }

    $relativeClass = substr($class, strlen($prefix));
    $file = $baseDir . str_replace('\\', '/', $relativeClass) . '.php';

    if (file_exists($file)) {
        require $file;
    }
});

// 2. CORS для локальной разработки React (Vite dev server)
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Host-Token, X-Player-Token');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// 3. Глобальный перехватчик ошибок для API
$request = new Request();
$path = $request->path();

if (str_starts_with($path, '/api')) {
    try {
        $router = new Router();

        // Тестовый эндпоинт проверки здоровья API и БД
        $router->get('/api/health', function () {
            $pdo = Database::getConnection();
            $version = $pdo->query('SELECT VERSION()')->fetchColumn();
            Response::json([
                'success'       => true,
                'app'           => 'Mel Quiz API',
                'mysql_version' => $version,
                'server_time'   => date('c'),
            ]);
        });

        // $router->get('/api/reset-admin', function () {
        //     $pdo = Database::getConnection();
        //     $hash = password_hash('rafter123', PASSWORD_DEFAULT);
        //     $stmt = $pdo->prepare("UPDATE users SET password_hash = :hash WHERE email = 'admin@melquiz.local'");
        //     $stmt->execute(['hash' => $hash]);
        //     Response::json(['success' => true, 'message' => 'Пароль обновлен на rafter123']);
        // });

        $router->post('/api/admin/login', [AuthController::class, 'login']);
        $router->get('/api/admin/me', [AuthController::class, 'me']);
        $router->get('/api/admin/avatars', [AvatarController::class, 'index']);
        $router->post('/api/admin/avatars', [AvatarController::class, 'upload']);
        $router->put('/api/admin/avatars/{id}/toggle', [AvatarController::class, 'toggle']);
        $router->delete('/api/admin/avatars/{id}', [AvatarController::class, 'delete']);
        $router->get('/api/admin/media', [MediaController::class, 'index']);
        $router->post('/api/admin/media', [MediaController::class, 'upload']);
        $router->put('/api/admin/media/{id}', [MediaController::class, 'update']);
        $router->delete('/api/admin/media/{id}', [MediaController::class, 'delete']);
        $router->get('/api/admin/projects', [ProjectController::class, 'index']);
        $router->post('/api/admin/projects', [ProjectController::class, 'store']);
        $router->get('/api/admin/projects/{id}', [ProjectController::class, 'show']);
        $router->put('/api/admin/projects/{id}', [ProjectController::class, 'update']);
        $router->delete('/api/admin/projects/{id}', [ProjectController::class, 'delete']);
        $router->post('/api/admin/projects/{id}/launch', [ProjectController::class, 'launch']);
        
        // Вопросы проекта
        $router->get('/api/admin/projects/{projectId}/questions', [QuestionController::class, 'index']);
        $router->post('/api/admin/projects/{projectId}/questions', [QuestionController::class, 'store']);
        $router->put('/api/admin/questions/{id}', [QuestionController::class, 'update']);
        $router->delete('/api/admin/questions/{id}', [QuestionController::class, 'delete']);

        // Игровая комната (Short Polling и аватары)
        $router->get('/api/rooms/{code}/state', [RoomController::class, 'state']);
        $router->get('/api/avatars', [RoomController::class, 'avatars']);

        // Пульт ведущего
        $router->post('/api/rooms/{code}/teams', [HostController::class, 'createTeam']);
        $router->delete('/api/rooms/{code}/teams/{teamId}', [HostController::class, 'deleteTeam']);
        $router->put('/api/rooms/{code}/teams/{teamId}/captain', [HostController::class, 'setCaptain']);
        $router->post('/api/rooms/{code}/start', [HostController::class, 'startGame']);
        $router->post('/api/rooms/{code}/select-question', [HostController::class, 'selectQuestion']);
        $router->post('/api/rooms/{code}/play-card', [HostController::class, 'playCard']);
        $router->post('/api/rooms/{code}/start-voting', [HostController::class, 'startVoting']);
        $router->post('/api/rooms/{code}/reveal-answer', [HostController::class, 'revealAnswer']);
        $router->post('/api/rooms/{code}/grade-answer', [HostController::class, 'gradeTeamAnswer']); // <-- ДОБАВИТЬ ЭТУ СТРОКУ
        $router->post('/api/rooms/{code}/back-to-board', [HostController::class, 'backToBoard']);
        $router->post('/api/rooms/{code}/finish', [HostController::class, 'finishGame']);

        // Игроки и капитаны
        $router->post('/api/rooms/{code}/join', [PlayerController::class, 'join']);
        $router->get('/api/rooms/{code}/me', [PlayerController::class, 'me']);
        $router->post('/api/rooms/{code}/vote', [PlayerController::class, 'vote']);
        $router->post('/api/rooms/{code}/submit-answer', [PlayerController::class, 'submitTeamAnswer']);

        $router->post('/api/admin/projects/{id}/reset-room', [ProjectController::class, 'resetRoom']);

        // TODO: Подключение роутов Admin и Game на следующих этапах

        $router->dispatch($request);
    } catch (Throwable $e) {
        Response::error('Internal Server Error: ' . $e->getMessage(), 500);
    }
}

// 4. Если запрос не к /api — отдаём собранный SPA-файл React (в продакшене)
$spaIndex = __DIR__ . '/index.html';
if (file_exists($spaIndex)) {
    header('Content-Type: text/html; charset=utf-8');
    readfile($spaIndex);
    exit;
}

// Заглушка до первой сборки frontend (npm run build)
echo 'Mel Quiz Backend is running. Test API at <a href="/api/health">/api/health</a>';