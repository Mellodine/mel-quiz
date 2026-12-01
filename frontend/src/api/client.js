const TOKEN_KEY = 'mel_quiz_admin_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const removeToken = () => localStorage.removeItem(TOKEN_KEY);

export async function apiRequest(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
  };

  // Не ставим Content-Type для FormData (при загрузке файлов браузер поставит сам с boundary)
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({
    success: false,
    message: 'Ошибка разбора ответа сервера',
  }));

  if (!response.ok || data.success === false) {
    if (response.status === 401 && !url.includes('/login')) {
      removeToken();
      window.location.href = '/admin/login';
    }
    throw new Error(data.message || `Ошибка сервера (${response.status})`);
  }

  return data;
}