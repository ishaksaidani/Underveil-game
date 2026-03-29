import { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import rolesData from '../../../roles_data.json';

export default function RoleReveal({ roleId }) {
  const { t, lang } = useLanguage();
  const [revealed, setRevealed] = useState(false);

  const role = rolesData.find((r) => r.id === roleId);

  useEffect(() => {
    const timer = setTimeout(() => setRevealed(true), 800);
    return () => clearTimeout(timer);
  }, []);

  if (!role) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-500" />
      </div>
    );
  }

  const roleName = role.name[lang] || role.name.en;
  const roleDesc = role.description[lang] || role.description.en;
  const roleEffect = role.function.effect[lang] || role.function.effect.en;
  const factionName = role.faction.name[lang] || role.faction.name.en;

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4">
      <div
        className={`w-full max-w-sm transition-all duration-1000 ${
          revealed ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
        }`}
      >
        {/* Card */}
        <div
          className="relative rounded-2xl border-2 overflow-hidden"
          style={{
            borderColor: role.color?.text || '#3B82F6',
            backgroundColor: role.color?.background || '#0F172A',
          }}
        >
          {/* Glow effect */}
          <div
            className="absolute inset-0 opacity-20 blur-3xl"
            style={{ backgroundColor: role.color?.text || '#3B82F6' }}
          />

          <div className="relative z-10 p-8 text-center">
            {/* Icon */}
            <div
              className="w-24 h-24 mx-auto rounded-2xl flex items-center justify-center mb-6"
              style={{ backgroundColor: `${role.color?.text}20` }}
            >
              <i
                className={`fa-solid ${role.icon} text-4xl`}
                style={{ color: role.color?.text }}
              />
            </div>

            {/* Title */}
            <h1
              className="text-3xl font-display font-bold mb-2"
              style={{ color: role.color?.text }}
            >
              {roleName}
            </h1>

            {/* Faction badge */}
            <span
              className={`badge mb-4 ${
                role.faction.id === 'imposter'
                  ? 'badge-mafia'
                  : role.faction.id === 'neutral'
                    ? 'badge-neutral'
                    : 'badge-town'
              }`}
            >
              {factionName}
            </span>

            {/* Rarity */}
            <span className="badge ml-2 bg-white/10 text-gray-300 border border-white/20">
              {role.rarity.name[lang] || role.rarity.name.en}
            </span>

            {/* Description */}
            <p className="text-gray-300 text-sm mt-6 leading-relaxed">
              {roleDesc}
            </p>

            {/* Ability */}
            <div className="mt-6 p-4 rounded-xl bg-black/30">
              <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">
                {t('game.yourRole')} — {t('action.useAbility')}
              </div>
              <p className="text-sm text-gray-200">{roleEffect}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
