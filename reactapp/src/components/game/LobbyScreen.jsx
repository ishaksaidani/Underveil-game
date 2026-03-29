import { useLanguage } from '../../context/LanguageContext';

export default function LobbyScreen({ state, onStart, onLeave, userId }) {
  const { t } = useLanguage();
  const isLeader = state.leaderId === userId;
  const canStart = state.players.length >= 3;

  return (
    <div className="min-h-screen bg-dark-bg flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-lg">
        {/* Room Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-display font-bold text-gradient mb-2">
            {state.roomName}
          </h1>
          <p className="text-gray-400">
            Room ID: <span className="text-white font-mono">{state.roomId}</span>
          </p>
          <div className="flex items-center justify-center gap-3 mt-3">
            <span className="badge badge-town capitalize">{state.theme}</span>
            <span className="text-sm text-gray-400">
              {state.players.length}/{state.maxPlayers} {t('home.players')}
            </span>
          </div>
        </div>

        {/* Players List */}
        <div className="card mb-6">
          <h2 className="text-lg font-semibold mb-4">{t('home.players')}</h2>
          <div className="space-y-2">
            {state.players.map((player) => (
              <div
                key={player.userId}
                className="flex items-center gap-3 p-3 rounded-lg bg-dark-bg"
              >
                <div className="w-10 h-10 rounded-full bg-primary-600/30 flex items-center justify-center text-sm font-bold text-primary-400">
                  {player.name?.[0] || '?'}
                </div>
                <div className="flex-1">
                  <span className="font-medium">
                    {player.name}
                    {player.isMe && (
                      <span className="text-primary-400 text-sm ml-2">({t('game.you')})</span>
                    )}
                  </span>
                  {player.userId === state.leaderId && (
                    <span className="ml-2 text-xs text-yellow-400">
                      <i className="fa-solid fa-crown mr-1" />
                      Leader
                    </span>
                  )}
                </div>
              </div>
            ))}

            {/* Empty slots */}
            {Array.from({ length: state.maxPlayers - state.players.length }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="flex items-center gap-3 p-3 rounded-lg bg-dark-bg/50 border border-dashed border-dark-border"
              >
                <div className="w-10 h-10 rounded-full bg-dark-border/30 flex items-center justify-center">
                  <i className="fa-solid fa-user-plus text-gray-600 text-sm" />
                </div>
                <span className="text-gray-600 text-sm">{t('game.waiting')}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onLeave} className="btn-ghost flex-1">
            <i className="fa-solid fa-right-from-bracket mr-2" />
            {t('game.leaveRoom')}
          </button>

          {isLeader && (
            <button
              onClick={onStart}
              disabled={!canStart}
              className="btn-primary flex-1"
            >
              <i className="fa-solid fa-play mr-2" />
              {canStart
                ? t('game.startGame')
                : t('game.minPlayers', { min: 3 })}
            </button>
          )}
        </div>

        {!isLeader && (
          <p className="text-center text-sm text-gray-500 mt-4">
            {t('game.waiting')}
          </p>
        )}
      </div>
    </div>
  );
}
