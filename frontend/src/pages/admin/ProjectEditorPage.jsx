import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Plus, Pencil, Trash2, Clock, CheckCircle2, Music, Video,
  Image as ImageIcon, FileText, Play, Square, FolderOpen, X, Save, Globe, FileEdit, Palette, RotateCcw, Layers, MessageSquareText, ListChecks
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import MediaBrowser from '../../components/MediaBrowser';

const THEME_PRESETS = [
  { label: 'Стандарт (тёмный)', bg: '', card: '' },
  { label: 'Глубокий индиго', bg: '#0f172a', card: '#1e1b4b' },
  { label: 'Изумрудный', bg: '#022c22', card: '#064e3b' },
  { label: 'Бордовый', bg: '#2a0a12', card: '#4c0519' },
  { label: 'Фиолетовый неон', bg: '#1e1035', card: '#3b0764' },
  { label: 'Океан', bg: '#082f49', card: '#0c4a6e' },
];

const EMPTY_CARD = () => ({
  card_type: 'text',
  text_content: '',
  media_id: null,
  media: null,
  start_sec: 0,
  end_sec: '',
  is_correct: 0,
});

const EMPTY_FORM = (presetCategory = '', presetPoints = 100) => ({
  id: null,
  title: '',
  question_type: 'choice',
  category: presetCategory,
  points: presetPoints,
  time_limit_sec: 30,
  sort_order: 0,
  bg_color: '',
  bg_image_id: null,
  bg_image: null,
  card_color: '',
  show_audio_titles: 0,
  answer_type: 'text',
  answer_text: '',
  answer_media_id: null,
  answer_media: null,
  answer_start_sec: 0,
  answer_end_sec: '',
  answer_audio_id: null,
  answer_audio: null,
  answer_audio_start_sec: 0,
  answer_audio_end_sec: '',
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

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM('', 100));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);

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

  const groupedByCategory = useMemo(() => {
    const map = new Map();
    questions.forEach((q) => {
      const cat = q.category || 'Общая тема';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(q);
    });
    return Array.from(map.entries()).map(([cat, items]) => [
      cat,
      [...items].sort((a, b) => a.points - b.points || a.sort_order - b.sort_order || a.id - b.id),
    ]);
  }, [questions]);

  const existingCategories = useMemo(
    () => groupedByCategory.map(([cat]) => cat),
    [groupedByCategory]
  );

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

  const openCreateQuestion = (presetCategory = '', presetPoints = 100) => {
    stopAudioPreview();
    setFormError('');
    setForm(EMPTY_FORM(presetCategory, presetPoints));
    setModalOpen(true);
  };

  const openEditQuestion = (q) => {
    stopAudioPreview();
    setFormError('');
    setForm({
      id: q.id,
      title: q.title,
      question_type: q.question_type || 'choice',
      category: q.category || 'Общая тема',
      points: q.points,
      time_limit_sec: q.time_limit_sec,
      sort_order: q.sort_order,
      bg_color: q.bg_color || '',
      bg_image_id: q.bg_image_id || null,
      bg_image: q.bg_image || null,
      card_color: q.card_color || '',
      show_audio_titles: q.show_audio_titles ? 1 : 0,
      answer_type: q.answer_type || 'text',
      answer_text: q.answer_text || '',
      answer_media_id: q.answer_media_id || null,
      answer_media: q.answer_media || null,
      answer_start_sec: q.answer_start_sec ?? 0,
      answer_end_sec: q.answer_end_sec ?? '',
      answer_audio_id: q.answer_audio_id || null,
      answer_audio: q.answer_audio || null,
      answer_audio_start_sec: q.answer_audio_start_sec ?? 0,
      answer_audio_end_sec: q.answer_audio_end_sec ?? '',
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

  const handleQuestionTypeChange = (nextType) => {
    setForm((prev) => {
      let nextCards = prev.cards;
      if (nextType === 'free_text' && prev.cards.length > 1) {
        // Оставляем первую карточку как стимульный материал (если остальные пустые)
        const nonEmpty = prev.cards.filter((c) => c.text_content.trim() !== '' || c.media_id);
        nextCards = nonEmpty.length > 0 ? nonEmpty : [EMPTY_CARD()];
      }
      return { ...prev, question_type: nextType, cards: nextCards };
    });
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
    if (form.cards.length <= 1 && form.question_type === 'choice') return;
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
    } else if (mediaPickerTarget.scope === 'answer_visual') {
      setForm((prev) => ({
        ...prev,
        answer_type: mediaItem.media_type === 'video' ? 'video' : 'image',
        answer_media_id: mediaItem.id,
        answer_media: mediaItem,
        answer_start_sec: 0,
        answer_end_sec: mediaItem.duration_sec ?? '',
      }));
    } else if (mediaPickerTarget.scope === 'answer_audio') {
      setForm((prev) => ({
        ...prev,
        answer_audio_id: mediaItem.id,
        answer_audio: mediaItem,
        answer_audio_start_sec: 0,
        answer_audio_end_sec: mediaItem.duration_sec ?? '',
      }));
    } else if (mediaPickerTarget.scope === 'bg_image') {
      setForm((prev) => ({
        ...prev,
        bg_image_id: mediaItem.id,
        bg_image: mediaItem,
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
        question_type: form.question_type,
        category: form.category.trim() || 'Общая тема',
        points: Number(form.points) || 100,
        time_limit_sec: Number(form.time_limit_sec) || 30,
        sort_order: Number(form.sort_order) || 0,
        bg_color: form.bg_color || null,
        bg_image_id: form.bg_image_id || null,
        card_color: form.card_color || null,
        show_audio_titles: form.show_audio_titles ? 1 : 0,
        answer_type: form.answer_media_id ? form.answer_type : 'text',
        answer_text: form.answer_text,
        answer_media_id: form.answer_media_id || null,
        answer_start_sec: form.answer_start_sec === '' ? 0 : Number(form.answer_start_sec),
        answer_end_sec: form.answer_end_sec === '' ? null : Number(form.answer_end_sec),
        answer_audio_id: form.answer_audio_id || null,
        answer_audio_start_sec: form.answer_audio_start_sec === '' ? 0 : Number(form.answer_audio_start_sec),
        answer_audio_end_sec: form.answer_audio_end_sec === '' ? null : Number(form.answer_audio_end_sec),
        cards: form.cards.map((c) => ({
          card_type: c.card_type,
          text_content: c.text_content,
          media_id: c.card_type === 'text' ? null : c.media_id,
          start_sec: c.start_sec === '' ? 0 : Number(c.start_sec),
          end_sec: c.end_sec === '' ? null : Number(c.end_sec),
          is_correct: form.question_type === 'choice' && c.is_correct ? 1 : 0,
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

  const isFreeText = form.question_type === 'free_text';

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
              Всего вопросов: {questions.length} • Категорий на табло: {groupedByCategory.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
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
            onClick={() => openCreateQuestion('', 100)}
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

      {/* Сетка вопросов по категориям */}
      {groupedByCategory.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-300 font-medium mb-1">В этом квизе пока нет вопросов</p>
          <p className="text-slate-500 text-sm mb-5">
            Указывайте категорию (тему) и номинал (100, 200, 300, 400, 500) — система выстроит классическое табло «Своей игры».
          </p>
          <button
            onClick={() => openCreateQuestion('', 100)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Создать первый вопрос
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByCategory.map(([categoryName, items]) => {
            const maxPoints = items.reduce((max, item) => Math.max(max, item.points), 0);
            const nextPresetPoints = maxPoints > 0 ? maxPoints + 100 : 100;

            return (
              <div key={categoryName} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <span className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-sm shadow-md shadow-blue-600/20 flex items-center gap-2">
                      <Layers className="w-4 h-4" />
                      {categoryName}
                    </span>
                    <span className="text-xs text-slate-400">{items.length} вопр. в теме</span>
                  </div>

                  <button
                    onClick={() => openCreateQuestion(categoryName, nextPresetPoints)}
                    className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Добавить в тему ({nextPresetPoints})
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
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 font-bold">
                              {q.points}
                            </span>
                            {q.question_type === 'free_text' && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 font-semibold flex items-center gap-1">
                                <MessageSquareText className="w-3 h-3" />
                                Текст
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {q.bg_color && (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/20"
                                style={{ backgroundColor: q.bg_color }}
                                title={`Цвет фона: ${q.bg_color}`}
                              />
                            )}
                            {q.card_color && (
                              <span
                                className="w-3.5 h-3.5 rounded-sm border border-white/20"
                                style={{ backgroundColor: q.card_color }}
                                title={`Цвет карточек: ${q.card_color}`}
                              />
                            )}
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-indigo-400" />
                              {q.time_limit_sec}с
                            </span>
                          </div>
                        </div>

                        <h3 className="text-sm font-semibold text-white mb-3 line-clamp-2">{q.title}</h3>

                        <div className="flex flex-wrap gap-1.5 mb-4">
                          {q.cards?.map((c, idx) => (
                            <span
                              key={c.id || idx}
                              className={`text-[11px] px-2 py-0.5 rounded-md flex items-center gap-1 border ${
                                q.question_type !== 'free_text' && c.is_correct
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                  : 'bg-slate-900 border-slate-800 text-slate-400'
                              }`}
                            >
                              {c.card_type === 'audio' && <Music className="w-3 h-3" />}
                              {c.card_type === 'video' && <Video className="w-3 h-3" />}
                              {c.card_type === 'image' && <ImageIcon className="w-3 h-3" />}
                              {c.card_type === 'text' && <FileText className="w-3 h-3" />}
                              <span className="truncate max-w-[110px]">
                                {c.text_content || c.media?.original_name || `Медиа #${idx + 1}`}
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
            );
          })}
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

              {/* Переключатель формата вопроса */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                <label className="block text-xs font-medium text-slate-400 mb-2">
                  Формат ответа игроков
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleQuestionTypeChange('choice')}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${
                      !isFreeText
                        ? 'bg-indigo-600/20 border-indigo-500 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ListChecks className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold">Выбор из вариантов</div>
                      <div className="text-[11px] opacity-75 mt-0.5">
                        На ТВ выводятся карточки вариантов, игроки выбирают одну из них
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuestionTypeChange('free_text')}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${
                      isFreeText
                        ? 'bg-purple-600/20 border-purple-500 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <MessageSquareText className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold">Свободный ответ (ввод текста)</div>
                      <div className="text-[11px] opacity-75 mt-0.5">
                        Без вариантов на экране: команды пишут ответ вручную, ведущий проверяет
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 1. Основные параметры вопроса */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Категория / Тема на табло *
                  </label>
                  <input
                    type="text"
                    required
                    list="existing-categories"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Например: Угадай мелодию"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                  <datalist id="existing-categories">
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Заголовок / текст вопроса *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder={isFreeText ? 'Например: Угадай мелодию' : 'Например: Угадайте трек'}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Номинал
                  </label>
                  <input
                    type="number"
                    min={10}
                    step={10}
                    required
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Таймер (сек)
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

              {/* 2. Дизайн и цвета экрана ТВ для этого вопроса */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-sm font-bold text-white">Дизайн вопроса на экране ТВ</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            bg_color: preset.bg,
                            card_color: preset.card,
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 flex items-center gap-1.5 cursor-pointer"
                        title={preset.label}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.bg || '#020617' }}
                        />
                        <span>{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Цвет фона экрана ТВ</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form.bg_color || '#020617'}
                        onChange={(e) => setForm({ ...form, bg_color: e.target.value })}
                        className="w-10 h-9 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={form.bg_color}
                        onChange={(e) => setForm({ ...form, bg_color: e.target.value })}
                        placeholder="По умолчанию (#020617)"
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white font-mono"
                      />
                      {form.bg_color && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, bg_color: '' })}
                          className="p-2 text-slate-400 hover:text-white cursor-pointer"
                          title="Сбросить цвет фона"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Цвет карточек / блока</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form.card_color || '#0f172a'}
                        onChange={(e) => setForm({ ...form, card_color: e.target.value })}
                        className="w-10 h-9 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={form.card_color}
                        onChange={(e) => setForm({ ...form, card_color: e.target.value })}
                        placeholder="По умолчанию (#0f172a)"
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-white font-mono"
                      />
                      {form.card_color && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, card_color: '' })}
                          className="p-2 text-slate-400 hover:text-white cursor-pointer"
                          title="Сбросить цвет карточек"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Фоновая картинка / GIF (необязательно)</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setMediaPickerTarget({
                            scope: 'bg_image',
                            allowedType: 'image',
                          })
                        }
                        className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                        {form.bg_image ? 'Заменить фон' : 'Выбрать фон'}
                      </button>

                      {form.bg_image && (
                        <>
                          <img
                            src={form.bg_image.url}
                            alt=""
                            className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0 bg-black"
                          />
                          <span className="text-xs text-slate-300 truncate">{form.bg_image.original_name}</span>
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, bg_image_id: null, bg_image: null })}
                            className="text-slate-400 hover:text-red-400 cursor-pointer shrink-0"
                            title="Убрать фоновую картинку"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Карточки внутри вопроса / Материал вопроса */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {isFreeText ? 'Материал вопроса (аудио, картинка, видео или текст)' : 'Карточки вопроса / варианты ответа'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {isFreeText
                        ? 'Этот контент покажется на экране ТВ (ведущий запускает аудио/видео с пульта), а игроки впишут ответ текстом'
                        : 'Ведущий запускает их по очереди на ТВ, а игроки голосуют за нужную карточку'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {!isFreeText && (
                      <label className="flex items-center gap-2 text-xs text-slate-300 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(form.show_audio_titles)}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              show_audio_titles: e.target.checked ? 1 : 0,
                            }))
                          }
                          className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Показывать названия треков до ответа</span>
                      </label>
                    )}

                    <button
                      type="button"
                      onClick={addCard}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {isFreeText ? 'Добавить медиа / текст' : 'Добавить карточку'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {form.cards.map((card, idx) => {
                    const cardPreviewId = `card-${idx}`;
                    return (
                      <div
                        key={idx}
                        className={`p-4 rounded-xl border transition ${
                          !isFreeText && card.is_correct
                            ? 'bg-emerald-950/20 border-emerald-500/40'
                            : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">#{idx + 1}</span>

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
                              <option value="image">Картинка / GIF</option>
                            </select>

                            {!isFreeText && (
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
                            )}
                          </div>

                          {(form.cards.length > 1 || isFreeText) && form.cards.length > 0 && (
                            <button
                              type="button"
                              onClick={() => removeCard(idx)}
                              className="text-slate-500 hover:text-red-400 cursor-pointer"
                              title="Удалить блок"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                          <div className={card.card_type === 'text' ? 'md:col-span-12' : 'md:col-span-6'}>
                            <input
                              type="text"
                              value={card.text_content}
                              onChange={(e) => updateCard(idx, { text_content: e.target.value })}
                              placeholder={
                                card.card_type === 'text'
                                  ? (isFreeText ? 'Текст задания / подсказка на экране...' : 'Текст карточки / варианта ответа...')
                                  : 'Подпись к медиа (необязательно)...'
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>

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
                                <div className="flex items-center gap-2 min-w-0">
                                  {card.card_type === 'image' && (
                                    <img
                                      src={card.media.url}
                                      alt=""
                                      className="w-10 h-10 rounded-lg object-cover border border-slate-700 shrink-0 bg-black"
                                    />
                                  )}
                                  <span className="text-xs text-slate-300 truncate">
                                    {card.media.original_name}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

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

              {/* 4. Мультимедийный блок правильного ответа (Фаза 3) */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-white mb-1">
                    Блок правильного ответа (показывается на ТВ в Фазе 3)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Можно одновременно задать текст правильного ответа, GIF/картинку/видео и музыку
                  </p>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Правильный ответ / пояснение {isFreeText && '*'}
                  </label>
                  <input
                    type="text"
                    required={isFreeText}
                    value={form.answer_text}
                    onChange={(e) => setForm({ ...form, answer_text: e.target.value })}
                    placeholder="Например: Земфира — Пальто"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                      Визуал ответа (GIF / Картинка / Видео)
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setMediaPickerTarget({
                            scope: 'answer_visual',
                            allowedType: 'all',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        {form.answer_media ? 'Заменить визуал' : 'Выбрать GIF / Фото / Видео'}
                      </button>

                      {form.answer_media && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              answer_type: 'text',
                              answer_media_id: null,
                              answer_media: null,
                            })
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
                          title="Убрать визуал"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {form.answer_media && (
                      <div className="mt-2.5 flex items-center gap-2.5">
                        {form.answer_media.media_type === 'image' && (
                          <img
                            src={form.answer_media.url}
                            alt=""
                            className="w-14 h-14 rounded-lg object-cover border border-slate-700"
                          />
                        )}
                        <div className="text-xs text-slate-300 truncate">
                          {form.answer_media.original_name}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-emerald-400" />
                      Музыка / Звук при показе ответа
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setMediaPickerTarget({
                            scope: 'answer_audio',
                            allowedType: 'audio',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        {form.answer_audio ? 'Заменить аудио' : 'Выбрать трек / отбивку'}
                      </button>

                      {form.answer_audio && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              answer_audio_id: null,
                              answer_audio: null,
                              answer_audio_start_sec: 0,
                              answer_audio_end_sec: '',
                            })
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
                          title="Убрать аудио"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {form.answer_audio && (
                      <div className="mt-2.5 space-y-2">
                        <div className="text-xs text-slate-300 truncate">
                          {form.answer_audio.original_name}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 text-xs text-slate-400">
                            <span>Старт:</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={form.answer_audio_start_sec}
                              onChange={(e) =>
                                setForm({ ...form, answer_audio_start_sec: e.target.value })
                              }
                              className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                            />
                          </div>
                          <div className="flex items-center gap-1 text-xs text-slate-400">
                            <span>Конец:</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={form.answer_audio_end_sec}
                              onChange={(e) =>
                                setForm({ ...form, answer_audio_end_sec: e.target.value })
                              }
                              placeholder={form.answer_audio.duration_sec || ''}
                              className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              toggleAudioSegmentPreview(
                                'answer-audio-preview',
                                form.answer_audio.url,
                                form.answer_audio_start_sec,
                                form.answer_audio_end_sec
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            {previewKey === 'answer-audio-preview' ? (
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
                      </div>
                    )}
                  </div>
                </div>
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