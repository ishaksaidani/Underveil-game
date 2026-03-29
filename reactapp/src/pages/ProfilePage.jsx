import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function ProfilePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    // Stats come from user object (populated via /me endpoint)
    if (user?.stats) {
      setStats(user.stats);
    }
  }, [user]);

  const winRate = stats
    ? stats.games_played > 0
      ? Math.round((stats.wins / stats.games_played) * 100)
      : 0
    : 0;

  const level = stats ? Math.floor(stats.total_xp / 1000) + 1 : 1;
  const xpProgress = stats ? (stats.total_xp % 1000) / 10 : 0;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Profile Header */}
      <div className="card mb-6">
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-3xl font-bold">
            {user?.full_name?.[0] || user?.username?.[0] || '?'}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{user?.full_name}</h1>
            <p className="text-gray-400">@{user?.username}</p>
            <div className="flex items-center gap-3 mt-2">
              <span className="badge badge-town">
                {t('profile.level')} {level}
              </span>
              <span className="text-sm text-gray-400">
                <i className="fa-solid fa-coins text-yellow-500 mr-1" />
                {stats?.coins || 0} {t('store.coins')}
              </span>
            </div>
          </div>
        </div>

        {/* XP Progress Bar */}
        <div className="mt-4">
          <div className="flex justify-between text-xs text-gray-400 mb-1">
            <span>{t('profile.totalXp')}: {stats?.total_xp || 0}</span>
            <span>{t('profile.level')} {level + 1}</span>
          </div>
          <div className="w-full bg-dark-bg rounded-full h-2">
            <div
              className="bg-primary-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${xpProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <h2 className="text-lg font-semibold mb-4">{t('profile.stats')}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label={t('profile.gamesPlayed')}
          value={stats?.games_played || 0}
          icon="fa-gamepad"
          color="text-primary-400"
        />
        <StatCard
          label={t('profile.wins')}
          value={stats?.wins || 0}
          icon="fa-trophy"
          color="text-yellow-400"
        />
        <StatCard
          label={t('profile.losses')}
          value={stats?.losses || 0}
          icon="fa-skull"
          color="text-red-400"
        />
        <StatCard
          label={t('profile.winRate')}
          value={`${winRate}%`}
          icon="fa-chart-line"
          color="text-green-400"
        />
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, color }) {
  return (
    <div className="card text-center">
      <i className={`fa-solid ${icon} text-2xl ${color} mb-2`} />
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-gray-400 mt-1">{label}</div>
    </div>
  );
}
