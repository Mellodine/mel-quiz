import MediaBrowser from '../../components/MediaBrowser';

export default function MediaPage() {
  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Медиатека</h1>
        <p className="text-slate-400 text-sm mt-1">
          Единое хранилище аудиофрагментов, видеороликов и изображений для вопросов и ответов
        </p>
      </div>

      <MediaBrowser />
    </div>
  );
}