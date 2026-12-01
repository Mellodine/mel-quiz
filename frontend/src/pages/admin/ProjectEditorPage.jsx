import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Plus, Pencil, Trash2, Clock, CheckCircle2, Music, Video,
  Image as ImageIcon, FileText, Play, Square, FolderOpen, X, Save, Globe, FileEdit
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import MediaBrowser from '../../components/MediaBrowser';

const EMPTY_CARD = () => ({
  card_type: 'text',
  text_content: '',
  media_id: null,
  media: null,
  start_sec: 0,
  end_sec: '',
  is_correct: 0,
});

const EMPTY_FORM = (defaultPoints = 100) => ({
  id: null,
  title: '',
  points: defaultPoints,
  time_limit_sec: 30,
  sort_order: 0,
  answer_type: 'text',
  answer_text: '',
  answer_media_id: null,
  answer_media: null,
  answer_start_sec: 0,
  answer_end_sec: '',
  cards: [
    { ...EMPTY_CARD(), is_correct: 1 },
    EMPTY_CARD(),
  ],
});

export default function ProjectEditorPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Редактирование названия проекта
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  // Модалка создания/редактирования вопроса
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM(100));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Модалка выбора файла из Медиатеки
  // target: { scope: 'card', index: number } | { scope: 'answer' } | null
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);

  // Предпрослушивание обрезанного аудио-отрезка в конструкторе
  const [previewKey, setPreviewKey] = useState(null);
  const previewAudioRef = useRef(new Audio());
  const previewTimerRef = useRef(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, qRes] = await Promise.all([
        apiRequest(`/api/admin/projects/${projectId}`),
        apiRequest(`/api/admin/projects/${projectId}/questions`),
      ]);
      setProject(projRes.project);
      setTitleDraft(projRes.project.title);
      setQuestions(qRes.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => stopAudioPreview();
  }, [projectId]);

  const stopAudioPreview = () => {
    if (previewTimerRef.current) {
      clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    previewAudioRef.current.pause();
    setPreviewKey(null);
  };

  const toggleAudioSegmentPreview = (key, url, startSec, endSec) => {
    if (previewKey === key) {
      stopAudioPreview();
      return;
    }

    stopAudioPreview();
    const audio = previewAudioRef.current;
    const start = Math.max(0, Number(startSec) || 0);
    const end = endSec !== '' && endSec !== null ? Number(endSec) : null;

    audio.src = url;
    audio.currentTime = start;
    audio.play().catch(() => {});
    setPreviewKey(key);

    previewTimerRef.current = setInterval(() => {
      if (audio.ended || (end !== null && end > start && audio.currentTime >= end)) {
        stopAudioPreview();
      }
    }, 100);
  };

  // Группируем вопросы по номиналам (100, 200, 300...) как на табло ТВ
  const groupedQuestions = useMemo(() => {
    const map = new Map();
    questions.forEach((q) => {
      if (!map.has(q.points)) map.set(q.points, []);
      map.get(q.points).push(q);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [questions]);

  const handleSaveProjectTitle = async () => {
    if (!titleDraft.trim() || titleDraft.trim() === project.title) {
      setEditingTitle(false);
      setTitleDraft(project.title);
      return;
    }
    try {
      await apiRequest(`/api/admin/projects/${projectId}`, {
        method: 'PUT',
        body: JSON.stringify({ title: titleDraft.trim() }),
      });
      setProject((prev) => ({ ...prev, title: titleDraft.trim() }));
      setEditingTitle(false);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleStatus = async () => {
    const nextStatus = project.status === 'published' ? 'draft' : 'published';
    setError('');
    try {
      await apiRequest(`/api/admin/projects/${projectId}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      setProject((prev) => ({ ...prev, status: nextStatus }));
    } catch (err) {
      setError(err.message);
    }
  };

  const openCreateQuestion = (presetPoints = 100) => {
    stopAudioPreview();
    setFormError('');
    setForm(EMPTY_FORM(presetPoints));
    setModalOpen(true);
  };

  const openEditQuestion = (q) => {
    stopAudioPreview();
    setFormError('');
    setForm({
      id: q.id,
      title: q.title,
      points: q.points,
      time_limit_sec: q.time_limit_sec,
      sort_order: q.sort_order,
      answer_type: q.answer_type || 'text',
      answer_text: q.answer_text || '',
      answer_media_id: q.answer_media_id,
      answer_media: q.answer_media,
      answer_start_sec: q.answer_start_sec ?? 0,
      answer_end_sec: q.answer_end_sec ?? '',
      cards: q.cards?.length
        ? q.cards.map((c) => ({
            card_type: c.card_type,
            text_content: c.text_content || '',
            media_id: c.media_id,
            media: c.media,
            start_sec: c.start_sec ?? 0,
            end_sec: c.end_sec ?? '',
            is_correct: c.is_correct ? 1 : 0,
          }))
        : [EMPTY_CARD()],
    });
    setModalOpen(true);
  };

  const updateCard = (index, patch) => {
    setForm((prev) => {
      const nextCards = prev.cards.map((c, i) => (i === index ? { ...c, ...patch } : c));
      return { ...prev, cards: nextCards };
    });
  };

  const addCard = () => {
    setForm((prev) => ({
      ...prev,
      cards: [...prev.cards, EMPTY_CARD()],
    }));
  };

  const removeCard = (index) => {
    if (form.cards.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      cards: prev.cards.filter((_, i) => i !== index),
    }));
  };

  const handleMediaPicked = (mediaItem) => {
    if (!mediaPickerTarget) return;

    if (mediaPickerTarget.scope === 'card') {
      updateCard(mediaPickerTarget.index, {
        media_id: mediaItem.id,
        media: mediaItem,
        start_sec: 0,
        end_sec: mediaItem.duration_sec ?? '',
      });
    } else if (mediaPickerTarget.scope === 'answer') {
      setForm((prev) => ({
        ...prev,
        answer_media_id: mediaItem.id,
        answer_media: mediaItem,
        answer_start_sec: 0,
        answer_end_sec: mediaItem.duration_sec ?? '',
      }));
    }

    setMediaPickerTarget(null);
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    stopAudioPreview();

    try {
      const payload = {
        title: form.title,
        points: Number(form.points) || 100,
        time_limit_sec: Number(form.time_limit_sec) || 30,
        sort_order: Number(form.sort_order) || 0,
        answer_type: form.answer_type,
        answer_text: form.answer_text,
        answer_media_id: form.answer_type === 'text' ? null : form.answer_media_id,
        answer_start_sec: form.answer_start_sec === '' ? 0 : Number(form.answer_start_sec),
        answer_end_sec: form.answer_end_sec === '' ? null : Number(form.answer_end_sec),
        cards: form.cards.map((c) => ({
          card_type: c.card_type,
          text_content: c.text_content,
          media_id: c.card_type === 'text' ? null : c.media_id,
          start_sec: c.start_sec === '' ? 0 : Number(c.start_sec),
          end_sec: c.end_sec === '' ? null : Number(c.end_sec),
          is_correct: c.is_correct ? 1 : 0,
        })),
      };

      if (form.id) {
        await apiRequest(`/api/admin/questions/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/api/admin/projects/${projectId}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuestion = async (q) => {
    if (!window.confirm(`Удалить вопрос «${q.title}»?`)) return;
    try {
      await apiRequest(`/api/admin/questions/${q.id}`, { method: 'DELETE' });
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-slate-400 text-sm">Загрузка конструктора...</div>;
  }

  if (!project) {
    return <div className="text-red-400">Проект не найден</div>;
  }

  return (
    <div className="max-w-6xl mx-auto pb-16">
      {/* Верхняя панель проекта */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-5 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/admin/projects')}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer"
            title="Назад к проектам"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            {editingTitle ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveProjectTitle()}
                  onBlur={handleSaveProjectTitle}
                  className="bg-slate-900 border border-indigo-500 rounded-lg px-2.5 py-1 text-lg font-bold text-white"
                  autoFocus
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-white">{project.title}</h1>
                <button
                  onClick={() => setEditingTitle(true)}
                  className="text-slate-500 hover:text-slate-300 cursor-pointer"
                  title="Переименовать проект"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}
            <p className="text-xs text-slate-400 mt-0.5">
              Всего вопросов: {questions.length} • Номиналов на табло: {groupedQuestions.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Переключатель Черновик / Опубликован */}
          <button
            onClick={handleToggleStatus}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition cursor-pointer ${
              project.status === 'published'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 text-amber-400 border-amber-500/30 hover:bg-amber-500/25'
            }`}
          >
            {project.status === 'published' ? (
              <>
                <Globe className="w-4 h-4" />
                Опубликован (снять)
              </>
            ) : (
              <>
                <FileEdit className="w-4 h-4" />
                Черновик (опубликовать)
              </>
            )}
          </button>

          <button
            onClick={() => openCreateQuestion(100)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Добавить вопрос
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Сетка вопросов, сгруппированная по стоимости (как на табло ТВ) */}
      {groupedQuestions.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-300 font-medium mb-1">В этом квизе пока нет вопросов</p>
          <p className="text-slate-500 text-sm mb-5">
            Добавьте вопросы с номиналами 100, 200, 300... Система автоматически сгруппирует их в сетку на экране ТВ.
          </p>
          <button
            onClick={() => openCreateQuestion(100)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Создать первый вопрос
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedQuestions.map(([points, items]) => (
            <div key={points} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-md shadow-indigo-600/20">
                    {points} баллов
                  </span>
                  <span className="text-xs text-slate-400">{items.length} вопр. в ряду</span>
                </div>

                <button
                  onClick={() => openCreateQuestion(points)}
                  className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добавить за {points}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((q) => (
                  <div
                    key={q.id}
                    className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-indigo-400" />
                          {q.time_limit_sec} сек
                        </span>
                        <span>Карточек: {q.cards?.length || 0}</span>
                      </div>

                      <h3 className="text-sm font-semibold text-white mb-3 line-clamp-2">{q.title}</h3>

                      {/* Мини-бейджи карточек */}
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {q.cards?.map((c, idx) => (
                          <span
                            key={c.id || idx}
                            className={`text-[11px] px-2 py-0.5 rounded-md flex items-center gap-1 border ${
                              c.is_correct
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : 'bg-slate-900 border-slate-800 text-slate-400'
                            }`}
                          >
                            {c.card_type === 'audio' && <Music className="w-3 h-3" />}
                            {c.card_type === 'video' && <Video className="w-3 h-3" />}
                            {c.card_type === 'image' && <ImageIcon className="w-3 h-3" />}
                            {c.card_type === 'text' && <FileText className="w-3 h-3" />}
                            <span className="truncate max-w-[110px]">
                              {c.text_content || c.media?.original_name || `Карточка #${idx + 1}`}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-800/80">
                      <button
                        onClick={() => openEditQuestion(q)}
                        className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Редактировать
                      </button>
                      <button
                        onClick={() => handleDeleteQuestion(q)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
                        title="Удалить вопрос"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================================================================= */}
      {/* МОДАЛЬНОЕ ОКНО СОЗДАНИЯ / РЕДАКТИРОВАНИЯ ВОПРОСА                  */}
      {/* ================================================================= */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/80 z-40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
              <h2 className="text-lg font-bold text-white">
                {form.id ? 'Редактирование вопроса' : 'Новый вопрос'}
              </h2>
              <button
                onClick={() => {
                  stopAudioPreview();
                  setModalOpen(false);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuestion} className="flex-1 overflow-y-auto p-6 space-y-6">
              {formError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                  {formError}
                </div>
              )}

              {/* 1. Основные параметры вопроса */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Заголовок / текст вопроса *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Например: Угадайте трек по вступлению"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Номинал (баллы)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Таймер (секунд)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    required
                    value={form.time_limit_sec}
                    onChange={(e) => setForm({ ...form, time_limit_sec: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* 2. Карточки внутри вопроса */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">Карточки вопроса / варианты ответа</h3>
                    <p className="text-xs text-slate-400">
                      Ведущий запускает их по очереди на ТВ, а игроки голосуют за нужную карточку
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCard}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Добавить карточку
                  </button>
                </div>

                <div className="space-y-3">
                  {form.cards.map((card, idx) => {
                    const cardPreviewId = `card-${idx}`;
                    return (
                      <div
                        key={idx}
                        className={`p-4 rounded-xl border transition ${
                          card.is_correct
                            ? 'bg-emerald-950/20 border-emerald-500/40'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">#{idx + 1}</span>

                            {/* Выбор типа карточки */}
                            <select
                              value={card.card_type}
                              onChange={(e) =>
                                updateCard(idx, {
                                  card_type: e.target.value,
                                  media_id: null,
                                  media: null,
                                })
                              }
                              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white"
                            >
                              <option value="text">Текст</option>
                              <option value="audio">Аудио</option>
                              <option value="video">Видео</option>
                              <option value="image">Картинка</option>
                            </select>

                            {/* Флаг правильного ответа */}
                            <button
                              type="button"
                              onClick={() => updateCard(idx, { is_correct: card.is_correct ? 0 : 1 })}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition cursor-pointer ${
                                card.is_correct
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-900 border border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {card.is_correct ? 'Правильный вариант' : 'Отметить верным'}
                            </button>
                          </div>

                          {form.cards.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeCard(idx)}
                              className="text-slate-500 hover:text-red-400 cursor-pointer"
                              title="Удалить карточку"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                          {/* Текст / подпись карточки */}
                          <div className={card.card_type === 'text' ? 'md:col-span-12' : 'md:col-span-6'}>
                            <input
                              type="text"
                              value={card.text_content}
                              onChange={(e) => updateCard(idx, { text_content: e.target.value })}
                              placeholder={
                                card.card_type === 'text'
                                  ? 'Текст карточки / варианта ответа...'
                                  : 'Подпись к медиа (необязательно)...'
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>

                          {/* Выбор медиафайла (если тип не text) */}
                          {card.card_type !== 'text' && (
                            <div className="md:col-span-6 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setMediaPickerTarget({
                                    scope: 'card',
                                    index: idx,
                                    allowedType: card.card_type,
                                  })
                                }
                                className="px-3 py-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                {card.media ? 'Заменить файл' : 'Выбрать из медиатеки'}
                              </button>

                              {card.media && (
                                <span className="text-xs text-slate-300 truncate">
                                  {card.media.original_name}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Таймкоды обрезки для аудио и предпрослушивание */}
                        {card.card_type === 'audio' && card.media && (
                          <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-1.5 text-xs text-slate-400">
                              <span>Старт (сек):</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={card.start_sec}
                                onChange={(e) => updateCard(idx, { start_sec: e.target.value })}
                                className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                              />
                            </div>

                            <div className="flex items-center gap-1.5 text-xs text-slate-400">
                              <span>Конец (сек):</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={card.end_sec}
                                onChange={(e) => updateCard(idx, { end_sec: e.target.value })}
                                placeholder={card.media.duration_sec || ''}
                                className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                toggleAudioSegmentPreview(
                                  cardPreviewId,
                                  card.media.url,
                                  card.start_sec,
                                  card.end_sec
                                )
                              }
                              className="px-3 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                            >
                              {previewKey === cardPreviewId ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" />
                                  Стоп
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 fill-current" />
                                  Прослушать отрезок
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Мультимедийный блок правильного ответа (Фаза 3) */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <h3 className="text-sm font-bold text-white mb-1">
                  Блок правильного ответа (показывается на ТВ в Фазе 3)
                </h3>
                <p className="text-xs text-slate-400 mb-3">
                  Например, припев загаданного трека, кадр из фильма или текстовое пояснение
                </p>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-3">
                  <div className="md:col-span-3">
                    <label className="block text-xs text-slate-400 mb-1">Тип ответа</label>
                    <select
                      value={form.answer_type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          answer_type: e.target.value,
                          answer_media_id: null,
                          answer_media: null,
                        })
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                    >
                      <option value="text">Только текст</option>
                      <option value="audio">Аудио + текст</option>
                      <option value="video">Видео + текст</option>
                      <option value="image">Картинка + текст</option>
                    </select>
                  </div>

                  <div className="md:col-span-9">
                    <label className="block text-xs text-slate-400 mb-1">Текст ответа / пояснение</label>
                    <input
                      type="text"
                      value={form.answer_text}
                      onChange={(e) => setForm({ ...form, answer_text: e.target.value })}
                      placeholder="Например: T & Sugah - Lo Lo (feat. Grace Barton)"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {form.answer_type !== 'text' && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMediaPickerTarget({
                          scope: 'answer',
                          allowedType: form.answer_type,
                        })
                      }
                      className="px-3 py-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      {form.answer_media ? 'Заменить медиа ответа' : 'Выбрать медиа ответа'}
                    </button>

                    {form.answer_media && (
                      <span className="text-xs text-slate-300">{form.answer_media.original_name}</span>
                    )}

                    {form.answer_type === 'audio' && form.answer_media && (
                      <div className="flex flex-wrap items-center gap-3 ml-auto">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <span>Старт:</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={form.answer_start_sec}
                            onChange={(e) => setForm({ ...form, answer_start_sec: e.target.value })}
                            className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <span>Конец:</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={form.answer_end_sec}
                            onChange={(e) => setForm({ ...form, answer_end_sec: e.target.value })}
                            className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            toggleAudioSegmentPreview(
                              'answer-preview',
                              form.answer_media.url,
                              form.answer_start_sec,
                              form.answer_end_sec
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          {previewKey === 'answer-preview' ? (
                            <>
                              <Square className="w-3 h-3 fill-current" /> Стоп
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-current" /> Превью
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Кнопки сохранения */}
              <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    stopAudioPreview();
                    setModalOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Сохраняем...' : 'Сохранить вопрос'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* МОДАЛКА ВЫБОРА МЕДИАФАЙЛА ИЗ МЕДИАТЕКИ                            */}
      {/* ================================================================= */}
      {mediaPickerTarget && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-5xl w-full max-h-[88vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">Выбор файла из медиатеки</h3>
              <button
                onClick={() => setMediaPickerTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <MediaBrowser
                allowedType={mediaPickerTarget.allowedType || 'all'}
                onSelect={handleMediaPicked}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}