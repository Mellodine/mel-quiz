<?php

declare(strict_types=1);

namespace App\Services;

use RuntimeException;

final class UploadService
{
    private const AVATAR_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
        'image/gif'  => 'gif',
    ];

    private const MEDIA_MIMES = [
        // Изображения
        'image/jpeg'      => ['type' => 'image', 'ext' => 'jpg'],
        'image/png'       => ['type' => 'image', 'ext' => 'png'],
        'image/webp'      => ['type' => 'image', 'ext' => 'webp'],
        'image/gif'       => ['type' => 'image', 'ext' => 'gif'],
        // Аудио
        'audio/mpeg'      => ['type' => 'audio', 'ext' => 'mp3'],
        'audio/mp3'       => ['type' => 'audio', 'ext' => 'mp3'],
        'audio/ogg'       => ['type' => 'audio', 'ext' => 'ogg'],
        'audio/wav'       => ['type' => 'audio', 'ext' => 'wav'],
        'audio/x-wav'     => ['type' => 'audio', 'ext' => 'wav'],
        'audio/mp4'       => ['type' => 'audio', 'ext' => 'm4a'],
        'audio/x-m4a'     => ['type' => 'audio', 'ext' => 'm4a'],
        'audio/aac'       => ['type' => 'audio', 'ext' => 'aac'],
        // Видео
        'video/mp4'       => ['type' => 'video', 'ext' => 'mp4'],
        'video/webm'      => ['type' => 'video', 'ext' => 'webm'],
        'video/quicktime' => ['type' => 'video', 'ext' => 'mov'],
    ];

    public static function uploadAvatar(array $file): array
    {
        self::validateUploadError($file);

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']) ?: '';
        finfo_close($finfo);

        if (!isset(self::AVATAR_MIMES[$mime])) {
            throw new RuntimeException('Допустимы только изображения JPEG, PNG, WebP или GIF');
        }

        $ext = self::AVATAR_MIMES[$mime];
        $publicDir = dirname(__DIR__, 2) . '/public';
        $relativeDir = 'uploads/avatars';
        $targetDir = $publicDir . '/' . $relativeDir;

        if (!is_dir($targetDir) && !mkdir($targetDir, 0775, true) && !is_dir($targetDir)) {
            throw new RuntimeException('Не удалось создать директорию для аватаров');
        }

        $filename = bin2hex(random_bytes(12)) . '.' . $ext;
        $targetPath = $targetDir . '/' . $filename;

        if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
            throw new RuntimeException('Ошибка сохранения файла на сервере');
        }

        return [
            'file_path'     => $relativeDir . '/' . $filename,
            'original_name' => pathinfo($file['name'], PATHINFO_FILENAME),
        ];
    }

    public static function uploadMedia(array $file): array
    {
        self::validateUploadError($file);

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']) ?: '';
        finfo_close($finfo);

        if (!isset(self::MEDIA_MIMES[$mime])) {
            throw new RuntimeException('Неподдерживаемый формат файла (' . $mime . ')');
        }

        $info = self::MEDIA_MIMES[$mime];
        $publicDir = dirname(__DIR__, 2) . '/public';
        $subFolder = date('Y/m');
        $relativeDir = 'uploads/media/' . $subFolder;
        $targetDir = $publicDir . '/' . $relativeDir;

        if (!is_dir($targetDir) && !mkdir($targetDir, 0775, true) && !is_dir($targetDir)) {
            throw new RuntimeException('Не удалось создать директорию для медиафайлов');
        }

        $filename = bin2hex(random_bytes(12)) . '.' . $info['ext'];
        $targetPath = $targetDir . '/' . $filename;

        if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
            throw new RuntimeException('Ошибка сохранения медиафайла');
        }

        return [
            'file_path'     => $relativeDir . '/' . $filename,
            'original_name' => $file['name'],
            'media_type'    => $info['type'],
            'mime_type'     => $mime,
            'file_size'     => (int) $file['size'],
        ];
    }

    public static function deletePublicFile(string $relativePath): void
    {
        $cleanPath = ltrim(str_replace('..', '', $relativePath), '/');
        $fullPath = dirname(__DIR__, 2) . '/public/' . $cleanPath;
        if (is_file($fullPath)) {
            @unlink($fullPath);
        }
    }

    private static function validateUploadError(array $file): void
    {
        if (!isset($file['error']) || is_array($file['error'])) {
            throw new RuntimeException('Некорректные параметры загрузки');
        }

        match ($file['error']) {
            UPLOAD_ERR_OK => null,
            UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => throw new RuntimeException('Файл превышает допустимый размер на сервере (upload_max_filesize)'),
            UPLOAD_ERR_NO_FILE => throw new RuntimeException('Файл не был выбран'),
            default => throw new RuntimeException('Ошибка загрузки файла (код ' . $file['error'] . ')'),
        };
    }
}