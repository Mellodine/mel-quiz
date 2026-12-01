import { useEffect, useRef, useState } from 'react';
import {
  Upload, Search, LayoutGrid, List, Music, Video, Image as ImageIcon,
  Trash2, Play, Pause, Check, Loader2, ChevronLeft, ChevronRight, Pencil, X
} from 'lucide-react';
import { apiRequest } from '../api/client';

// Утилита определения длительности аудио/видео прямо в браузере перед загрузкой
function getMediaDuration(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const el = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : null;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    el.src = url;
  });
}

function formatDuration(sec) {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (!bytes) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function MediaBrowser({ onSelect = null, allowedType = 'all' }) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, total_pages: 1 });
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(allowedType);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  // Для предпросмотра аудио/видео
  const [playingId, setPlayingId] = useState(null);
  const [previewVideo, setPreviewVideo] = useState(null);
  const audioRef = useRef(new Audio());

  // Для переименования
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  const fileInputRef = useRef(null);

  const fetchMedia = async (targetPage = page, targetSearch = search, targetType = typeFilter) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '18',
        type: targetType,
        search: targetSearch,
      });
      const res = await apiRequest(`/api/admin/media?${params.toString()}`);
      setItems(res.items || []);
      setMeta(res.meta || { total: 0, page: 1, total_pages: 1 });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchMedia(1, search, typeFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [search, typeFilter]);

  useEffect(() => {
    fetchMedia(page, search, typeFilter);
  }, [page]);

  // Останавливаем аудио при уходе со страницы
  useEffect(() => {
    const audio = audioRef.current;
    const onEnded = () => setPlayingId(null);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  const togglePlayAudio = (item) => {
    const audio = audioRef.current;
    if (playingId === item.id) {
      audio.pause();
      setPlayingId(null);
    } else {
      audio.src = item.url;
      audio.play().catch(() => {});
      setPlayingId(item.id);
    }
  };

  const handleUpload = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError('');

    try {
      const filesArray = Array.from(fileList);
      const durations = await Promise.all(filesArray.map(getMediaDuration));

      const formData = new FormData();
      filesArray.forEach((file, idx) => {
        formData.append('files[]', file);
        if (durations[idx] !== null) {
          formData.append(`durations[${idx}]`, String(durations[idx]));
        }
      });

      const res = await apiRequest('/api/admin/media', {
        method: 'POST',
        body: formData,
      });

      if (res.errors?.length) {
        setError(res.errors.join('; '));
      }

      // Если открыто окно выбора и загружен 1 файл — можно сразу обновить список
      setPage(1);
      await fetchMedia(1, search, typeFilter);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRename = async (id) => {
    if (!editingName.trim()) return;
    try {
      await apiRequest(`/api/admin/media/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ original_name: editingName.trim() }),
      });
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, original_name: editingName.trim() } : it))
      );
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить этот медиафайл? Он также пропадёт из вопросов, где использовался.')) return;
    try {
      if (playingId === id) {
        audioRef.current.pause();
        setPlayingId(null);
      }
      await apiRequest(`/api/admin/media/${id}`, { method: 'DELETE' });
      fetchMedia(page, search, typeFilter);
    } catch (err) {
      setError(err.message);
    }
  };

  const filterTabs = [
    { key: 'all', label: 'Все файлы' },
    { key: 'audio', label: 'Аудио', icon: Music },
    { key: 'video', label: 'Видео', icon: Video },
    { key: 'image', label: 'Картинки', icon: ImageIcon },
  ];

  return (
    <div>
      {/* Панель управления: Поиск, Фильтры, Вид, Загрузка */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Вкладки фильтра по типу */}
          <div className="bg-slate-900 border border-slate-800 p-1 rounded-xl flex items-center gap-1">
            {filterTabs.map((tab) => {
              const Icon = tab.icon;
              const disabled = allowedType !== 'all' && tab.key !== allowedType;
              if (disabled) return null;
              return (
                <button
                  key={tab.key}
                  onClick={() => setTypeFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                    typeFilter === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Поиск */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию..."
              className="bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white w-56 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Переключатель Плитка / Список */}
          <div className="bg-slate-900 border border-slate-800 p-1 rounded-xl flex items-center">
            <button
              onClick={() => setViewMode('grid')}
              title="Плитка"
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="Список"
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                viewMode === 'list' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {/* Кнопка загрузки */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? 'Загрузка...' : 'Загрузить с ПК'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="audio/*,video/*,image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => handleUpload(e.target.files)}
            className="hidden"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {error}
        </div>
      )}

      {/* Контент */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">Загрузка медиатеки...</div>
      ) : items.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-sm">
          Файлы не найдены. Загрузите аудио, видео или изображения с компьютера.
        </div>
      ) : viewMode === 'grid' ? (
        /* ВИД: ПЛИТКА */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden flex flex-col transition"
            >
              {/* Превью */}
              <div className="h-28 bg-slate-950 relative flex items-center justify-center overflow-hidden">
                {item.media_type === 'image' && (
                  <img src={item.url} alt={item.original_name} className="w-full h-full object-cover" />
                )}

                {item.media_type === 'audio' && (
                  <button
                    onClick={() => togglePlayAudio(item)}
                    className="w-12 h-12 rounded-full bg-indigo-600/20 hover:bg-indigo-600 text-indigo-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                  >
                    {playingId === item.id ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                  </button>
                )}

                {item.media_type === 'video' && (
                  <button
                    onClick={() => setPreviewVideo(item)}
                    className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-white hover:bg-slate-900/60 transition cursor-pointer"
                  >
                    <Video className="w-7 h-7 text-purple-400" />
                    <span className="text-[11px]">Смотреть</span>
                  </button>
                )}

                {/* Бейдж длительности */}
                {item.duration_sec !== null && (
                  <span className="absolute bottom-2 right-2 bg-black/75 text-white text-[10px] px-1.5 py-0.5 rounded">
                    {formatDuration(item.duration_sec)}
                  </span>
                )}
              </div>

              {/* Инфо и кнопки */}
              <div className="p-3 flex-1 flex flex-col justify-between">
                {editingId === item.id ? (
                  <div className="flex items-center gap-1 mb-2">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRename(item.id)}
                      className="w-full bg-slate-950 border border-indigo-500 rounded px-1.5 py-0.5 text-xs text-white"
                      autoFocus
                    />
                    <button onClick={() => handleRename(item.id)} className="text-emerald-400 cursor-pointer">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    title={item.original_name}
                    className="text-xs font-medium text-slate-200 truncate mb-1"
                  >
                    {item.original_name}
                  </div>
                )}

                <div className="text-[11px] text-slate-500 mb-2.5">{formatBytes(item.file_size)}</div>

                {onSelect ? (
                  <button
                    onClick={() => onSelect(item)}
                    className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition cursor-pointer"
                  >
                    Выбрать
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingName(item.original_name);
                      }}
                      title="Переименовать"
                      className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      title="Удалить"
                      className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-400 flex items-center justify-center transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ВИД: СПИСОК */
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Файл</th>
                <th className="py-3 px-4">Тип</th>
                <th className="py-3 px-4">Длительность</th>
                <th className="py-3 px-4">Размер</th>
                <th className="py-3 px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-4 font-medium text-slate-200 flex items-center gap-2.5">
                    {item.media_type === 'audio' && (
                      <button
                        onClick={() => togglePlayAudio(item)}
                        className="w-7 h-7 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center cursor-pointer"
                      >
                        {playingId === item.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    {item.media_type === 'video' && (
                      <button
                        onClick={() => setPreviewVideo(item)}
                        className="w-7 h-7 rounded-lg bg-purple-600/20 text-purple-400 flex items-center justify-center cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {item.media_type === 'image' && (
                      <img src={item.url} alt="" className="w-7 h-7 rounded-lg object-cover" />
                    )}
                    <span className="truncate max-w-xs">{item.original_name}</span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-400 uppercase">{item.media_type}</td>
                  <td className="py-2.5 px-4 text-slate-400">{formatDuration(item.duration_sec)}</td>
                  <td className="py-2.5 px-4 text-slate-400">{formatBytes(item.file_size)}</td>
                  <td className="py-2.5 px-4 text-right">
                    {onSelect ? (
                      <button
                        onClick={() => onSelect(item)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium cursor-pointer"
                      >
                        Выбрать
                      </button>
                    ) : (
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Пагинация */}
      {meta.total_pages > 1 && (
        <div className="flex items-center justify-between mt-5 text-xs text-slate-400">
          <div>Всего файлов: {meta.total}</div>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40 hover:border-slate-700 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Страница {meta.page} из {meta.total_pages}
            </span>
            <button
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40 hover:border-slate-700 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Модалка предпросмотра видео */}
      {previewVideo && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="text-sm font-medium text-white truncate">{previewVideo.original_name}</div>
              <button
                onClick={() => setPreviewVideo(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <video src={previewVideo.url} controls autoPlay className="w-full max-h-[70vh] bg-black" />
          </div>
        </div>
      )}
    </div>
  );
}