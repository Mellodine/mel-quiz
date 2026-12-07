import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Crown, CheckCircle2, Lock, Sparkles, Send } from 'lucide-react';
import { useRoomPolling } from '../../hooks/useRoomPolling';

function formatTrackTitle(rawName) {
  if (!rawName) return '';
  return rawName.replace(/\.(mp3|wav|ogg|m4a|flac|aac)$/i, '');
}

export default function PlayerGamePage() {
  const { roomCode } = useParams();
  const storageKey = `mel_quiz_player_${roomCode?.toUpperCase()}`;

  const [playerToken, setPlayerToken] = useState(() => sessionStorage.getItem(storageKey) || '');
  const [me, setMe] = useState(null);
  const [avatars, setAvatars] = useState([]);

  // Форма входа
  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState('');
  const [avatarId, setAvatarId] = useState(null);
  const [joining, setJoining] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const prevStatusRef = useRef(null);

  const { state, error, loading, forceRefresh } = useRoomPolling(roomCode, {
    role: 'player',
    playerToken,
  });

  // Загружаем галерею аватаров
  useEffect(() => {
    fetch('/api/avatars')
      .then((r) => r.json())
      .then((d) => {
        if (d.items) {
          setAvatars(d.items);
          if (d.items.length > 0) setAvatarId(d.items[0].id);
        }
      })
      .catch(() => {});
  }, []);

  // Проверяем сессию игрока при загрузке или смене токена
  useEffect(() => {
    if (!playerToken) return;

    fetch(`/api/rooms/${roomCode}/me`, {
      headers: { 'X-Player-Token': playerToken },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.player) {
          setMe(d.player);
        } else {
          sessionStorage.removeItem(storageKey);
          setPlayerToken('');
          setMe(null);
        }
      })
      .catch(() => {});
  }, [roomCode, playerToken, storageKey]);

  // Сбрасываем локально выбранную карточку при смене вопроса
  useEffect(() => {
    setSelectedCardId(null);
    setMsg('');
  }, [state?.room?.current_question_id]);

  // Если в админке нажали «Сбросить игру» — очищаем сессию
  useEffect(() => {
    const currentStatus = state?.room?.status;
    if (!currentStatus) return;

    if (prevStatusRef.current && prevStatusRef.current !== 'lobby' && currentStatus === 'lobby' && me) {
      const stillInRoom = state.teams?.some((t) =>
        t.players?.some((p) => p.id === me.id)
      );
      if (!stillInRoom) {
        sessionStorage.removeItem(storageKey);
        setPlayerToken('');
        setMe(null);
      }
    }

    prevStatusRef.current = currentStatus;
  }, [state, me, storageKey]);

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!name.trim() || !teamId) return;
    setJoining(true);
    setMsg('');

    try {
      const currentToken = sessionStorage.getItem(storageKey) || playerToken;
      const res = await fetch(`/api/rooms/${roomCode}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          team_id: Number(teamId),
          avatar_id: avatarId,
          session_token: currentToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Ошибка входа');
      }

      sessionStorage.setItem(storageKey, data.session_token);
      setPlayerToken(data.session_token);
      setMe({ id: data.player_id, team_id: Number(teamId), name: name.trim() });
      await forceRefresh();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setJoining(false);
    }
  };

  const handleVote = async (cardId) => {
    if (state?.room?.timer_remaining_sec === 0) return;
    setSelectedCardId(cardId);
    setMsg('');

    const activeToken = sessionStorage.getItem(storageKey) || playerToken;

    try {
      const res = await fetch(
        `/api/rooms/${roomCode}/vote?session_token=${encodeURIComponent(activeToken)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Player-Token': activeToken,
          },
          body: JSON.stringify({ card_id: cardId, session_token: activeToken }),
        }
      );

      const data = await res.json();
      if (!res.ok || data.success === false) {
        setMsg(data.message || 'Не удалось сохранить голос');
        return;
      }
      await forceRefresh();
    } catch {
      setMsg('Ошибка сети при голосовании');
    }
  };

  const handleCaptainSubmit = async () => {
    if (!selectedCardId || submitting) return;
    setSubmitting(true);
    setMsg('');

    const activeToken = sessionStorage.getItem(storageKey) || playerToken;

    try {
      const res = await fetch(
        `/api/rooms/${roomCode}/submit-answer?session_token=${encodeURIComponent(activeToken)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Player-Token': activeToken,
          },
          body: JSON.stringify({ card_id: selectedCardId, session_token: activeToken }),
        }
      );

      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Ошибка отправки ответа');
      }
      await forceRefresh();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center">Подключение...</div>;
  }

  if (error || !state) {
    return <div className="min-h-screen bg-slate-950 text-red-400 flex items-center justify-center p-4">{error || 'Комната не найдена'}</div>;
  }

  const { room, teams, current_question: cq, votes, team_answers: teamAnswers } = state;

  // 1. ЭКРАН РЕГИСТРАЦИИ В КОМНАТУ
  if (!me) {
    return (
      <div className="min-h-screen bg-slate-950 text-white p-5 max-w-md mx-auto flex flex-col justify-center">
        <div className="text-center mb-6">
          <Sparkles className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
          <h1 className="text-2xl font-extrabold">{room.project_title}</h1>
          <p className="text-slate-400 text-xs mt-1">Комната #{room.room_code}</p>
        </div>

        {msg && <div className="mb-4 p-3 rounded-xl bg-red-500/15 text-red-300 text-xs">{msg}</div>}

        <form onSubmit={handleJoin} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Ваше имя *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Как вас подписать?"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Выберите команду *</label>
            {teams.length === 0 ? (
              <div className="text-xs text-amber-400 bg-amber-500/10 p-3 rounded-xl">
                Ведущий ещё создаёт команды. Подождите пару секунд...
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {teams.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setTeamId(String(t.id))}
                    className={`p-3 rounded-xl border text-left text-sm font-semibold flex items-center justify-between cursor-pointer ${
                      String(t.id) === String(teamId)
                        ? 'bg-indigo-600/20 border-indigo-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span>{t.name}</span>
                    <span className="text-xs text-slate-400">{t.players.length} чел.</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {avatars.length > 0 && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Выберите аватар</label>
              <div className="grid grid-cols-5 gap-2">
                {avatars.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() => setAvatarId(a.id)}
                    className={`p-1 rounded-full border-2 transition cursor-pointer ${
                      avatarId === a.id ? 'border-indigo-500 scale-105' : 'border-transparent opacity-60'
                    }`}
                  >
                    <img src={a.url} alt="" className="w-full aspect-square rounded-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={joining || teams.length === 0}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-sm cursor-pointer"
          >
            {joining ? 'Входим...' : 'Войти в игру'}
          </button>
        </form>
      </div>
    );
  }

  // Находим команду текущего игрока и проверяем, капитан ли он
  const myTeam = teams.find((t) => t.id === me.team_id);
  const isCaptain = myTeam?.captain_player_id === me.id;
  const myTeamAnswer = teamAnswers?.find((a) => a.team_id === me.team_id);
  const teamVotes = votes?.filter((v) => v.team_id === me.team_id) || [];

  const hasImageCards = cq?.cards?.some((c) => c.card_type === 'image' && c.media);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 max-w-md mx-auto flex flex-col">
      {/* Плашка игрока */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 mb-5 flex items-center justify-between">
        <div>
          <div className="font-bold text-sm flex items-center gap-1.5">
            {me.name}
            {isCaptain && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] flex items-center gap-1">
                <Crown className="w-3 h-3" /> Капитан
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400">
            Команда: <span className="text-white font-medium">{myTeam?.name}</span> • {myTeam?.score ?? 0} очков
          </div>
        </div>
      </div>
      {msg && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs">
          {msg}
        </div>
      )}

      {/* Ожидание на табло или в лобби */}
      {(room.status === 'lobby' || room.status === 'board') && (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <Sparkles className="w-10 h-10 text-indigo-400 mb-3 animate-pulse" />
          <h2 className="text-lg font-bold mb-1">Смотрите на экран ТВ</h2>
          <p className="text-xs text-slate-400">
            {room.status === 'lobby'
              ? 'Ждём, пока все подключатся и ведущий запустит игру'
              : 'Ведущий выбирает следующий вопрос на игровом табло'}
          </p>
        </div>
      )}

      {/* Фаза 1: Презентация (кнопки заблокированы) */}
      {room.status === 'presentation' && cq && (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <Lock className="w-10 h-10 text-slate-500 mb-3" />
          <h2 className="text-lg font-bold mb-1">{cq.title}</h2>
          <p className="text-xs text-slate-400">
            Внимание на экран! Ведущий воспроизводит вопрос. Кнопки откроются по таймеру.
          </p>
        </div>
      )}

      {/* Фаза 2: Голосование и ответ капитана */}
      {room.status === 'voting' && cq && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-400 uppercase">Выберите вариант!</span>
            <span className="font-mono font-bold text-amber-400">{room.timer_remaining_sec}с</span>
          </div>

          {myTeamAnswer ? (
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-6 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <div className="font-bold text-base">Ответ команды зафиксирован!</div>
              <p className="text-xs text-slate-400 mt-1">Ждём окончания таймера и проверки ответа</p>
            </div>
          ) : (
            <>
              <div className={hasImageCards ? 'grid grid-cols-2 gap-2.5' : 'space-y-2.5'}>
                {cq.cards.map((card, idx) => {
                  const voters = teamVotes.filter((v) => v.card_id === card.id);
                  const isSelected = selectedCardId === card.id;
                  const isImageCard = card.card_type === 'image' && card.media;

                  let cardLabel = `#${idx + 1}`;
                  if (card.text_content) {
                    cardLabel = `#${idx + 1}. ${card.text_content}`;
                  } else if (!isImageCard) {
                    const mediaTitle = card.card_type === 'audio'
                      ? formatTrackTitle(card.media?.original_name)
                      : card.media?.original_name;
                    cardLabel = `#${idx + 1}. ${mediaTitle || 'Вариант'}`;
                  }

                  return (
                    <button
                      key={card.id}
                      onClick={() => handleVote(card.id)}
                      className={`w-full p-3.5 rounded-2xl border-2 text-left transition cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'bg-indigo-600/25 border-indigo-500'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      {isImageCard && (
                        <div className="w-full aspect-square mb-2.5 rounded-xl overflow-hidden bg-black/50 flex items-center justify-center">
                          <img
                            src={card.media.url}
                            alt=""
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="font-bold text-sm leading-snug">{cardLabel}</span>
                        {voters.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shrink-0">
                            {voters.length} гол.
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Кнопка финальной фиксации только для Капитана */}
              {isCaptain ? (
                <button
                  onClick={handleCaptainSubmit}
                  disabled={!selectedCardId || submitting || room.timer_remaining_sec === 0}
                  className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 font-bold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Фиксируем ответ...' : 'Зафиксировать ответ команды'}
                </button>
              ) : (
                <p className="text-center text-xs text-slate-400">
                  Ваш голос виден капитану команды — итоговый ответ фиксирует капитан!
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Фаза 3: Показ ответа */}
      {room.status === 'answer_reveal' && (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-2" />
          <h2 className="text-lg font-bold">Смотрите правильный ответ на ТВ!</h2>
          {myTeamAnswer ? (
            <p className={`text-sm font-bold mt-2 ${myTeamAnswer.is_correct ? 'text-emerald-400' : 'text-red-400'}`}>
              {myTeamAnswer.is_correct
                ? `Верно! +${myTeamAnswer.points_awarded} баллов в копилку команды`
                : `В этот раз мимо (${myTeamAnswer.points_awarded} баллов)`}
            </p>
          ) : (
            <p className="text-xs text-slate-400 mt-2">
              Команда не дала ответ (0 баллов)
            </p>
          )}
        </div>
      )}

      {/* Финал */}
      {room.status === 'finished' && (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-slate-900/50 border border-slate-800 rounded-3xl">
          <h2 className="text-xl font-extrabold mb-2">Игра окончена!</h2>
          <p className="text-xs text-slate-400">Итоговый рейтинг команд и ваша статистика уже на экране ТВ.</p>
        </div>
      )}
    </div>
  );
}