import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { gameAPI } from '../services/api';

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    theme: 'mafia',
    maxPlayers: 8,
    isPrivate: false,
  });
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchRooms = useCallback(async () => {
    try {
      const data = await gameAPI.listRooms();
      setRooms(Array.isArray(data) ? data : []);
    } catch {
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
    const interval = setInterval(fetchRooms, 5000);
    return () => clearInterval(interval);
  }, [fetchRooms]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);

    try {
      const data = await gameAPI.createRoom(createForm);
      if (data.roomId) {
        navigate(`/game/${data.roomId}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (roomId) => {
    try {
      await gameAPI.joinRoom(roomId);
      navigate(`/game/${roomId}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Welcome Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold mb-2">
          {t('home.welcome')}, <span className="text-gradient">{user?.full_name?.split(' ')[0] || user?.username}</span>
        </h1>
        <p className="text-gray-400">{t('app.tagline')}</p>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 mb-8">
        <button onClick={() => setShowCreate(true)} className="btn-primary">
          <i className="fa-solid fa-plus mr-2" />
          {t('home.createRoom')}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
          <button onClick={() => setError('')} className="ml-2 text-red-300">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="card w-full max-w-md mx-4 animate-scale-in">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold">{t('home.createRoom')}</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="text-gray-400 hover:text-white"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  {t('home.roomName')}
                </label>
                <input
                  type="text"
                  className="input"
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                  maxLength={50}
                  placeholder="My Room"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  {t('home.theme')}
                </label>
                <select
                  className="input"
                  value={createForm.theme}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, theme: e.target.value }))
                  }
                >
                  <option value="mafia">Mafia</option>
                  <option value="chrono">Chrono</option>
                  <option value="space">Space</option>
                  <option value="fantasy">Fantasy</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  {t('home.maxPlayers')}: {createForm.maxPlayers}
                </label>
                <input
                  type="range"
                  min="3"
                  max="20"
                  className="w-full"
                  value={createForm.maxPlayers}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      maxPlayers: parseInt(e.target.value),
                    }))
                  }
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={createForm.isPrivate}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      isPrivate: e.target.checked,
                    }))
                  }
                  className="rounded border-dark-border"
                />
                {t('home.private')}
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-ghost flex-1"
                >
                  {t('common.cancel')}
                </button>
                <button type="submit" disabled={creating} className="btn-primary flex-1">
                  {creating ? (
                    <i className="fa-solid fa-spinner fa-spin" />
                  ) : (
                    t('home.create')
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Room List */}
      <div>
        <h2 className="text-lg font-semibold mb-4">{t('home.publicRooms')}</h2>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary-500" />
          </div>
        ) : rooms.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <i className="fa-solid fa-door-open text-4xl mb-4" />
            <p>{t('home.noRooms')}</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {rooms.map((room) => (
              <div
                key={room.id}
                className="card flex items-center justify-between hover:border-primary-500/30 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary-600/20 flex items-center justify-center">
                    <i className="fa-solid fa-door-closed text-primary-400 text-lg" />
                  </div>
                  <div>
                    <h3 className="font-medium">{room.name}</h3>
                    <div className="flex items-center gap-3 text-sm text-gray-400">
                      <span className="capitalize">{room.theme}</span>
                      <span>
                        {room.player_count}/{room.max_players} {t('home.players')}
                      </span>
                      <span
                        className={`badge ${
                          room.status === 'waiting' ? 'badge-town' : 'badge-mafia'
                        }`}
                      >
                        {room.status === 'waiting'
                          ? t('home.waiting')
                          : t('home.playing')}
                      </span>
                    </div>
                  </div>
                </div>

                {room.status === 'waiting' && (
                  <button
                    onClick={() => handleJoin(room.id)}
                    className="btn-primary text-sm"
                  >
                    {t('home.join')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
