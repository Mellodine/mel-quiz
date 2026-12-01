import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Eye, EyeOff, Image as ImageIcon, Loader2 } from 'lucide-react';
import { apiRequest } from '../../api/client';

export default function AvatarsPage() {
  const [avatars, setAvatars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const loadAvatars = async () => {
    try {
      const res = await apiRequest('/api/admin/avatars');
      setAvatars(res.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAvatars();
  }, []);

  const handleFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setUploading(true);

    const formData = new FormData();
    Array.from(fileList).forEach((file) => {
      formData.append('files[]', file);
    });

    try {
      const res = await apiRequest('/api/admin/avatars', {
        method: 'POST',
        body: formData,
      });
      if (res.errors?.length) {
        setError(res.errors.join(', '));
      }
      await loadAvatars();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleToggle = async (id) => {
    try {
      await apiRequest(`/api/admin/avatars/${id}/toggle`, { method: 'PUT' });
      setAvatars((prev) =>
        prev.map((a) => (a.id === id ? { ...a, is_active: a.is_active ? 0 : 1 } : a))
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить этот аватар?')) return;
    try {
      await apiRequest(`/api/admin/avatars/${id}`, { method: 'DELETE' });
      setAvatars((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Галерея аватаров</h1>
          <p className="text-slate-400 text-sm mt-1">
            Персонажи, которых игроки выбирают при входе в комнату по QR-коду
          </p>
        </div>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition cursor-pointer"
        >
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {uploading ? 'Загрузка...' : 'Загрузить аватары'}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {/* Зона Drag & Drop */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`mb-6 border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer ${
          dragOver
            ? 'border-indigo-500 bg-indigo-500/10'
            : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
        }`}
      >
        <ImageIcon className="w-8 h-8 text-slate-500 mx-auto mb-2" />
        <p className="text-sm text-slate-300 font-medium">
          Перетащите изображения сюда или нажмите для выбора файлов
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Поддерживаются JPEG, PNG, WebP, GIF (можно выбрать сразу пачку файлов)
        </p>
      </div>

      {error && (
        <div className="mb-6 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-slate-400 text-center py-12">Загрузка аватаров...</div>
      ) : avatars.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-400">Аватаров пока нет. Загрузите первые картинки выше!</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {avatars.map((avatar) => (
            <div
              key={avatar.id}
              className={`group relative bg-slate-900 border rounded-2xl p-3 flex flex-col items-center transition ${
                avatar.is_active
                  ? 'border-slate-800 hover:border-slate-700'
                  : 'border-slate-800/50 opacity-50'
              }`}
            >
              <div className="w-24 h-24 rounded-full overflow-hidden bg-slate-950 border border-slate-800 mb-3 flex items-center justify-center">
                <img
                  src={avatar.url}
                  alt={avatar.title || 'Avatar'}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="text-xs text-slate-300 font-medium truncate w-full text-center mb-3">
                {avatar.title || `Аватар #${avatar.id}`}
              </div>

              <div className="flex items-center gap-1.5 w-full">
                <button
                  onClick={() => handleToggle(avatar.id)}
                  title={avatar.is_active ? 'Скрыть от игроков' : 'Показать игрокам'}
                  className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
                >
                  {avatar.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => handleDelete(avatar.id)}
                  title="Удалить"
                  className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-400 flex items-center justify-center transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}