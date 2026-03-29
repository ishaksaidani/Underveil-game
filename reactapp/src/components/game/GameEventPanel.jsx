import { useLanguage } from '../../context/LanguageContext';

export default function GameEventPanel({ events }) {
  const { t } = useLanguage();

  const eventIcons = {
    game_started: 'fa-play text-green-400',
    phase_change: 'fa-arrows-rotate text-blue-400',
    new_round: 'fa-forward text-yellow-400',
    vote_elimination: 'fa-skull text-red-400',
    vote_no_elimination: 'fa-shield text-gray-400',
    strike_elimination: 'fa-triangle-exclamation text-orange-400',
    night_kill: 'fa-skull-crossbones text-red-500',
    night_save: 'fa-heart text-green-400',
    veteran_kill: 'fa-shield-halved text-yellow-500',
    guilt_death: 'fa-heart-crack text-purple-400',
    mayor_reveal: 'fa-landmark text-yellow-400',
    player_left: 'fa-right-from-bracket text-gray-400',
    game_over: 'fa-flag-checkered text-primary-400',
    action_result: 'fa-bolt text-purple-400',
    lookout_result: 'fa-eye text-cyan-400',
  };

  const getEventMessage = (event) => {
    const data = event.data || {};

    // Try to use messageKey for i18n
    if (data.messageKey) {
      const msg = t(data.messageKey, data);
      if (msg !== data.messageKey) return msg;
    }

    // Fallback descriptions
    switch (event.type) {
      case 'game_started':
        return t('game.started');
      case 'phase_change':
        return `${t(`phase.${data.from || 'waiting'}`)} → ${t(`phase.${data.to || 'discussion'}`)}`;
      case 'new_round':
        return t('game.newRound', { round: data.round });
      case 'vote_elimination':
        return t('voting.eliminated', { name: data.targetName || 'Someone' });
      case 'vote_no_elimination':
        return t('voting.noElimination');
      case 'strike_elimination':
        return t('voting.strikeElimination');
      case 'night_kill':
        return `${data.targetName || 'Someone'} ${t('night.death.murdered')}`;
      case 'night_save':
        return t('night.save');
      case 'veteran_kill':
        return `${data.targetName || 'Someone'} ${t('night.veteranKill')}`;
      case 'guilt_death':
        return `${data.targetName || 'Someone'} ${t('night.guiltDeath')}`;
      case 'mayor_reveal':
        return `${data.userName || 'Someone'} revealed as Mayor!`;
      case 'player_left':
        return t('game.playerLeft');
      case 'game_over':
        return t(`game.winner.${data.winner || 'civilians'}`);
      default:
        return event.type;
    }
  };

  const sortedEvents = [...(events || [])].reverse();

  return (
    <div className="card flex-1 overflow-y-auto max-h-[400px]">
      <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
        <i className="fa-solid fa-scroll mr-2" />
        Events
      </h3>

      {sortedEvents.length === 0 ? (
        <div className="text-center text-gray-600 text-sm py-8">
          No events yet
        </div>
      ) : (
        <div className="space-y-2">
          {sortedEvents.map((event) => (
            <div
              key={event.id}
              className="flex items-start gap-3 p-2 rounded-lg hover:bg-dark-bg/50 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-dark-bg flex items-center justify-center flex-shrink-0">
                <i
                  className={`fa-solid ${
                    eventIcons[event.type] || 'fa-circle text-gray-500'
                  } text-sm`}
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-200">{getEventMessage(event)}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-gray-600">
                    R{event.round} · {t(`phase.${event.phase || 'waiting'}`)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
