SET NAMES utf8mb4;

-- Суперадмин по умолчанию: admin@melquiz.local / admin123
INSERT INTO `users` (`id`, `email`, `password_hash`, `name`, `role`) VALUES
(1, 'admin@melquiz.local', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Суперадмин', 'superadmin')
ON DUPLICATE KEY UPDATE `email` = `email`;

-- Начальные глобальные настройки
INSERT INTO `settings` (`setting_key`, `setting_value`, `description`) VALUES
('platform_name', 'Mel Quiz', 'Название платформы'),
('default_time_limit', '30', 'Таймер вопроса по умолчанию (сек)')
ON DUPLICATE KEY UPDATE `setting_key` = `setting_key`;