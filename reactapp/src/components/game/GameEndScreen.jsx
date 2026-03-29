import { useLanguage } from '../../context/LanguageContext';
import rolesData from '../../../roles_data.json';

export default function GameEndScreen({ state, onLeave, userId }) {
  const { t, lang } = useLanguage();

  const myPlayer = state.players.find((p) => p.userId === userId);
  const myRole = myPlayer?.role
    ? rolesData.find((r) => r.id === myPlayer.role)
    : null;

  const imposterRoles = ['mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005'];
  const neutralRoles = ['mafia_015'];

  const getPlayerFaction = (role) => {
    if (imposterRoles.includes(role)) return 'imposters';
    if (neutralRoles.includes(role)) return 'neutral';
    return 'civilians';
  };

  const myFaction = myPlayer?.role ? getPlayerFaction(myPlayer.role) : 'civilians';
  const didWin = myFaction === state.winnerTeam;

  const winnerColors = {
    imposters: 'from-red-900/50 to-dark-bg',
    civilians: 'from-blue-900/50 to-dark-bg',
    neutral: 'from-purple-900/50 to-dark-bg',
  };

  return (
    <div
      className={`min-h-screen bg-gradient-to-b ${
        winnerColors[state.winnerTeam] || winnerColors.civilians
      } flex flex-col items-center justify-center px-4`}
    >
      {/* Result */}
      <div className="text-center mb-8 animate-fade-in">
        <div className="text-6xl mb-4">
          {didWin ? (
            <i className="fa-solid fa-trophy text-yellow-400" />
          ) : (
            <i className="fa-solid fa-skull text-red-400" />
          )}
        </div>
        <h1 className="text-4xl font-display font-bold mb-2">
          {didWin ? t('game.youWin') : t('game.youLose')}
        </h1>
        <p className="text-xl text-gray-300">
          {t(`game.winner.${state.winnerTeam || 'civilians'}`)}
        </p>
      </div>

      {/* My Role */}
      {myRole && (
        <div
          className="card w-full max-w-sm text-center mb-8 animate-slide-up"
          style={{ borderColor: `${myRole.color?.text}30` }}
        >
          <div
            className="w-16 h-16 mx-auto rounded-xl flex items-center justify-center mb-3"
            style={{ backgroundColor: `${myRole.color?.text}20` }}
          >
            <i
              className={`fa-solid ${myRole.icon} text-2xl`}
              style={{ color: myRole.color?.text }}
            />
          </div>
          <h3 className="font-semibold" style={{ color: myRole.color?.text }}>
            {myRole.name[lang] || myRole.name.en}
          </h3>
          <p className="text-sm text-gray-400 mt-1">
            {myRole.faction.name[lang] || myRole.faction.name.en}
          </p>
        </div>
      )}

      {/* All Players */}
      <div className="w-full max-w-lg mb-8">
        <h2 className="text-lg font-semibold text-center mb-4">All Players</h2>
        <div className="grid grid-cols-2 gap-2">
          {state.players.map((player) => {
            const role = player.role
              ? rolesData.find((r) => r.id === player.role)
              : null;
            const faction = player.role ? getPlayerFaction(player.role) : 'civilians';
            const isWinner = faction === state.winnerTeam;

            return (
              <div
                key={player.userId}
                className={`card p-3 flex items-center gap-3 ${
                  !player.isAlive ? 'opacity-50' : ''
                }`}
              >
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm"
                  style={{
                    backgroundColor: role ? `${role.color?.text}20` : '#1e293b',
                    color: role ? role.color?.text : '#94a3b8',
                  }}
                >
                  {role ? (
                    <i className={`fa-solid ${role.icon}`} />
                  ) : (
                    player.name?.[0]
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    {player.name}
                    {player.isMe && <span className="text-primary-400 ml-1">(You)</span>}
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: role?.color?.text || '#6b7280' }}
                  >
                    {role ? (role.name[lang] || role.name.en) : '???'}
                  </div>
                </div>
                <div className="flex-shrink-0">
                  {isWinner ? (
                    <i className="fa-solid fa-crown text-yellow-400 text-xs" />
                  ) : !player.isAlive ? (
                    <i className="fa-solid fa-skull text-red-500 text-xs" />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Leave Button */}
      <button onClick={onLeave} className="btn-primary">
        <i className="fa-solid fa-house mr-2" />
        {t('common.back')}
      </button>
    </div>
  );
}
