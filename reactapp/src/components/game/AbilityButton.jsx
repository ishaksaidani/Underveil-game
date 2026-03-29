import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import rolesData from '../../../roles_data.json';

export default function AbilityButton({ roleId, selectedTarget, targetName, onAction }) {
  const { t, lang } = useLanguage();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const role = rolesData.find((r) => r.id === roleId);

  if (!role) return null;

  const roleName = role.name[lang] || role.name.en;
  const abilityText = role.function.effect[lang] || role.function.effect.en;

  // Roles that don't need a target
  const noTargetRoles = ['mafia_013', 'mafia_014', 'mafia_012'];
  const needsTarget = !noTargetRoles.includes(roleId);

  const handleAction = async () => {
    if (needsTarget && !selectedTarget) return;

    setLoading(true);
    try {
      const res = await onAction(selectedTarget);
      if (res && !res.error) {
        setResult(res);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-4">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `${role.color?.text}20` }}
        >
          <i
            className={`fa-solid ${role.icon}`}
            style={{ color: role.color?.text }}
          />
        </div>
        <div>
          <h3 className="font-semibold" style={{ color: role.color?.text }}>
            {roleName}
          </h3>
          <p className="text-xs text-gray-400">{abilityText}</p>
        </div>
      </div>

      {/* Result display */}
      {result && (
        <div className="mb-4 p-3 rounded-lg bg-primary-500/10 border border-primary-500/30">
          <p className="text-sm text-primary-300">
            <i className="fa-solid fa-check-circle mr-2" />
            {result.message}
          </p>
          {result.result && (
            <p className="text-sm mt-1 font-semibold">
              Result: <span className={result.result === 'suspicious' ? 'text-red-400' : 'text-green-400'}>
                {result.result}
              </span>
            </p>
          )}
          {result.spirit && (
            <p className="text-sm mt-1">
              Spirit: {result.spirit.name} ({result.spirit.role})
            </p>
          )}
        </div>
      )}

      {/* Action button */}
      {!result && (
        <button
          onClick={handleAction}
          disabled={loading || (needsTarget && !selectedTarget)}
          className="btn-primary w-full"
          style={{
            backgroundColor: role.color?.text ? `${role.color.text}` : undefined,
          }}
        >
          {loading ? (
            <i className="fa-solid fa-spinner fa-spin" />
          ) : needsTarget ? (
            selectedTarget ? (
              <>
                <i className="fa-solid fa-bolt mr-2" />
                {t('action.useAbility')}: {targetName}
              </>
            ) : (
              t('action.selectTarget')
            )
          ) : (
            <>
              <i className="fa-solid fa-bolt mr-2" />
              {t('action.useAbility')}
            </>
          )}
        </button>
      )}

      {role.type === 'passive' && !result && (
        <p className="text-center text-sm text-gray-500 mt-2">
          <i className="fa-solid fa-info-circle mr-1" />
          {t('action.passive')}
        </p>
      )}
    </div>
  );
}
