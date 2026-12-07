import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Plus, Trash2, Crown, Play, Square, Clock, CheckCircle2,
  ArrowLeft, Flag, Users, Sparkles
} from 'lucide-react';
import { useRoomPolling } from '../../hooks/useRoomPolling';

export default function HostPanelPage() {
  const { roomCode } = useParams();
  const [searchParams] = useSearchParams();
  const hostToken = searchParams.get('token') || '';

  const { state, error, loading, forceRefresh } = useRoomPolling(roomCode, {
    role: 'host',
    hostToken,
  });

  const [teamName, setTeamName] = useState('');
  const [teamColor, setTeamColor] = useState('#6366F1');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const hostAction = async (endpoint, method = 'POST', body = null) => {
    setBusy(true);
    setActionError('');
    try {
      const res = await fetch(`/api/rooms/${roomCode}${endpoint}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Host-Token': hostToken,
        },
        body: body ? JSON.stringify(body) : null,
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Ошибка выполнения команды');
      }
      await forceRefresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = (e) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    hostAction('/teams', 'POST', { name: teamName.trim(), color: teamColor });
    setTeamName('');
  };

  // Группировка табло на пульте ведущего по категориям (темам)
  const groupedBoardByCategory = useMemo(() => {
    if (!state?.board_questions) return [];
    const map = new Map();
    state.board_questions.forEach((q) => {
      const cat = q.category || 'Общая тема';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(q);
    });
    return Array.from(map.entries()).map(([cat, qList]) => [
      cat,
      [...qList].sort((a, b) => a.points - b.points || a.sort_order - b.sort_order || a.id - b.id),
    ]);
  }, [state?.board_questions]);

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Загрузка пульта...</div>;
  }

  if (error || !state) {
    return <div className="min-h-screen bg-slate-950 text-red-400 flex items-center justify-center p-4">{error || 'Ошибка доступа'}</div>;
  }

  const { room, teams, current_question: cq, team_answers: teamAnswers } = state;

  return (
    <div className="min-h-screen bg-slate-950 text-white max-w-2xl mx-auto p-4 pb-20">
      {/* Шапка пульта */}
      <div className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-2xl p-4 mb-5">
        <div>
          <div className="text-xs text-indigo-400 font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            ПУЛЬТ ВЕДУЩЕГО • #{room.room_code}
          </div>
          <div className="font-bold text-base">{room.project_title}</div>
        </div>

        {room.status !== 'lobby' && room.status !== 'finished' && (
          <button
            onClick={() => {
              if (window.confirm('Завершить игру и показать финальную таблицу?')) {
                hostAction('/finish');
              }
            }}
            className="px-3 py-2 rounded-xl bg-red-500/15 text-red-400 border border-red-500/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            Финал
          </button>
        )}
      </div>

      {actionError && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs">
          {actionError}
        </div>
      )}

      {/* ================================================================= */}
      {/* ФАЗА ЛОББИ: СОЗДАНИЕ КОМАНД И СТАРТ ИГРЫ                          */}
      {/* ================================================================= */}
      {room.status === 'lobby' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateTeam} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-400" />
              Добавить команду
            </h2>
            <div className="flex gap-2">
              <input
                type="color"
                value={teamColor}
                onChange={(e) => setTeamColor(e.target.value)}
                className="w-11 h-10 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer"
              />
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Название команды..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {teams.map((t) => (
              <div key={t.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.color }} />
                    {t.name} ({t.players.length})
                  </div>
                  <button
                    onClick={() => hostAction(`/teams/${t.id}`, 'DELETE')}
                    className="text-slate-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {t.players.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {t.players.map((p) => {
                      const isCap = t.captain_player_id === p.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => hostAction(`/teams/${t.id}/captain`, 'PUT', { player_id: p.id })}
                          className={`px-2.5 py-1 rounded-full text-xs flex items-center gap-1 border cursor-pointer ${
                            isCap
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          <Crown className="w-3 h-3" />
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            onClick={() => hostAction('/start')}
            disabled={teams.length < 1 || busy}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-base shadow-lg cursor-pointer"
          >
            Начать игру (открыть табло)
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* ВЫБОР ВОПРОСА НА ТАБЛО (ПО КАТЕГОРИЯМ)                           */}
      {/* ================================================================= */}
      {room.status === 'board' && (
        <div className="space-y-4">
          <h2 className="font-bold text-base text-slate-200">Выберите тему и номинал вопроса:</h2>
          {groupedBoardByCategory.map(([categoryName, qList]) => (
            <div key={categoryName} className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <div className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-2.5">
                {categoryName}
              </div>
              <div className="space-y-2">
                {qList.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => hostAction('/select-question', 'POST', { question_id: q.id })}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                      q.is_played
                        ? 'bg-slate-950/50 border-slate-800/50 text-slate-500'
                        : 'bg-slate-950 border-slate-800 hover:border-indigo-500 text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg font-mono font-bold text-xs shrink-0 ${
                          q.is_played
                            ? 'bg-slate-800/60 text-slate-500'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {q.points}
                      </span>
                      <span className="text-sm font-medium truncate">{q.title}</span>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-800 shrink-0">
                      {q.is_played ? '✓ Сыгран' : `${q.time_limit_sec}с`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================================================================= */}
      {/* УПРАВЛЕНИЕ АКТИВНЫМ РАУНДОМ (ФАЗЫ 1, 2, 3)                        */}
      {/* ================================================================= */}
      {(room.status === 'presentation' || room.status === 'voting' || room.status === 'answer_reveal') && cq && (
        <div className="space-y-5">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>
                {cq.category ? `${cq.category} • ` : ''}Номинал: {cq.points}
              </span>
              <span>Таймер: {cq.time_limit_sec} сек</span>
            </div>
            <h2 className="font-bold text-lg">{cq.title}</h2>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-400 uppercase">Карточки вопроса (пуск на ТВ):</div>
            {cq.cards.map((card, idx) => {
              const isActive = room.active_card_id === card.id && room.media_command === 'play';
              return (
                <div
                  key={card.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    card.is_correct
                      ? 'bg-emerald-950/25 border-emerald-500/40'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">
                      Карточка #{idx + 1} • {card.card_type.toUpperCase()}
                      {card.is_correct ? ' • (ВЕРНЫЙ)' : ''}
                    </div>
                    <div className="text-sm font-medium truncate">
                      {card.text_content || card.media?.original_name || 'Медиа-карточка'}
                    </div>
                  </div>

                  {card.card_type !== 'text' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => hostAction('/play-card', 'POST', { card_id: card.id, command: 'play' })}
                        className={`p-2.5 rounded-xl text-white cursor-pointer ${
                          isActive ? 'bg-indigo-500' : 'bg-indigo-600 hover:bg-indigo-500'
                        }`}
                        title="Запустить на ТВ"
                      >
                        <Play className="w-4 h-4 fill-current" />
                      </button>
                      <button
                        onClick={() => hostAction('/play-card', 'POST', { card_id: card.id, command: 'stop' })}
                        className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Стоп"
                      >
                        <Square className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {room.status === 'voting' && (
            <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Идёт голосование: {room.timer_remaining_sec}с
                </span>
              </div>
              <div className="space-y-1.5">
                {teams.map((t) => {
                  const ans = teamAnswers?.find((a) => a.team_id === t.id);
                  return (
                    <div key={t.id} className="flex items-center justify-between text-xs py-1">
                      <span>{t.name}</span>
                      <span className={ans ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                        {ans ? 'Ответ зафиксирован ✓' : 'Думают...'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            {room.status === 'presentation' && (
              <button
                onClick={() => hostAction('/start-voting')}
                className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-base cursor-pointer"
              >
                Запустить таймер голосования ({cq.time_limit_sec}с)
              </button>
            )}

            {(room.status === 'presentation' || room.status === 'voting') && (
              <button
                onClick={() => hostAction('/reveal-answer')}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" />
                Показать правильный ответ
              </button>
            )}

            {room.status === 'answer_reveal' && (
              <button
                onClick={() => hostAction('/back-to-board')}
                className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
                Вернуться на табло
              </button>
            )}
          </div>
        </div>
      )}

      {room.status === 'finished' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center">
          <h2 className="text-xl font-bold mb-2">Игра завершена!</h2>
          <p className="text-slate-400 text-sm">Итоговая таблица выведена на экран ТВ.</p>
        </div>
      )}
    </div>
  );
}