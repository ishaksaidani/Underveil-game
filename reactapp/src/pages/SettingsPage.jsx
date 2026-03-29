import { useLanguage } from '../context/LanguageContext';
import { useSound } from '../context/SoundContext';

export default function SettingsPage() {
  const { t, lang, changeLang } = useLanguage();
  const { muted, volume, toggleMute, setVolume } = useSound();

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-display font-bold mb-8">{t('settings.title')}</h1>

      {/* Language */}
      <section className="card mb-4">
        <h2 className="text-lg font-semibold mb-4">
          <i className="fa-solid fa-language mr-2 text-primary-400" />
          {t('settings.language')}
        </h2>
        <div className="flex gap-3">
          {[
            { code: 'en', label: 'English', flag: '🇺🇸' },
            { code: 'ar', label: 'العربية', flag: '🇸🇦' },
            { code: 'fr', label: 'Français', flag: '🇫🇷' },
          ].map(({ code, label, flag }) => (
            <button
              key={code}
              onClick={() => changeLang(code)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
                lang === code
                  ? 'border-primary-500 bg-primary-500/10 text-primary-400'
                  : 'border-dark-border hover:border-gray-600 text-gray-400'
              }`}
            >
              <span className="text-lg">{flag}</span>
              <span className="text-sm">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Sound */}
      <section className="card mb-4">
        <h2 className="text-lg font-semibold mb-4">
          <i className="fa-solid fa-volume-high mr-2 text-primary-400" />
          {t('settings.sound')}
        </h2>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-gray-300">{t('settings.mute')}</span>
            <button
              onClick={toggleMute}
              className={`w-12 h-6 rounded-full transition-colors ${
                muted ? 'bg-gray-600' : 'bg-primary-500'
              }`}
            >
              <div
                className={`w-5 h-5 bg-white rounded-full transition-transform mx-0.5 ${
                  muted ? '' : 'translate-x-6'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-sm text-gray-300 mb-2">
              {t('settings.volume')}: {Math.round(volume * 100)}%
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-full"
              disabled={muted}
            />
          </div>
        </div>
      </section>

      {/* Account */}
      <section className="card">
        <h2 className="text-lg font-semibold mb-4">
          <i className="fa-solid fa-user-gear mr-2 text-primary-400" />
          {t('settings.account')}
        </h2>
        <button className="btn-danger text-sm">
          <i className="fa-solid fa-trash mr-2" />
          {t('settings.deleteAccount')}
        </button>
      </section>
    </div>
  );
}
