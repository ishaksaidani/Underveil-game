import { useLanguage } from '../../context/LanguageContext';
import rolesData from '../../../roles_data.json';

export default function PlayerCard({ player, isSelected, onSelect, showRole, phase }) {
  const { lang } = useLanguage();

  const role = showRole && player.role ? rolesData.find((r) => r.id === player.role) : null;
  const roleName = role ? (role.name[lang] || role.name.en) : null;

  return (
    <button
      onClick={onSelect}
      disabled={!onSelect}
      className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all text-left ${
        isSelected
          ? 'bg-primary-600/20 border border-primary-500 ring-1 ring-primary-500/50'
          : onSelect
            ? 'bg-dark-card border border-dark-border hover:border-primary-500/30 cursor-pointer'
            : 'bg-dark-card border border-dark-border cursor-default'
      } ${!player.isAlive ? 'opacity-50' : ''}`}
    >
      {/* Avatar */}
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
        style={{
          backgroundColor: role ? `${role.color?.text}20` : '#1e293b',
          color: role ? role.color?.text : '#94a3b8',
        }}
      >
        {role ? (
          <i className={`fa-solid ${role.icon}`} />
        ) : (
          player.name?.[0] || '?'
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={`font-medium text-sm truncate ${!player.isAlive ? 'line-through' : ''}`}>
            {player.name}
            {player.isMe && (
              <span className="text-primary-400 ml-1 text-xs">(You)</span>
            )}
          </span>
        </div>
        {roleName && (
          <span
            className="text-xs"
            style={{ color: role?.color?.text || '#94a3b8' }}
          >
            {roleName}
          </span>
        )}
      </div>

      {/* Status */}
      <div className="flex-shrink-0">
        {!player.isAlive ? (
          <i className="fa-solid fa-skull text-red-500 text-sm" />
        ) : isSelected ? (
          <i className="fa-solid fa-crosshairs text-primary-400 text-sm" />
        ) : null}
      </div>
    </button>
  );
}
