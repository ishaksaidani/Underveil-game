import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  const navItems = [
    { path: '/', label: t('nav.home'), icon: 'fa-house' },
    { path: '/store', label: t('nav.store'), icon: 'fa-store' },
    { path: '/how-to-play', label: t('nav.howToPlay'), icon: 'fa-circle-question' },
  ];

  return (
    <div className="min-h-screen bg-dark-bg">
      {/* Top Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-dark-card/80 backdrop-blur-lg border-b border-dark-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2">
              <span className="text-2xl font-display font-bold text-gradient">
                {t('app.name')}
              </span>
            </Link>

            {/* Nav Links */}
            <div className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    location.pathname === item.path
                      ? 'bg-primary-600/20 text-primary-400'
                      : 'text-gray-400 hover:text-white hover:bg-dark-hover'
                  }`}
                >
                  <i className={`fa-solid ${item.icon} mr-2`} />
                  {item.label}
                </Link>
              ))}
            </div>

            {/* User Menu */}
            <div className="flex items-center gap-3">
              {user ? (
                <>
                  <Link
                    to="/profile"
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-dark-hover transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-sm font-bold">
                      {user.full_name?.[0] || user.username?.[0] || '?'}
                    </div>
                    <span className="hidden sm:block text-sm text-gray-300">
                      {user.username}
                    </span>
                  </Link>
                  <Link
                    to="/settings"
                    className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-dark-hover transition-colors"
                  >
                    <i className="fa-solid fa-gear" />
                  </Link>
                  <button
                    onClick={logout}
                    className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-dark-hover transition-colors"
                    title={t('nav.logout')}
                  >
                    <i className="fa-solid fa-right-from-bracket" />
                  </button>
                </>
              ) : (
                <Link to="/login" className="btn-primary text-sm">
                  {t('auth.login')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-dark-card/90 backdrop-blur-lg border-t border-dark-border">
        <div className="flex items-center justify-around py-2">
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg ${
                location.pathname === item.path
                  ? 'text-primary-400'
                  : 'text-gray-500'
              }`}
            >
              <i className={`fa-solid ${item.icon} text-lg`} />
              <span className="text-[10px]">{item.label}</span>
            </Link>
          ))}
          {user && (
            <Link
              to="/profile"
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg ${
                location.pathname === '/profile'
                  ? 'text-primary-400'
                  : 'text-gray-500'
              }`}
            >
              <i className="fa-solid fa-user text-lg" />
              <span className="text-[10px]">{t('nav.profile')}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="pt-16 pb-20 md:pb-0 min-h-screen">
        <Outlet />
      </main>
    </div>
  );
}
