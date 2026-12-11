import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { FolderKanban, Film, Smile, LogOut, Sparkles, Palette } from 'lucide-react';
import { apiRequest, getToken, removeToken } from '../api/client';

export default function AdminLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }

    apiRequest('/api/admin/me')
      .then((res) => {
        setUser(res.user);
        setChecking(false);
      })
      .catch(() => {
        removeToken();
        navigate('/admin/login');
      });
  }, [navigate]);

  const handleLogout = () => {
    removeToken();
    navigate('/admin/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
        Загрузка панели управления...
      </div>
    );
  }

const navItems = [
    { to: '/admin/projects', label: 'Проекты квизов', icon: FolderKanban },
    { to: '/admin/design', label: 'Оформление экрана', icon: Palette },
    { to: '/admin/media', label: 'Медиатека', icon: Film },
    { to: '/admin/avatars', label: 'Галерея аватаров', icon: Smile },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Сайдбар */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-white leading-tight">Mel Quiz</div>
            <div className="text-xs text-slate-400">CMS Администратора</div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="px-3 py-2 mb-2">
            <div className="text-sm font-medium text-white truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm text-slate-400 hover:text-red-400 hover:bg-slate-800/70 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Выйти
          </button>
        </div>
      </aside>

      {/* Основная рабочая область */}
      <main className="flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}