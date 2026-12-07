import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Crown, Volume2, VolumeX, Clock, CheckCircle2, XCircle, MinusCircle, Trophy, Sparkles, Users } from 'lucide-react';
import { useRoomPolling } from '../../hooks/useRoomPolling';

function formatTrackTitle(rawName) {
  if (!rawName) return '';
  return rawName.replace(/\.(mp3|wav|ogg|m4a|flac|aac)$/i, '');
}

export default function TvScreenPage() {
  const { roomCode } = useParams();
  const { state, error, loading } = useRoomPolling(roomCode, { role: 'tv' });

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

        if (status === 'answer_reveal' && cq?.answer) {
          if (cq.answer.audio) {
            targetMedia = cq.answer.audio;
            startSec = cq.answer.audio_start_sec || 0;
            endSec = cq.answer.audio_end_sec;
          } else if (cq.answer.type === 'audio' && cq.answer.media) {
            targetMedia = cq.answer.media;
            startSec = cq.answer.start_sec || 0;
            endSec = cq.answer.end_sec;
          } else {
            const correctAudioCard = cq.cards?.find(
              (c) => c.is_correct === 1 && c.card_type === 'audio' && c.media
            );
            if (correctAudioCard) {
              targetMedia = correctAudioCard.media;
              startSec = correctAudioCard.start_sec || 0;
              endSec = correctAudioCard.end_sec;
            }
          }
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

  const isQuestionStage =
    (room.status === 'presentation' || room.status === 'voting' || room.status === 'answer_reveal') && cq;

  const isFreeText = cq?.question_type === 'free_text';

  const customScreenStyle = isQuestionStage
    ? {
        backgroundColor: cq.bg_color || undefined,
        backgroundImage: cq.bg_image?.url
          ? `linear-gradient(rgba(2, 6, 23, 0.65), rgba(2, 6, 23, 0.78)), url("${cq.bg_image.url}")`
          : undefined,
        backgroundSize: cq.bg_image?.url ? 'cover' : undefined,
        backgroundPosition: cq.bg_image?.url ? 'center' : undefined,
      }
    : undefined;

  const correctCard = !isFreeText ? cq?.cards?.find((c) => c.is_correct === 1) : null;
  const autoRevealTitle =
    cq?.answer?.text ||
    (cq?.answer?.audio?.original_name ? formatTrackTitle(cq.answer.audio.original_name) : '') ||
    (correctCard?.text_content || '') ||
    (correctCard?.media?.original_name ? formatTrackTitle(correctCard.media.original_name) : '') ||
    'Правильный вариант подсвечен зелёным';

  return (
    <div
      onClick={audioBlocked ? unlockAudio : undefined}
      style={customScreenStyle}
      className="min-h-screen bg-slate-950 text-white flex flex-col select-none overflow-hidden relative transition-colors duration-500"
    >
      {audioBlocked && (
        <button
          onClick={unlockAudio}
          className="fixed bottom-6 right-6 z-50 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce cursor-pointer"
        >
          <VolumeX className="w-6 h-6" />
          <span>Нажмите здесь, чтобы включить звук на экране ТВ</span>
        </button>
      )}

      {room.status !== 'lobby' && (
        <header className="px-8 py-4 bg-slate-900/85 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-6">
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
                  className="px-4 py-2 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center gap-3"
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
      {/* 2. КЛАССИЧЕСКОЕ ТАБЛО «СВОЯ ИГРА» (КАТЕГОРИЯ -> НОМИНАЛЫ)          */}
      {/* ================================================================= */}
      {room.status === 'board' && (
        <div className="flex-1 p-8 max-w-7xl mx-auto w-full flex flex-col justify-center">
          <div className="space-y-3">
            {groupedBoardByCategory.map(([categoryName, qList]) => (
              <div
                key={categoryName}
                className="grid grid-cols-12 gap-3 items-stretch"
              >
                <div className="col-span-4 bg-blue-900/90 border-2 border-blue-500/50 rounded-2xl px-6 py-5 flex items-center justify-center text-center shadow-lg">
                  <span className="font-black text-xl md:text-2xl uppercase tracking-wide text-white leading-tight">
                    {categoryName}
                  </span>
                </div>

                <div
                  className="col-span-8 grid gap-3"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(qList.length, 5)}, minmax(0, 1fr))`,
                  }}
                >
                  {qList.map((q) => (
                    <div
                      key={q.id}
                      className={`rounded-2xl flex items-center justify-center font-black text-2xl md:text-3xl py-5 border-2 transition ${
                        q.is_played
                          ? 'bg-blue-950/30 border-blue-900/30 text-blue-900/40'
                          : 'bg-blue-700 border-blue-400/60 text-amber-300 shadow-lg shadow-blue-900/40'
                      }`}
                    >
                      {q.is_played ? '✓' : q.points}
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
      {isQuestionStage && (
        <div className="flex-1 p-8 max-w-6xl mx-auto w-full flex flex-col justify-between">
          <div className="flex items-center justify-between gap-6 mb-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                {cq.category && (
                  <span className="px-3 py-1 rounded-xl bg-blue-600/80 border border-blue-400/30 text-xs font-bold uppercase tracking-wider">
                    {cq.category}
                  </span>
                )}
                <span className="px-3 py-1 rounded-xl bg-indigo-600 text-sm font-bold">
                  {cq.points} баллов
                </span>
                <span className="text-sm text-slate-300 uppercase tracking-wider ml-1">
                  {room.status === 'presentation' && 'Слушаем и смотрим вопрос'}
                  {room.status === 'voting' && (isFreeText ? 'Команды вписывают ответы!' : 'Обсуждение и голосование команд!')}
                  {room.status === 'answer_reveal' && 'Правильный ответ'}
                </span>
              </div>
              <h1 className="text-3xl font-extrabold mt-2 drop-shadow">{cq.title}</h1>
            </div>

            {room.status === 'voting' && (
              <div className="bg-slate-900/90 border-2 border-amber-500/50 rounded-2xl px-6 py-4 flex items-center gap-3 shrink-0">
                <Clock className="w-8 h-8 text-amber-400 animate-pulse" />
                <div className="text-4xl font-black font-mono text-amber-400">
                  {room.timer_remaining_sec ?? cq.time_limit_sec}с
                </div>
              </div>
            )}
          </div>

          {/* Если вопрос со свободным ответом — выводим стимульный контент крупно по центру без 4 вариантов */}
          {isFreeText ? (
            cq.cards?.length > 0 && (
              <div className="my-auto flex flex-col items-center justify-center gap-5">
                {cq.cards.map((card) => {
                  const isReveal = room.status === 'answer_reveal';
                  const isActive = !isReveal && room.active_card_id === card.id && room.media_command === 'play';

                  const customCardStyle =
                    !isActive && cq.card_color
                      ? { backgroundColor: cq.card_color, borderColor: 'rgba(255,255,255,0.12)' }
                      : undefined;

                  return (
                    <div
                      key={card.id}
                      style={customCardStyle}
                      className={`w-full max-w-3xl rounded-3xl p-8 border-2 transition flex flex-col items-center justify-center text-center ${
                        isActive
                          ? 'bg-indigo-950/80 border-indigo-500 shadow-2xl shadow-indigo-500/20'
                          : 'bg-slate-900/90 border-slate-800'
                      }`}
                    >
                      {card.card_type === 'image' && card.media && (
                        <img
                          src={card.media.url}
                          alt=""
                          className="max-h-80 rounded-2xl object-contain mb-4 bg-black"
                        />
                      )}

                      {card.card_type === 'video' && card.media && isActive && (
                        <video
                          src={card.media.url}
                          autoPlay
                          controls
                          className="max-h-80 rounded-2xl mb-4 bg-black w-full"
                        />
                      )}

                      {card.card_type === 'audio' && (
                        <div className="flex flex-col items-center gap-3 py-4">
                          <div
                            className={`w-20 h-20 rounded-full flex items-center justify-center ${
                              isActive && isPlayingAudio
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/40'
                                : 'bg-slate-800 text-indigo-400'
                            }`}
                          >
                            <Volume2 className={`w-10 h-10 ${isActive && isPlayingAudio ? 'animate-bounce' : ''}`} />
                          </div>
                          <span className="text-lg font-bold text-indigo-300">
                            {isActive && isPlayingAudio ? 'Играет аудиофрагмент...' : 'Аудиозадание'}
                          </span>
                        </div>
                      )}

                      {card.text_content && (
                        <div className="text-2xl md:text-3xl font-bold text-white break-words">
                          {card.text_content}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Классическая сетка карточек вариантов ответа */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 my-auto">
              {cq.cards.map((card, idx) => {
                const isReveal = room.status === 'answer_reveal';
                const isCorrect = isReveal && card.is_correct === 1;
                const isActive =
                  (!isReveal && room.active_card_id === card.id && room.media_command === 'play') ||
                  (isCorrect && isPlayingAudio);

                const customCardStyle =
                  !isCorrect && !isActive && cq.card_color
                    ? { backgroundColor: cq.card_color, borderColor: 'rgba(255,255,255,0.12)' }
                    : undefined;

                const canShowAudioTitle = isReveal || Boolean(cq.show_audio_titles);
                const audioTrackTitle =
                  canShowAudioTitle && card.card_type === 'audio' && !card.text_content && card.media?.original_name
                    ? formatTrackTitle(card.media.original_name)
                    : '';

                return (
                  <div
                    key={card.id}
                    style={customCardStyle}
                    className={`rounded-2xl p-5 border-2 transition flex items-center gap-4 ${
                      isCorrect
                        ? 'bg-emerald-950/75 border-emerald-500 shadow-lg shadow-emerald-500/20'
                        : isActive
                        ? 'bg-indigo-950/75 border-indigo-500 shadow-lg shadow-indigo-500/20'
                        : 'bg-slate-900/90 border-slate-800'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-black/30 flex items-center justify-center font-bold text-lg shrink-0">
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
                        <div
                          className={`flex items-center gap-2 text-sm font-medium mb-1 ${
                            isCorrect ? 'text-emerald-300' : 'text-indigo-300'
                          }`}
                        >
                          <Volume2 className={`w-5 h-5 ${isActive && isPlayingAudio ? 'animate-bounce' : ''}`} />
                          <span>{isActive && isPlayingAudio ? 'Играет аудиофрагмент...' : 'Аудиофрагмент'}</span>
                        </div>
                      )}

                      {(card.text_content || audioTrackTitle) && (
                        <div className="text-xl font-semibold text-white break-words">
                          {card.text_content || audioTrackTitle}
                        </div>
                      )}
                    </div>

                    {isCorrect && <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* Блок правильного ответа (Фаза 3) + сводка по командам */}
          {room.status === 'answer_reveal' && cq.answer && (
            <div className="mt-6 space-y-4">
              <div className="bg-emerald-950/80 backdrop-blur-md border-2 border-emerald-500/60 rounded-3xl p-6 flex flex-wrap items-center gap-6 shadow-2xl">
                {cq.answer.type === 'image' && cq.answer.media && (
                  <img
                    src={cq.answer.media.url}
                    alt=""
                    className="max-h-44 rounded-2xl object-contain bg-black/40 border border-emerald-500/30"
                  />
                )}

                {cq.answer.type === 'video' && cq.answer.media && (
                  <video
                    src={cq.answer.media.url}
                    autoPlay
                    controls
                    className="max-h-44 rounded-2xl bg-black border border-emerald-500/30"
                  />
                )}

                <div className="flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-emerald-300 font-bold mb-1.5">
                    <span>Правильный ответ</span>
                    {isPlayingAudio && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200">
                        <Volume2 className="w-3.5 h-3.5 animate-bounce" /> Звук
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-extrabold text-white leading-snug">
                    {autoRevealTitle}
                  </div>
                </div>
              </div>

              {/* Сводка результатов по командам (особенно актуально для свободного ответа) */}
              {isFreeText && teams.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {teams.map((t) => {
                    const ans = teamAnswers?.find((a) => a.team_id === t.id);
                    const isReviewed = ans?.is_reviewed === 1;
                    const isCorrect = ans?.is_correct === 1;

                    return (
                      <div
                        key={t.id}
                        className={`rounded-2xl p-4 border-2 flex items-center justify-between gap-3 ${
                          !ans
                            ? 'bg-slate-900/80 border-slate-800 text-slate-400'
                            : !isReviewed
                            ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                            : isCorrect
                            ? 'bg-emerald-950/60 border-emerald-500/60 text-white'
                            : 'bg-red-950/60 border-red-500/60 text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-bold text-sm">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: t.color || '#6366F1' }}
                            />
                            <span className="truncate">{t.name}</span>
                          </div>
                          <div className="text-xs opacity-80 truncate mt-1">
                            {ans ? `«${ans.text_answer}»` : 'Не успели ответить'}
                          </div>
                        </div>

                        <div className="shrink-0 font-mono font-black text-lg flex items-center gap-1.5">
                          {!ans ? (
                            <>
                              <MinusCircle className="w-5 h-5 text-slate-500" />
                              <span className="text-slate-400">0</span>
                            </>
                          ) : !isReviewed ? (
                            <span className="text-xs font-sans font-semibold text-amber-300">Проверка...</span>
                          ) : isCorrect ? (
                            <>
                              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                              <span className="text-emerald-400">+{ans.points_awarded}</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-5 h-5 text-red-400" />
                              <span className="text-red-400">{ans.points_awarded}</span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. ФИНАЛ ИГРЫ: РЕЙТИНГ КОМАНД И СТАТИСТИКА ИГРОКОВ                */}
      {/* ================================================================= */}
      {room.status === 'finished' && leaderboard && (
        <div className="flex-1 p-10 max-w-6xl mx-auto w-full grid grid-cols-12 gap-8 items-start">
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