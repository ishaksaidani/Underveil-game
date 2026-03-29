import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import rolesData from '../../roles_data.json';

export default function HowToPlayPage() {
  const { t, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState('overview');

  const phases = [
    {
      name: t('phase.role_reveal'),
      icon: 'fa-mask',
      desc: 'Each player is secretly assigned a role. Only you know your identity.',
      color: 'text-purple-400',
    },
    {
      name: t('phase.discussion'),
      icon: 'fa-comments',
      desc: 'Players discuss who they think the imposters are. Share information, bluff, and strategize.',
      color: 'text-blue-400',
    },
    {
      name: t('phase.action'),
      icon: 'fa-moon',
      desc: 'Night falls. Players with active abilities select their targets in secret.',
      color: 'text-indigo-400',
    },
    {
      name: t('phase.voting'),
      icon: 'fa-check-to-slot',
      desc: 'Vote to eliminate a suspect. The player with the most votes is eliminated.',
      color: 'text-yellow-400',
    },
    {
      name: t('phase.results'),
      icon: 'fa-scroll',
      desc: 'See who was eliminated and what happened during the night. Then a new round begins.',
      color: 'text-green-400',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-display font-bold mb-2">{t('howToPlay.title')}</h1>
      <p className="text-gray-400 mb-8">{t('howToPlay.overview')}</p>

      {/* Tabs */}
      <div className="flex gap-2 mb-8">
        {['overview', 'phases', 'roles'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
              activeTab === tab
                ? 'bg-primary-600 text-white'
                : 'bg-dark-card text-gray-400 hover:text-white'
            }`}
          >
            {tab === 'overview' ? t('howToPlay.title') :
             tab === 'phases' ? t('howToPlay.phases') :
             t('howToPlay.roles')}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in">
          <div className="card">
            <h2 className="text-xl font-semibold mb-3">What is Underveil?</h2>
            <p className="text-gray-300 leading-relaxed">
              Underveil is a multiplayer social deduction game inspired by Mafia and Werewolf.
              Players are secretly divided into factions: the Town (civilians), the Mafia (imposters),
              and sometimes a Neutral player. Each faction has a different win condition.
            </p>
          </div>

          <div className="card">
            <h2 className="text-xl font-semibold mb-3">Win Conditions</h2>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="badge badge-town mt-0.5">Town</span>
                <p className="text-gray-300 text-sm">Eliminate all Mafia members and Neutral killers.</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="badge badge-mafia mt-0.5">Mafia</span>
                <p className="text-gray-300 text-sm">Equal or outnumber the Town members.</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="badge badge-neutral mt-0.5">Neutral</span>
                <p className="text-gray-300 text-sm">Be the last player standing.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phases */}
      {activeTab === 'phases' && (
        <div className="space-y-4 animate-fade-in">
          {phases.map((phase, i) => (
            <div key={i} className="card flex items-start gap-4">
              <div className={`w-12 h-12 rounded-xl bg-dark-bg flex items-center justify-center flex-shrink-0 ${phase.color}`}>
                <i className={`fa-solid ${phase.icon} text-xl`} />
              </div>
              <div>
                <h3 className="font-semibold mb-1">{phase.name}</h3>
                <p className="text-gray-400 text-sm">{phase.desc}</p>
              </div>
              <div className="ml-auto text-2xl font-display text-dark-border font-bold">
                {i + 1}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Roles */}
      {activeTab === 'roles' && (
        <div className="grid gap-4 md:grid-cols-2 animate-fade-in">
          {rolesData.map((role) => (
            <div
              key={role.id}
              className="card hover:border-opacity-50 transition-colors"
              style={{ borderColor: role.color?.text + '30' }}
            >
              <div className="flex items-center gap-3 mb-3">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: role.color?.background }}
                >
                  <i
                    className={`fa-solid ${role.icon} text-lg`}
                    style={{ color: role.color?.text }}
                  />
                </div>
                <div>
                  <h3 className="font-semibold" style={{ color: role.color?.text }}>
                    {role.name[lang] || role.name.en}
                  </h3>
                  <span className={`badge ${
                    role.faction.id === 'imposter' ? 'badge-mafia' :
                    role.faction.id === 'neutral' ? 'badge-neutral' :
                    'badge-town'
                  }`}>
                    {role.faction.name[lang] || role.faction.name.en}
                  </span>
                </div>
              </div>
              <p className="text-gray-400 text-sm mb-2">
                {role.description[lang] || role.description.en}
              </p>
              <p className="text-xs text-gray-500">
                <i className="fa-solid fa-bolt mr-1" />
                {role.function.effect[lang] || role.function.effect.en}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
