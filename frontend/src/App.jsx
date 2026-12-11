import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/admin/LoginPage';
import AdminLayout from './components/AdminLayout';
import AvatarsPage from './pages/admin/AvatarsPage';
import MediaPage from './pages/admin/MediaPage';
import ProjectsPage from './pages/admin/ProjectsPage';
import ProjectEditorPage from './pages/admin/ProjectEditorPage';
import TvScreenPage from './pages/game/TvScreenPage';
import HostPanelPage from './pages/game/HostPanelPage';
import PlayerGamePage from './pages/game/PlayerGamePage';
import DesignPage from './pages/admin/DesignPage';

function Placeholder({ title }) {
  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-2">{title}</h1>
      <p className="text-slate-400">Раздел в разработке...</p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin/projects" replace />} />
        <Route path="/admin/login" element={<LoginPage />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/projects" replace />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectEditorPage />} />
          <Route path="media" element={<MediaPage />} />
          <Route path="avatars" element={<AvatarsPage />} />
          <Route path="design" element={<DesignPage />} />
        </Route>

        {/* Игровые экраны */}
        <Route path="/tv/:roomCode" element={<TvScreenPage />} />
        <Route path="/host/:roomCode" element={<HostPanelPage />} />
        <Route path="/play/:roomCode" element={<PlayerGamePage />} />
        
      </Routes>
    </BrowserRouter>
  );
}