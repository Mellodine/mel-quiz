import { useEffect, useRef, useState } from 'react';
import {
  Palette, Save, FolderOpen, X, Volume2, Play, Square,
  Image as ImageIcon, Type, LayoutGrid, Sparkles, RotateCcw, Check
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import MediaBrowser from '../../components/MediaBrowser';

const FONT_OPTIONS = [
  { value: "'Inter', sans-serif", label: 'Inter (Стандартный)' },
  { value: "'Montserrat', sans-serif", label: 'Montserrat (Современный)' },
  { value: "'Rubik', sans-serif", label: 'Rubik (Мягкий округлый)' },
  { value: "'Oswald', sans-serif", label: 'Oswald (Крупный ТВ-формат)' },
  { value: "'Play', sans-serif", label: 'Play (Игровой техно)' },
  { value: "'Comfortaa', cursive", label: 'Comfortaa (Праздничный)' },
  { value: "'Unbounded', sans-serif", label: 'Unbounded (Широкий акцентный)' },
];

const DESIGN_PRESETS = [
  {
    name: 'Классика Mel Quiz',
    theme: {
      font_family: "'Inter', sans-serif",
      text_color: '#ffffff',
      bg_type: 'color',
      bg_color: '#020617',
      bg_overlay_opacity: 0.45,
      category_bg_color: '#1e3a8a',
      category_border_color: '#3b82f6',
      category_text_color: '#ffffff',
      card_bg_color: '#1d4ed8',
      card_border_color: '#60a5fa',
      card_points_color: '#fcd34d',
      active_card_bg_color: '#1e1b4b',
      active_card_border_color: '#6366f1',
      correct_card_bg_color: '#064e3b',
      correct_card_border_color: '#10b981',
    },
  },
  {
    name: 'Вечеринка / Неон',
    theme: {
      font_family: "'Unbounded', sans-serif",
      text_color: '#fdf4ff',
      bg_type: 'color',
      bg_color: '#17072b',
      bg_overlay_opacity: 0.5,
      category_bg_color: '#4c1d95',
      category_border_color: '#c084fc',
      category_text_color: '#ffffff',
      card_bg_color: '#701a75',
      card_border_color: '#f472b6',
      card_points_color: '#fde047',
      active_card_bg_color: '#831843',
      active_card_border_color: '#f43f5e',
      correct_card_bg_color: '#3b0764',
      correct_card_border_color: '#e879f9',
    },
  },
  {
    name: 'Королевский бордо',
    theme: {
      font_family: "'Montserrat', sans-serif",
      text_color: '#fff1f2',
      bg_type: 'color',
      bg_color: '#1f070d',
      bg_overlay_opacity: 0.5,
      category_bg_color: '#881337',
      category_border_color: '#fb7185',
      category_text_color: '#ffffff',
      card_bg_color: '#9f1239',
      card_border_color: '#fda4af',
      card_points_color: '#fde68a',
      active_card_bg_color: '#4c0519',
      active_card_border_color: '#fb7185',
      correct_card_bg_color: '#78350f',
      correct_card_border_color: '#fbbf24',
    },
  },
  {
    name: 'Изумрудный лаунж',
    theme: {
      font_family: "'Rubik', sans-serif",
      text_color: '#ecfdf5',
      bg_type: 'color',
      bg_color: '#022c22',
      bg_overlay_opacity: 0.45,
      category_bg_color: '#065f46',
      category_border_color: '#34d399',
      category_text_color: '#ffffff',
      card_bg_color: '#047857',
      card_border_color: '#6ee7b7',
      card_points_color: '#fef08a',
      active_card_bg_color: '#064e3b',
      active_card_border_color: '#34d399',
      correct_card_bg_color: '#14532d',
      correct_card_border_color: '#4ade80',
    },
  },
];

const DEFAULT_THEME = {
  font_family: "'Inter', sans-serif",
  text_color: '#ffffff',
  bg_type: 'color', // 'color' | 'image' | 'video'
  bg_color: '#020617',
  bg_media_id: null,
  bg_media_url: '',
  bg_media_name: '',
  bg_overlay_opacity: 0.45,
  category_bg_color: '#1e3a8a',
  category_border_color: '#3b82f6',
  category_text_color: '#ffffff',
  card_bg_color: '#1d4ed8',
  card_border_color: '#60a5fa',
  card_points_color: '#fcd34d',
  active_card_bg_color: '#1e1b4b',
  active_card_border_color: '#6366f1',
  correct_card_bg_color: '#064e3b',
  correct_card_border_color: '#10b981',
  ambient_audio_id: null,
  ambient_audio_url: '',
  ambient_audio_name: '',
  ambient_volume: 25,
  ambient_mode: 'board_and_lobby', // 'board_and_lobby' | 'board_only' | 'off'
};

export default function DesignPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [theme, setTheme] = useState(DEFAULT_THEME);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  const [mediaTarget, setMediaTarget] = useState(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const previewAudioRef = useRef(new Audio());

  useEffect(() => {
    apiRequest('/api/admin/projects')
      .then((res) => {
        const list = res.items || [];
        setProjects(list);
        if (list.length > 0) {
          setSelectedProjectId(String(list[0].id));
          setTheme({ ...DEFAULT_THEME, ...(list[0].theme_settings || {}) });
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

    return () => {
      previewAudioRef.current.pause();
    };
  }, []);

  const handleSelectProject = (id) => {
    previewAudioRef.current.pause();
    setIsPlayingPreview(false);
    setSelectedProjectId(id);
    const found = projects.find((p) => String(p.id) === String(id));
    setTheme({ ...DEFAULT_THEME, ...(found?.theme_settings || {}) });
  };

  const updateTheme = (patch) => {
    setTheme((prev) => ({ ...prev, ...patch }));
  };

  const handleMediaPicked = (item) => {
    if (mediaTarget === 'bg_media') {
      updateTheme({
        bg_type: item.media_type === 'video' ? 'video' : 'image',
        bg_media_id: item.id,
        bg_media_url: item.url,
        bg_media_name: item.original_name,
      });
    } else if (mediaTarget === 'ambient_audio') {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
      updateTheme({
        ambient_audio_id: item.id,
        ambient_audio_url: item.url,
        ambient_audio_name: item.original_name,
      });
    }
    setMediaTarget(null);
  };

  const toggleAudioPreview = () => {
    const audio = previewAudioRef.current;
    if (isPlayingPreview) {
      audio.pause();
      setIsPlayingPreview(false);
      return;
    }
    if (!theme.ambient_audio_url) return;
    audio.src = theme.ambient_audio_url;
    audio.volume = Math.min(1, Math.max(0, Number(theme.ambient_volume ?? 25) / 100));
    audio.loop = true;
    audio.play().then(() => setIsPlayingPreview(true)).catch(() => {});
  };

  useEffect(() => {
    previewAudioRef.current.volume = Math.min(1, Math.max(0, Number(theme.ambient_volume ?? 25) / 100));
  }, [theme.ambient_volume]);

  const handleSave = async () => {
    if (!selectedProjectId) return;
    setSaving(true);
    setError('');
    setSavedNotice(false);

    try {
      await apiRequest(`/api/admin/projects/${selectedProjectId}`, {
        method: 'PUT',
        body: JSON.stringify({ theme_settings: theme }),
      });

      setProjects((prev) =>
        prev.map((p) =>
          String(p.id) === String(selectedProjectId) ? { ...p, theme_settings: theme } : p
        )
      );
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400 text-sm py-12 text-center">Загрузка настроек оформления...</div>;
  }

  if (projects.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400">
        Сначала создайте хотя бы один проект квиза в разделе «Проекты квизов».
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto pb-16">
      {/* Шапка */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Palette className="w-6 h-6 text-indigo-400" />
            Оформление экрана ТВ и фоновая музыка
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Настройки применяются ко всему экрану ТВ выбранного квиза (лобби, табло категорий и карточки)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => handleSelectProject(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white font-medium focus:outline-none focus:border-indigo-500"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Квиз: {p.title}
              </option>
            ))}
          </select>

          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saving ? 'Сохраняем...' : savedNotice ? 'Сохранено!' : 'Сохранить оформление'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Готовые темы */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400 mr-1">Быстрые темы:</span>
        {DESIGN_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => updateTheme(preset.theme)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 flex items-center gap-2 cursor-pointer transition"
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: preset.theme.bg_color }}
            />
            {preset.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => updateTheme(DEFAULT_THEME)}
          className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Сбросить всё
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ЛЕВАЯ КОЛОНКА: НАСТРОЙКИ */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Шрифт и цвет текста */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <Type className="w-4 h-4 text-indigo-400" />
              Шрифт и основной цвет текста
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Шрифт на экране ТВ</label>
                <select
                  value={theme.font_family}
                  onChange={(e) => updateTheme({ font_family: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Основной цвет текста</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.text_color}
                    onChange={(e) => updateTheme({ text_color: e.target.value })}
                    className="w-10 h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={theme.text_color}
                    onChange={(e) => updateTheme({ text_color: e.target.value })}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Фон экрана ТВ */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <ImageIcon className="w-4 h-4 text-indigo-400" />
              Фон экрана ТВ (Цвет, Картинка, GIF или Видео)
            </h2>

            <div className="grid grid-cols-3 gap-2 mb-4">
              {[
                { key: 'color', label: 'Сплошной цвет' },
                { key: 'image', label: 'Картинка / GIF' },
                { key: 'video', label: 'Видеофон (MP4)' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => updateTheme({ bg_type: tab.key })}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    theme.bg_type === tab.key
                      ? 'bg-indigo-600/20 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Базовый цвет фона</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.bg_color}
                    onChange={(e) => updateTheme({ bg_color: e.target.value })}
                    className="w-10 h-9 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={theme.bg_color}
                    onChange={(e) => updateTheme({ bg_color: e.target.value })}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              {theme.bg_type !== 'color' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    {theme.bg_type === 'video' ? 'Видеофайл из медиатеки' : 'Картинка / GIF из медиатеки'}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMediaTarget('bg_media')}
                      className="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      {theme.bg_media_url ? 'Заменить' : 'Выбрать файл'}
                    </button>

                    {theme.bg_media_url && (
                      <>
                        <span className="text-xs text-slate-300 truncate">{theme.bg_media_name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateTheme({ bg_media_id: null, bg_media_url: '', bg_media_name: '' })
                          }
                          className="text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {theme.bg_type !== 'color' && theme.bg_media_url && (
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Затемнение фона (для читаемости текста)</span>
                  <span className="font-mono text-white">{Math.round((theme.bg_overlay_opacity ?? 0.45) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.85"
                  step="0.05"
                  value={theme.bg_overlay_opacity ?? 0.45}
                  onChange={(e) => updateTheme({ bg_overlay_opacity: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* 3. Цвета плашек категорий и карточек */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <LayoutGrid className="w-4 h-4 text-indigo-400" />
              Плашки категорий и карточки вопросов
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Фон плашки категории</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.category_bg_color}
                    onChange={(e) => updateTheme({ category_bg_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.category_bg_color}
                    onChange={(e) => updateTheme({ category_bg_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Рамка категории</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.category_border_color}
                    onChange={(e) => updateTheme({ category_border_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.category_border_color}
                    onChange={(e) => updateTheme({ category_border_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Текст категории</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.category_text_color}
                    onChange={(e) => updateTheme({ category_text_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.category_text_color}
                    onChange={(e) => updateTheme({ category_text_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Фон карточек / номиналов</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.card_bg_color}
                    onChange={(e) => updateTheme({ card_bg_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.card_bg_color}
                    onChange={(e) => updateTheme({ card_bg_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Рамка карточек</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.card_border_color}
                    onChange={(e) => updateTheme({ card_border_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.card_border_color}
                    onChange={(e) => updateTheme({ card_border_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Цвет цифр баллов</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={theme.card_points_color}
                    onChange={(e) => updateTheme({ card_points_color: e.target.value })}
                    className="w-9 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={theme.card_points_color}
                    onChange={(e) => updateTheme({ card_points_color: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Состояния карточек внутри вопроса */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 mt-4 border-t border-slate-800">
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">
                  Активная / играющая карточка
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Фон</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.active_card_bg_color || '#1e1b4b'}
                        onChange={(e) => updateTheme({ active_card_bg_color: e.target.value })}
                        className="w-8 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={theme.active_card_bg_color || '#1e1b4b'}
                        onChange={(e) => updateTheme({ active_card_bg_color: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Рамка</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.active_card_border_color || '#6366f1'}
                        onChange={(e) => updateTheme({ active_card_border_color: e.target.value })}
                        className="w-8 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={theme.active_card_border_color || '#6366f1'}
                        onChange={(e) => updateTheme({ active_card_border_color: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">
                  Правильный ответ (карточка и блок)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Фон</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.correct_card_bg_color || '#064e3b'}
                        onChange={(e) => updateTheme({ correct_card_bg_color: e.target.value })}
                        className="w-8 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={theme.correct_card_bg_color || '#064e3b'}
                        onChange={(e) => updateTheme({ correct_card_bg_color: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Рамка</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={theme.correct_card_border_color || '#10b981'}
                        onChange={(e) => updateTheme({ correct_card_border_color: e.target.value })}
                        className="w-8 h-8 rounded bg-slate-950 border border-slate-800 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={theme.correct_card_border_color || '#10b981'}
                        onChange={(e) => updateTheme({ correct_card_border_color: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Фоновая музыка на экране ТВ */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
              <Volume2 className="w-4 h-4 text-emerald-400" />
              Фоновая музыка на экране ТВ (эмбиент)
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Негромко играет на табло выбора вопросов и автоматически ставится на паузу при запуске аудио/видео вопроса
            </p>

            <div className="flex flex-wrap items-center gap-3 mb-4">
              <button
                type="button"
                onClick={() => setMediaTarget('ambient_audio')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {theme.ambient_audio_url ? 'Заменить трек' : 'Выбрать музыку из медиатеки'}
              </button>

              {theme.ambient_audio_url && (
                <>
                  <button
                    type="button"
                    onClick={toggleAudioPreview}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPlayingPreview ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current text-red-400" /> Стоп
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current text-emerald-400" /> Прослушать
                      </>
                    )}
                  </button>

                  <span className="text-xs text-slate-300 truncate max-w-[200px]">
                    {theme.ambient_audio_name}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      previewAudioRef.current.pause();
                      setIsPlayingPreview(false);
                      updateTheme({ ambient_audio_id: null, ambient_audio_url: '', ambient_audio_name: '' });
                    }}
                    className="text-slate-400 hover:text-red-400 cursor-pointer"
                    title="Убрать фоновую музыку"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {theme.ambient_audio_url && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800">
                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>Громкость фоновой музыки</span>
                    <span className="font-mono text-white">{theme.ambient_volume ?? 25}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    step="5"
                    value={theme.ambient_volume ?? 25}
                    onChange={(e) => updateTheme({ ambient_volume: Number(e.target.value) })}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Когда играет фон</label>
                  <select
                    value={theme.ambient_mode || 'board_and_lobby'}
                    onChange={(e) => updateTheme({ ambient_mode: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="board_and_lobby">В лобби и на табло вопросов</option>
                    <option value="board_only">Только на табло вопросов</option>
                    <option value="off">Отключена</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ПРАВАЯ КОЛОНКА: ЖИВОЕ ПРЕВЬЮ ЭКРАНА ТВ */}
        <div className="lg:col-span-5 sticky top-6">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            Предпросмотр экрана ТВ
          </div>

          <div
            style={{
              backgroundColor: theme.bg_color,
              fontFamily: theme.font_family,
              color: theme.text_color,
            }}
            className="relative rounded-2xl border border-slate-700 overflow-hidden shadow-2xl aspect-video flex flex-col justify-between p-5"
          >
            {/* Фоновый слой в превью */}
            {theme.bg_type === 'image' && theme.bg_media_url && (
              <img
                src={theme.bg_media_url}
                alt=""
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}
            {theme.bg_type === 'video' && theme.bg_media_url && (
              <video
                src={theme.bg_media_url}
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}
            {theme.bg_type !== 'color' && theme.bg_media_url && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: `rgba(2, 6, 23, ${theme.bg_overlay_opacity ?? 0.45})` }}
              />
            )}

            {/* Мини-табло поверх фона */}
            <div className="relative z-10 flex items-center justify-between text-xs pb-2 border-b border-white/10">
              <span className="font-bold">
                {projects.find((p) => String(p.id) === String(selectedProjectId))?.title || 'Название квиза'}
              </span>
              <span className="px-2 py-0.5 rounded bg-black/40 font-mono text-[11px]">Команда 1: 400</span>
            </div>

            <div className="relative z-10 space-y-2 my-auto">
              {['Музыка', 'Кино и сериалы'].map((cat) => (
                <div key={cat} className="grid grid-cols-12 gap-2 items-stretch">
                  <div
                    style={{
                      backgroundColor: theme.category_bg_color,
                      borderColor: theme.category_border_color,
                      color: theme.category_text_color,
                    }}
                    className="col-span-5 rounded-xl px-2.5 py-2 border text-center font-extrabold text-xs flex items-center justify-center uppercase"
                  >
                    {cat}
                  </div>
                  <div className="col-span-7 grid grid-cols-4 gap-1.5">
                    {[100, 200, 300, 400].map((pts) => (
                      <div
                        key={pts}
                        style={{
                          backgroundColor: theme.card_bg_color,
                          borderColor: theme.card_border_color,
                          color: theme.card_points_color,
                        }}
                        className="rounded-xl py-2 border text-center font-black text-xs flex items-center justify-center"
                      >
                        {pts}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Мини-превью активной и правильной карточки */}
              <div className="grid grid-cols-2 gap-2 pt-1.5">
                <div
                  style={{
                    backgroundColor: theme.active_card_bg_color || '#1e1b4b',
                    borderColor: theme.active_card_border_color || '#6366f1',
                  }}
                  className="rounded-xl px-3 py-2 border-2 text-[11px] font-bold flex items-center justify-between"
                >
                  <span>▶ Играет трек</span>
                  <span className="opacity-70">#1</span>
                </div>
                <div
                  style={{
                    backgroundColor: theme.correct_card_bg_color || '#064e3b',
                    borderColor: theme.correct_card_border_color || '#10b981',
                  }}
                  className="rounded-xl px-3 py-2 border-2 text-[11px] font-bold flex items-center justify-between"
                >
                  <span>✓ Верный ответ</span>
                  <span className="opacity-70">#2</span>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between text-[11px] opacity-80">
              <span>Шрифт: {FONT_OPTIONS.find((f) => f.value === theme.font_family)?.label.split(' ')[0]}</span>
              {theme.ambient_audio_url && theme.ambient_mode !== 'off' && (
                <span className="flex items-center gap-1 text-emerald-300">
                  <Volume2 className="w-3.5 h-3.5" /> Фон: {theme.ambient_volume}%
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Модалка выбора файла из медиатеки */}
      {mediaTarget && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-5xl w-full max-h-[88vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">Выбор файла из медиатеки</h3>
              <button
                onClick={() => setMediaTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <MediaBrowser
                allowedType={
                  mediaTarget === 'ambient_audio'
                    ? 'audio'
                    : theme.bg_type === 'video'
                    ? 'video'
                    : 'image'
                }
                onSelect={handleMediaPicked}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}