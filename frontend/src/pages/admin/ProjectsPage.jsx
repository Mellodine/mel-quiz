import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Play, Settings2, Trash2, Copy, Check, ExternalLink, Tv, Smartphone, X, HelpCircle, RotateCcw
} from 'lucide-react';
import { apiRequest } from '../../api/client';

const ROOM_STATUS_LABELS = {
  lobby: 'Лобби (ожидание)',
  board: 'Идёт игра (табло)',
  presentation: 'Идёт раунд',
  voting: 'Голосование',
  answer_reveal: 'Показ ответа',
  finished: 'Завершена',
};

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Создание проекта
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Модалка комнаты (2 ссылки)
  const [activeModalProject, setActiveModalProject] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [resetting, setResetting] = useState(false);

  const loadProjects = async () => {
    try {
      const res = await apiRequest('/api/admin/projects');
      setProjects(res.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    setError('');
    try {
      const res = await apiRequest('/api/admin/projects', {
        method: 'POST',
        body: JSON.stringify({ title: newTitle.trim(), description: newDesc.trim() }),
      });
      navigate(`/admin/projects/${res.id}`);
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  };

  const handleToggleStatus = async (project) => {
    const nextStatus = project.status === 'published' ? 'draft' : 'published';
    setError('');
    try {
      await apiRequest(`/api/admin/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, status: nextStatus } : p))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLaunchNewRoom = async (project) => {
    setError('');
    try {
      const res = await apiRequest(`/api/admin/projects/${project.id}/launch`, {
        method: 'POST',
      });
      await loadProjects();
      setActiveModalProject({
        id: project.id,
        title: project.title,
        roomCode: res.room_code,
        status: 'lobby',
        tvUrl: res.tv_url,
        hostUrl: res.host_url,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const openExistingRoomModal = (project) => {
    const r = project.active_room;
    if (!r) return;
    setActiveModalProject({
      id: project.id,
      title: project.title,
      roomCode: r.room_code,
      status: r.status,
      tvUrl: r.tv_url,
      hostUrl: r.host_url,
    });
  };

  const handleResetRoom = async (projectId, projectTitle) => {
    if (
      !window.confirm(
        `Сбросить игру «${projectTitle}»?\nВсе команды, игроки, ответы и набранные баллы будут очищены, а комната вернётся в лобби.`
      )
    ) {
      return;
    }

    setResetting(true);
    setError('');
    try {
      const res = await apiRequest(`/api/admin/projects/${projectId}/reset-room`, {
        method: 'POST',
      });
      await loadProjects();
      setActiveModalProject({
        id: projectId,
        title: projectTitle,
        roomCode: res.room_code,
        status: 'lobby',
        tvUrl: res.tv_url,
        hostUrl: res.host_url,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Удалить проект «${title}» и все его вопросы?`)) return;
    try {
      await apiRequest(`/api/admin/projects/${id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  const origin = window.location.origin;

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Проекты квизов</h1>
          <p className="text-slate-400 text-sm mt-1">
            Создавайте сценарии игр, настраивайте вопросы и управляйте игровыми комнатами
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Новый квиз
        </button>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">Загрузка проектов...</div>
      ) : projects.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-300 font-medium mb-1">У вас пока нет ни одного квиза</p>
          <p className="text-slate-500 text-sm mb-5">
            Создайте первый проект и добавьте в него музыкальные, видео или текстовые вопросы
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Создать первый квиз
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((project) => {
            const canRun = project.questions_count >= 1 && project.status === 'published';
            const hasRoom = Boolean(project.active_room);

            return (
              <div
                key={project.id}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(project)}
                      title="Нажмите, чтобы изменить статус публикации"
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                        project.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-400 border border-amber-500/20 hover:bg-amber-500/25'
                      }`}
                    >
                      {project.status === 'published' ? 'Опубликован' : 'Черновик'}
                    </button>

                    <span className="text-xs text-slate-400 flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5" />
                      {project.questions_count} вопр.
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-white mb-1.5 line-clamp-1">{project.title}</h2>
                  <p className="text-slate-400 text-xs line-clamp-2 mb-3 min-h-[32px]">
                    {project.description || 'Без описания'}
                  </p>

                  {/* Индикатор активной комнаты */}
                  {hasRoom && (
                    <div className="mb-4 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-indigo-400">
                        Комната #{project.active_room.room_code}
                      </span>
                      <span className="text-slate-400">
                        {ROOM_STATUS_LABELS[project.active_room.status] || project.active_room.status}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-800/80">
                  {hasRoom ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openExistingRoomModal(project)}
                        disabled={!canRun}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {canRun ? 'Ссылки игры' : 'Опубликуйте'}
                      </button>

                      <button
                        onClick={() => handleResetRoom(project.id, project.title)}
                        disabled={resetting}
                        title="Сбросить игру и начать заново"
                        className="py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Сбросить
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleLaunchNewRoom(project)}
                      disabled={!canRun}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {canRun ? 'Запустить игру' : 'Опубликуйте для запуска'}
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate(`/admin/projects/${project.id}`)}
                      className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Конструктор
                    </button>
                    <button
                      onClick={() => handleDelete(project.id, project.title)}
                      className="p-2 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition cursor-pointer"
                      title="Удалить проект"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Модалка создания нового проекта */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Новый проект квиза</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Название игры *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Например: Музыкальный квиз 2000-х"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Описание (необязательно)</label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Краткая заметка для ведущего..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
                >
                  {creating ? 'Создаём...' : 'Создать и перейти к вопросам'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Модалка игровой комнаты (ссылки + сброс) */}
      {activeModalProject && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600/20 text-indigo-400 font-mono font-bold text-sm">
                  КОД: {activeModalProject.roomCode}
                </span>
                <h3 className="text-lg font-bold text-white">{activeModalProject.title}</h3>
              </div>
              <button onClick={() => setActiveModalProject(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-400 text-xs mb-5">
              Текущий статус: <span className="text-white font-medium">{ROOM_STATUS_LABELS[activeModalProject.status] || activeModalProject.status}</span>
            </p>

            <div className="space-y-4">
              {/* Ссылка 1: Экран ТВ */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white mb-2">
                  <Tv className="w-4 h-4 text-indigo-400" />
                  1. Экран ТВ / Проектора (с QR-кодом для игроков)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${origin}${activeModalProject.tvUrl}`}
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono"
                  />
                  <button
                    onClick={() => copyToClipboard(`${origin}${activeModalProject.tvUrl}`, 'tv')}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Копировать"
                  >
                    {copiedKey === 'tv' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <a
                    href={`${origin}${activeModalProject.tvUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
                    title="Открыть в новой вкладке"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Ссылка 2: Пульт ведущего */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white mb-2">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  2. Пульт ведущего (секретная ссылка управления)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${origin}${activeModalProject.hostUrl}`}
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono"
                  />
                  <button
                    onClick={() => copyToClipboard(`${origin}${activeModalProject.hostUrl}`, 'host')}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    title="Копировать"
                  >
                    {copiedKey === 'host' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <a
                    href={`${origin}${activeModalProject.hostUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                    title="Открыть пульт"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Управление состоянием комнаты */}
              <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => handleResetRoom(activeModalProject.id, activeModalProject.title)}
                  className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {resetting ? 'Сбрасываем...' : 'Сбросить игру и начать заново'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleLaunchNewRoom({
                      id: activeModalProject.id,
                      title: activeModalProject.title,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Новый код комнаты
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}