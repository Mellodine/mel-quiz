import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Crown, Volume2, VolumeX, Clock, CheckCircle2, Trophy, Sparkles, Users } from 'lucide-react';
import { useRoomPolling } from '../../hooks/useRoomPolling';

export default function TvScreenPage() {
  const { roomCode } = useParams();
  const { state, error, loading } = useRoomPolling(roomCode, { role: 'tv' });

  // Синхронизированный аудиоплеер ТВ
  const audioRef = useRef(new Audio());
  const lastCmdTsRef = useRef(0);
  const segmentTimerRef = useRef(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const playUrl = `${window.location.origin}/play/${roomCode?.toUpperCase()}`;

  const stopTvAudio = () => {
    if (segmentTimerRef.current) {
      clearInterval(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    audioRef.current.pause();
    setIsPlayingAudio(false);
  };

  // Ручная разблокировка звука по клику на экран ТВ
  const unlockAudio = () => {
    const audio = audioRef.current;
    audio
      .play()
      .then(() => {
        setAudioBlocked(false);
        if (!isPlayingAudio) {
          audio.pause();
        }
      })
      .catch(() => {
        setAudioBlocked(false);
      });
  };

  // Реагируем на команды воспроизведения от пульта ведущего
  useEffect(() => {
    if (!state?.room) return;
    const { status, active_card_id, media_command, media_command_ts } = state.room;
    const cq = state.current_question;

    if (media_command === 'stop' || status === 'board' || status === 'lobby' || status === 'finished') {
      stopTvAudio();
      return;
    }

    if (media_command_ts && media_command_ts !== lastCmdTsRef.current) {
      lastCmdTsRef.current = media_command_ts;

      if (media_command === 'pause') {
        audioRef.current.pause();
        setIsPlayingAudio(false);
        return;
      }

      if (media_command === 'play') {
        let targetMedia = null;
        let startSec = 0;
        let endSec = null;

        if (status === 'answer_reveal' && cq?.answer?.type === 'audio' && cq.answer.media) {
          targetMedia = cq.answer.media;
          startSec = cq.answer.start_sec || 0;
          endSec = cq.answer.end_sec;
        } else if (active_card_id && cq?.cards) {
          const card = cq.cards.find((c) => c.id === active_card_id);
          if (card?.card_type === 'audio' && card.media) {
            targetMedia = card.media;
            startSec = card.start_sec || 0;
            endSec = card.end_sec;
          }
        }

        if (targetMedia) {
          stopTvAudio();
          const audio = audioRef.current;
          audio.src = targetMedia.url;
          audio.currentTime = startSec;
          audio
            .play()
            .then(() => {
              setIsPlayingAudio(true);
              setAudioBlocked(false);
            })
            .catch(() => {
              setIsPlayingAudio(false);
              setAudioBlocked(true);
            });

          segmentTimerRef.current = setInterval(() => {
            if (audio.ended || (endSec !== null && endSec > startSec && audio.currentTime >= endSec)) {
              stopTvAudio();
            }
          }, 100);
        }
      }
    }
  }, [state]);

  useEffect(() => () => stopTvAudio(), []);

  // Группировка табло по номиналам
  const groupedBoard = useMemo(() => {
    if (!state?.board_questions) return [];
    const map = new Map();
    state.board_questions.forEach((q) => {
      if (!map.has(q.points)) map.set(q.points, []);
      map.get(q.points).push(q);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [state?.board_questions]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-xl">
        Подключение экрана ТВ...
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-red-400 text-xl">
        {error || 'Комната не найдена'}
      </div>
    );
  }

  const { room, teams, current_question: cq, team_answers: teamAnswers, leaderboard } = state;

  return (
    <div
      onClick={audioBlocked ? unlockAudio : undefined}
      className="min-h-screen bg-slate-950 text-white flex flex-col select-none overflow-hidden relative"
    >
      {/* Баннер разблокировки звука, если браузер заблокировал Autoplay */}
      {audioBlocked && (
        <button
          onClick={unlockAudio}
          className="fixed bottom-6 right-6 z-50 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce cursor-pointer"
        >
          <VolumeX className="w-6 h-6" />
          <span>Нажмите здесь, чтобы включить звук на экране ТВ</span>
        </button>
      )}

      {/* Верхняя панель со счётом команд (всегда видна кроме лобби) */}
      {room.status !== 'lobby' && (
        <header className="px-8 py-4 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <Sparkles className="w-6 h-6 text-indigo-400" />
            <span className="font-bold text-lg tracking-wide">{room.project_title}</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-slate-800 text-slate-400 font-mono text-sm">
              #{room.room_code}
            </span>
          </div>

          <div className="flex items-center gap-4 overflow-x-auto">
            {teams.map((t) => {
              const answered = teamAnswers?.some((a) => a.team_id === t.id);
              return (
                <div
                  key={t.id}
                  className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3"
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.color || '#6366F1' }} />
                  <span className="font-semibold text-sm">{t.name}</span>
                  <span className="font-mono font-bold text-lg text-indigo-400">{t.score}</span>
                  {room.status === 'voting' && answered && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
              );
            })}
          </div>
        </header>
      )}

      {/* ================================================================= */}
      {/* 1. ЛОББИ: QR-КОД И СБОР КОМАНД                                    */}
      {/* ================================================================= */}
      {room.status === 'lobby' && (
        <div className="flex-1 p-10 grid grid-cols-12 gap-10 items-center max-w-7xl mx-auto w-full">
          {/* Левая часть: QR-код */}
          <div className="col-span-5 bg-slate-900 border border-slate-800 rounded-3xl p-8 flex flex-col items-center text-center shadow-2xl">
            <span className="px-3 py-1 rounded-full bg-indigo-600/20 text-indigo-400 text-xs font-semibold uppercase tracking-wider mb-3">
              Подключайтесь с телефона
            </span>
            <h1 className="text-3xl font-extrabold mb-6">{room.project_title}</h1>

            <div className="bg-white p-5 rounded-3xl shadow-xl mb-6">
              <QRCodeSVG value={playUrl} size={240} />
            </div>

            <div className="text-slate-400 text-sm mb-1">Код комнаты</div>
            <div className="text-5xl font-black font-mono tracking-widest text-indigo-400 mb-3">
              {room.room_code}
            </div>
            <div className="text-xs text-slate-500 break-all">{playUrl}</div>
          </div>

          {/* Правая часть: Команды и участники */}
          <div className="col-span-7 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold flex items-center gap-2.5">
                <Users className="w-6 h-6 text-indigo-400" />
                Команды в игре ({teams.length})
              </h2>
              <span className="text-sm text-slate-400">Ожидаем старт от ведущего...</span>
            </div>

            {teams.length === 0 ? (
              <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-12 text-center text-slate-400 text-lg">
                Ведущий сейчас создаст команды на своём пульте...
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                {teams.map((team) => (
                  <div
                    key={team.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
                    style={{ borderTopWidth: 4, borderTopColor: team.color || '#6366F1' }}
                  >
                    <div className="font-bold text-xl mb-3">{team.name}</div>
                    {team.players.length === 0 ? (
                      <div className="text-sm text-slate-500">Пока никого...</div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {team.players.map((p) => {
                          const isCap = team.captain_player_id === p.id;
                          return (
                            <div
                              key={p.id}
                              className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-full text-sm"
                            >
                              {p.avatar_url && (
                                <img src={p.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                              )}
                              <span>{p.name}</span>
                              {isCap && <Crown className="w-4 h-4 text-amber-400" />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. ИГРОВОЕ ТАБЛО («СВОЯ ИГРА»)                                    */}
      {/* ================================================================= */}
      {room.status === 'board' && (
        <div className="flex-1 p-10 max-w-6xl mx-auto w-full flex flex-col justify-center">
          <h2 className="text-center text-3xl font-extrabold mb-8 text-slate-200">
            Выберите номинал вопроса
          </h2>

          <div className="space-y-4">
            {groupedBoard.map(([points, qList]) => (
              <div key={points} className="grid grid-cols-12 gap-4 items-stretch">
                <div className="col-span-3 bg-indigo-600 rounded-2xl flex items-center justify-center font-black text-3xl shadow-lg shadow-indigo-600/20 py-6">
                  {points}
                </div>

                <div className="col-span-9 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {qList.map((q, idx) => (
                    <div
                      key={q.id}
                      className={`rounded-2xl flex items-center justify-center font-bold text-2xl py-6 border transition ${
                        q.is_played
                          ? 'bg-slate-900/30 border-slate-800/40 text-slate-700'
                          : 'bg-slate-900 border-slate-700 text-indigo-300 shadow-md'
                      }`}
                    >
                      {q.is_played ? '✓' : `#${idx + 1}`}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. ПРЕЗЕНТАЦИЯ, ГОЛОСОВАНИЕ И ПОКАЗ ОТВЕТА                        */}
      {/* ================================================================= */}
      {(room.status === 'presentation' || room.status === 'voting' || room.status === 'answer_reveal') && cq && (
        <div className="flex-1 p-8 max-w-6xl mx-auto w-full flex flex-col justify-between">
          {/* Заголовок вопроса + Таймер */}
          <div className="flex items-center justify-between gap-6 mb-6">
            <div>
              <span className="px-3 py-1 rounded-xl bg-indigo-600 text-sm font-bold mr-3">
                {cq.points} баллов
              </span>
              <span className="text-sm text-slate-400 uppercase tracking-wider">
                {room.status === 'presentation' && 'Слушаем и смотрим вопрос'}
                {room.status === 'voting' && 'Обсуждение и голосование команд!'}
                {room.status === 'answer_reveal' && 'Правильный ответ'}
              </span>
              <h1 className="text-3xl font-extrabold mt-2">{cq.title}</h1>
            </div>

            {room.status === 'voting' && (
              <div className="bg-slate-900 border-2 border-amber-500/50 rounded-2xl px-6 py-4 flex items-center gap-3 shrink-0">
                <Clock className="w-8 h-8 text-amber-400 animate-pulse" />
                <div className="text-4xl font-black font-mono text-amber-400">
                  {room.timer_remaining_sec ?? cq.time_limit_sec}с
                </div>
              </div>
            )}
          </div>

          {/* Карточки вопроса */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 my-auto">
            {cq.cards.map((card, idx) => {
              const isActive = room.active_card_id === card.id && room.media_command === 'play';
              const isCorrect = room.status === 'answer_reveal' && card.is_correct === 1;

              return (
                <div
                  key={card.id}
                  className={`rounded-2xl p-5 border-2 transition flex items-center gap-4 ${
                    isCorrect
                      ? 'bg-emerald-950/50 border-emerald-500 shadow-lg shadow-emerald-500/20'
                      : isActive
                      ? 'bg-indigo-950/60 border-indigo-500 shadow-lg shadow-indigo-500/20'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center font-bold text-lg shrink-0">
                    {idx + 1}
                  </div>

                  <div className="flex-1 min-w-0">
                    {card.card_type === 'image' && card.media && (
                      <img
                        src={card.media.url}
                        alt=""
                        className="max-h-48 rounded-xl object-contain mb-2 bg-black"
                      />
                    )}

                    {card.card_type === 'video' && card.media && isActive && (
                      <video
                        src={card.media.url}
                        autoPlay
                        controls
                        className="max-h-56 rounded-xl mb-2 bg-black w-full"
                      />
                    )}

                    {card.card_type === 'audio' && (
                      <div className="flex items-center gap-2 text-indigo-400 text-sm font-medium mb-1">
                        <Volume2 className={`w-5 h-5 ${isActive && isPlayingAudio ? 'animate-bounce' : ''}`} />
                        <span>{isActive && isPlayingAudio ? 'Играет аудиофрагмент...' : 'Аудиофрагмент'}</span>
                      </div>
                    )}

                    {card.text_content && (
                      <div className="text-xl font-semibold text-white break-words">
                        {card.text_content}
                      </div>
                    )}
                  </div>

                  {isCorrect && <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />}
                </div>
              );
            })}
          </div>

          {/* Мультимедийный блок правильного ответа (Фаза 3) */}
          {room.status === 'answer_reveal' && cq.answer && (
            <div className="mt-6 bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-6 flex items-center gap-6">
              {cq.answer.type === 'image' && cq.answer.media && (
                <img src={cq.answer.media.url} alt="" className="h-28 rounded-xl object-cover" />
              )}
              {cq.answer.type === 'video' && cq.answer.media && (
                <video src={cq.answer.media.url} autoPlay controls className="h-36 rounded-xl bg-black" />
              )}
              <div>
                <div className="text-xs uppercase tracking-wider text-emerald-400 font-bold mb-1">
                  Разбор ответа
                </div>
                <div className="text-2xl font-bold text-white">
                  {cq.answer.text || 'Правильный вариант подсвечен зелёным'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. ФИНАЛ ИГРЫ: РЕЙТИНГ КОМАНД И СТАТИСТИКА ИГРОКОВ                */}
      {/* ================================================================= */}
      {room.status === 'finished' && leaderboard && (
        <div className="flex-1 p-10 max-w-6xl mx-auto w-full grid grid-cols-12 gap-8 items-start">
          {/* Рейтинг команд */}
          <div className="col-span-6 bg-slate-900 border border-slate-800 rounded-3xl p-6">
            <h2 className="text-2xl font-extrabold flex items-center gap-2.5 mb-5">
              <Trophy className="w-7 h-7 text-amber-400" />
              Итоги команд
            </h2>
            <div className="space-y-3">
              {leaderboard.teams.map((t, idx) => (
                <div
                  key={t.id}
                  className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-indigo-600/20 text-indigo-400 font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-lg">{t.name}</span>
                  </div>
                  <span className="font-mono font-black text-2xl text-emerald-400">{t.score}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Личная статистика игроков */}
          <div className="col-span-6 bg-slate-900 border border-slate-800 rounded-3xl p-6">
            <h2 className="text-2xl font-extrabold mb-5">Лучшие игроки (личные подсказки)</h2>
            {leaderboard.players.length === 0 ? (
              <p className="text-slate-400 text-sm">Игроки не подключались с телефонов</p>
            ) : (
              <div className="space-y-2.5">
                {leaderboard.players.map((p, idx) => (
                  <div
                    key={p.player_id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500 font-bold w-5">{idx + 1}.</span>
                      {p.avatar_url && (
                        <img src={p.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                      )}
                      <span className="font-semibold">{p.name}</span>
                    </div>
                    <div className="text-sm text-slate-300">
                      <span className="text-emerald-400 font-bold">{p.correct_votes}</span> из {p.total_votes} ({p.accuracy}%)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}