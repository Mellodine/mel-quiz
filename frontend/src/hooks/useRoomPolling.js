import { useEffect, useRef, useState, useCallback } from 'react';

export function useRoomPolling(roomCode, { role = 'player', hostToken = '', playerToken = '' } = {}) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const versionRef = useRef(0);

  const fetchState = useCallback(async (force = false) => {
    if (!roomCode) return;
    try {
      const vParam = force ? 0 : versionRef.current;
      const params = new URLSearchParams({
        role,
        v: String(vParam),
      });

      const headers = {};
      if (hostToken) headers['X-Host-Token'] = hostToken;
      if (playerToken) headers['X-Player-Token'] = playerToken;

      const res = await fetch(`/api/rooms/${roomCode}/state?${params.toString()}`, { headers });
      const data = await res.json();

      if (!res.ok || data.success === false) {
        setError(data.message || 'Ошибка подключения к комнате');
        setLoading(false);
        return;
      }

      setError('');
      if (!data.not_changed && data.room) {
        versionRef.current = data.room.state_version;
        setState(data);
      }
      setLoading(false);
    } catch {
      setError('Потеряна связь с сервером...');
    }
  }, [roomCode, role, hostToken, playerToken]);

  useEffect(() => {
    versionRef.current = 0;
    fetchState(true);
    const interval = setInterval(() => fetchState(false), 1200);
    return () => clearInterval(interval);
  }, [fetchState]);

  const forceRefresh = useCallback(() => {
    versionRef.current = 0;
    return fetchState(true);
  }, [fetchState]);

  return { state, error, loading, forceRefresh };
}