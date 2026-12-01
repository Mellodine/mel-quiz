-- База данных: mel_quiz
-- Кодировка: utf8mb4_unicode_ci

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- 1. ПОЛЬЗОВАТЕЛИ И НАСТРОЙКИ (Задел под масштабирование CMS)
-- ============================================================================

CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL COMMENT 'Логин / Email администратора',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'Хэш пароля (password_hash)',
  `name` VARCHAR(100) NOT NULL COMMENT 'Отображаемое имя',
  `role` ENUM('superadmin', 'editor') NOT NULL DEFAULT 'superadmin',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Администраторы CMS';

CREATE TABLE `settings` (
  `setting_key` VARCHAR(100) NOT NULL COMMENT 'Уникальный ключ настройки',
  `setting_value` TEXT NULL COMMENT 'Значение (строка или JSON)',
  `description` VARCHAR(255) NULL COMMENT 'Описание для админки',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Глобальные настройки платформы';

-- ============================================================================
-- 2. МЕДИАТЕКА И АВАТАРЫ
-- ============================================================================

CREATE TABLE `media_files` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL COMMENT 'Кто загрузил',
  `original_name` VARCHAR(255) NOT NULL COMMENT 'Исходное имя файла (для поиска)',
  `file_path` VARCHAR(255) NOT NULL COMMENT 'Относительный путь от public/ (напр. uploads/media/2026/11/file.mp3)',
  `media_type` ENUM('audio', 'video', 'image') NOT NULL COMMENT 'Тип медиа для фильтрации',
  `mime_type` VARCHAR(100) NOT NULL,
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Размер в байтах',
  `duration_sec` DECIMAL(8,2) NULL COMMENT 'Длительность (для audio/video)',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_media_type` (`media_type`),
  KEY `idx_media_name` (`original_name`),
  CONSTRAINT `fk_media_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Общая медиатека аудио, видео и изображений';

CREATE TABLE `avatars` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(100) NULL COMMENT 'Название аватара',
  `file_path` VARCHAR(255) NOT NULL COMMENT 'Путь от public/ (напр. uploads/avatars/cat.webp)',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Доступен ли для выбора игрокам',
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_avatars_active_sort` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Галерея аватаров для игроков';

-- ============================================================================
-- 3. КОНТЕНТ КВИЗОВ (Проекты, Вопросы, Карточки)
-- ============================================================================

CREATE TABLE `projects` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL COMMENT 'Владелец проекта',
  `title` VARCHAR(255) NOT NULL COMMENT 'Название игры / квиза',
  `description` TEXT NULL,
  `status` ENUM('draft', 'published') NOT NULL DEFAULT 'draft' COMMENT 'Статус публикации',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_projects_user` (`user_id`),
  CONSTRAINT `fk_projects_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Проекты квизов';

CREATE TABLE `questions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(255) NOT NULL COMMENT 'Заголовок / текст вопроса',
  `points` INT NOT NULL DEFAULT 100 COMMENT 'Номинал вопроса (100, 200, 300...)',
  `time_limit_sec` SMALLINT UNSIGNED NOT NULL DEFAULT 30 COMMENT 'Таймер на обсуждение и ответ (сек)',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Порядок внутри одного номинала на табло',
  
  -- Мультимедийный блок правильного ответа (Фаза 3)
  `answer_type` ENUM('text', 'audio', 'video', 'image') NOT NULL DEFAULT 'text',
  `answer_text` TEXT NULL COMMENT 'Текстовое пояснение правильного ответа',
  `answer_media_id` INT UNSIGNED NULL COMMENT 'Медиафайл правильного ответа',
  `answer_start_sec` DECIMAL(8,2) NULL DEFAULT 0.00 COMMENT 'Таймкод старта медиа ответа',
  `answer_end_sec` DECIMAL(8,2) NULL COMMENT 'Таймкод конца медиа ответа',
  
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_questions_project_points` (`project_id`, `points`, `sort_order`),
  CONSTRAINT `fk_questions_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_questions_answer_media` FOREIGN KEY (`answer_media_id`) REFERENCES `media_files` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Вопросы проекта';

CREATE TABLE `question_cards` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `question_id` INT UNSIGNED NOT NULL,
  `card_type` ENUM('text', 'audio', 'video', 'image') NOT NULL DEFAULT 'text',
  `text_content` TEXT NULL COMMENT 'Текст карточки / вариант ответа',
  `media_id` INT UNSIGNED NULL COMMENT 'Ссылка на медиафайл из медиатеки',
  `start_sec` DECIMAL(8,2) NULL DEFAULT 0.00 COMMENT 'Начало воспроизведения (обрезка)',
  `end_sec` DECIMAL(8,2) NULL COMMENT 'Конец воспроизведения (обрезка)',
  `is_correct` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = правильный вариант ответа',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Порядок показа карточек ведущим',
  PRIMARY KEY (`id`),
  KEY `idx_cards_question_sort` (`question_id`, `sort_order`),
  CONSTRAINT `fk_cards_question` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cards_media` FOREIGN KEY (`media_id`) REFERENCES `media_files` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Карточки / варианты внутри вопроса';

-- ============================================================================
-- 4. ИГРОВЫЕ СЕССИИ (Комнаты, Команды, Игроки, Голоса)
-- ============================================================================

CREATE TABLE `rooms` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `project_id` INT UNSIGNED NOT NULL,
  `room_code` VARCHAR(12) NOT NULL COMMENT 'Публичный код комнаты для ТВ и QR (напр. ABCD)',
  `host_token` VARCHAR(64) NOT NULL COMMENT 'Секретный токен для пульта ведущего (/host/:roomCode?token=...)',
  
  -- Текущее состояние игры (Машина состояний для Short Polling)
  `status` ENUM('lobby', 'board', 'presentation', 'voting', 'answer_reveal', 'finished') NOT NULL DEFAULT 'lobby' COMMENT 'Текущая фаза игры',
  `current_question_id` INT UNSIGNED NULL COMMENT 'Активный вопрос (если статус presentation/voting/answer_reveal)',
  `active_card_id` INT UNSIGNED NULL COMMENT 'Карточка, запущенная ведущим в Фазе 1',
  `media_command` ENUM('none', 'play', 'pause', 'stop') NOT NULL DEFAULT 'none' COMMENT 'Команда управления плеером на ТВ',
  `media_command_ts` BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Метка времени команды (мс) для синхронизации повтора',
  `timer_ends_at` DATETIME(3) NULL COMMENT 'Точное время окончания таймера в Фазе 2',
  `state_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Инкрементируется при любом изменении комнаты',
  
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `finished_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_rooms_code` (`room_code`),
  KEY `idx_rooms_project` (`project_id`),
  CONSTRAINT `fk_rooms_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rooms_curr_question` FOREIGN KEY (`current_question_id`) REFERENCES `questions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_rooms_active_card` FOREIGN KEY (`active_card_id`) REFERENCES `question_cards` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Активные и завершенные игровые сессии';

CREATE TABLE `room_questions` (
  `room_id` INT UNSIGNED NOT NULL,
  `question_id` INT UNSIGNED NOT NULL,
  `is_played` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = вопрос уже сыгран на табло',
  `played_at` TIMESTAMP NULL,
  PRIMARY KEY (`room_id`, `question_id`),
  CONSTRAINT `fk_rq_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rq_question` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Статус вопросов на табло конкретной комнаты';

CREATE TABLE `room_teams` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(100) NOT NULL COMMENT 'Название команды (создает ведущий)',
  `color` VARCHAR(20) NULL DEFAULT '#3B82F6' COMMENT 'Цвет бейджа команды (HEX)',
  `score` INT NOT NULL DEFAULT 0 COMMENT 'Общий котёл баллов команды',
  `captain_player_id` INT UNSIGNED NULL COMMENT 'ID игрока-капитана',
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_teams_room` (`room_id`),
  CONSTRAINT `fk_teams_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Команды в игровой комнате';

CREATE TABLE `room_players` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NOT NULL,
  `team_id` INT UNSIGNED NOT NULL,
  `avatar_id` INT UNSIGNED NULL,
  `name` VARCHAR(60) NOT NULL COMMENT 'Имя игрока',
  `session_token` VARCHAR(64) NOT NULL COMMENT 'Токен браузера игрока (в localStorage)',
  `last_seen_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_player_token` (`room_id`, `session_token`),
  KEY `idx_players_team` (`team_id`),
  CONSTRAINT `fk_players_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_players_team` FOREIGN KEY (`team_id`) REFERENCES `room_teams` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_players_avatar` FOREIGN KEY (`avatar_id`) REFERENCES `avatars` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Подключенные по QR игроки';

-- Добавляем внешний ключ на капитана после создания room_players
ALTER TABLE `room_teams`
  ADD CONSTRAINT `fk_teams_captain` FOREIGN KEY (`captain_player_id`) REFERENCES `room_players` (`id`) ON DELETE SET NULL;

CREATE TABLE `player_votes` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NOT NULL,
  `question_id` INT UNSIGNED NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `card_id` INT UNSIGNED NOT NULL COMMENT 'Выбранная игроком карточка-подсказка',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_vote_player_question` (`room_id`, `question_id`, `player_id`),
  KEY `idx_votes_question` (`room_id`, `question_id`),
  CONSTRAINT `fk_votes_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_votes_question` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_votes_player` FOREIGN KEY (`player_id`) REFERENCES `room_players` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_votes_card` FOREIGN KEY (`card_id`) REFERENCES `question_cards` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Голоса-подсказки игроков внутри команды (и база для личной статистики)';

CREATE TABLE `team_answers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `room_id` INT UNSIGNED NOT NULL,
  `question_id` INT UNSIGNED NOT NULL,
  `team_id` INT UNSIGNED NOT NULL,
  `card_id` INT UNSIGNED NOT NULL COMMENT 'Карточка, зафиксированная капитаном',
  `is_correct` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Верный ли ответ (фиксируется при отправке)',
  `points_awarded` INT NOT NULL DEFAULT 0 COMMENT 'Сколько баллов начислено за этот вопрос',
  `answered_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_team_answer_question` (`room_id`, `question_id`, `team_id`),
  CONSTRAINT `fk_ta_room` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_question` FOREIGN KEY (`question_id`) REFERENCES `questions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_team` FOREIGN KEY (`team_id`) REFERENCES `room_teams` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_card` FOREIGN KEY (`card_id`) REFERENCES `question_cards` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Итоговые ответы команд, зафиксированные капитанами';

SET FOREIGN_KEY_CHECKS = 1;