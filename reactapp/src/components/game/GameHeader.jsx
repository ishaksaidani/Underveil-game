import { useLanguage } from '../../context/LanguageContext';

export default function GameHeader({ state }) {
  const { t } = useLanguage();

  const phaseColors = {
    role_reveal: 'from-purple-600 to-purple-800',
    discussion: 'from-blue-600 to-blue-800',
    action: 'from-indigo-600 to-indigo-800',
    voting: 'from-yellow-600 to-yellow-800',
    results: 'from-green-600 to-green-800',
    finished: 'from-gray-600 to-gray-800',
  };

  const phaseIcons = {
    role_reveal: 'fa-mask',
    discussion: 'fa-comments',
    action: 'fa-moon',
    voting: 'fa-check-to-slot',
    results: 'fa-scroll',
    finished: 'fa-flag-checkered',
  };

  const formatTime = (seconds) => {
    if (seconds === null || seconds === undefined) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const alivePlayers = state.players.filter((p) => p.isAlive).length;
  const totalPlayers = state.players.length;

  return (
    <div
      className={`bg-gradient-to-r ${
        phaseColors[state.phase] || phaseColors.discussion
      } px-4 py-3`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Left: Phase Info */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
            <i
              className={`fa-solid ${
                phaseIcons[state.phase] || 'fa-circle'
              } text-white text-lg`}
            />
          </div>
          <div>
            <div className="text-white font-semibold">
              {t(`phase.${state.phase}`)}
            </div>
            <div className="text-white/60 text-xs">
              {t('game.round')} {state.round}
            </div>
          </div>
        </div>

        {/* Center: Timer */}
        <div className="text-center">
          <div className="text-2xl font-mono font-bold text-white">
            {formatTime(state.timeRemaining)}
          </div>
          <div className="text-white/50 text-xs">{t('voting.timeLeft')}</div>
        </div>

        {/* Right: Players */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-white text-sm font-medium">
              {alivePlayers}/{totalPlayers}
            </div>
            <div className="text-white/50 text-xs">{t('game.alive')}</div>
          </div>
          <div className="flex -space-x-2">
            {state.players
              .filter((p) => p.isAlive)
              .slice(0, 5)
              .map((p) => (
                <div
                  key={p.userId}
                  className="w-8 h-8 rounded-full bg-white/20 border-2 border-white/30 flex items-center justify-center text-xs font-bold text-white"
                  title={p.name}
                >
                  {p.name?.[0]}
                </div>
              ))}
            {alivePlayers > 5 && (
              <div className="w-8 h-8 rounded-full bg-white/10 border-2 border-white/20 flex items-center justify-center text-xs text-white/60">
                +{alivePlayers - 5}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
