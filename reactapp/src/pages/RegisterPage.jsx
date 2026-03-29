import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function RegisterPage() {
  const { register, verifyOtp } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [step, setStep] = useState('register'); // 'register' | 'verify'
  const [form, setForm] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    username: '',
    fullName: '',
  });
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        username: form.username,
        fullName: form.fullName,
      });
      setStep('verify');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await verifyOtp(form.email, otp);
      navigate('/login');
    } catch (err) {
      setError(err.message || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-dark-bg px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-display font-bold text-gradient mb-2">
            {t('app.name')}
          </h1>
          <p className="text-gray-400">{t('app.tagline')}</p>
        </div>

        <div className="card animate-fade-in">
          {step === 'register' ? (
            <>
              <h2 className="text-xl font-semibold mb-6">{t('auth.register')}</h2>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t('auth.fullName')}
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={form.fullName}
                    onChange={handleChange('fullName')}
                    required
                    placeholder="John Doe"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t('auth.username')}
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={form.username}
                    onChange={handleChange('username')}
                    required
                    placeholder="johndoe"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t('auth.email')}
                  </label>
                  <input
                    type="email"
                    className="input"
                    value={form.email}
                    onChange={handleChange('email')}
                    required
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t('auth.password')}
                  </label>
                  <input
                    type="password"
                    className="input"
                    value={form.password}
                    onChange={handleChange('password')}
                    required
                    placeholder="••••••••"
                    minLength={8}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t('auth.confirmPassword')}
                  </label>
                  <input
                    type="password"
                    className="input"
                    value={form.confirmPassword}
                    onChange={handleChange('confirmPassword')}
                    required
                    placeholder="••••••••"
                  />
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <i className="fa-solid fa-spinner fa-spin" />
                      {t('common.loading')}
                    </span>
                  ) : (
                    t('auth.signUp')
                  )}
                </button>
              </form>

              <div className="mt-6 text-center text-sm text-gray-400">
                {t('auth.hasAccount')}{' '}
                <Link to="/login" className="text-primary-400 hover:text-primary-300">
                  {t('auth.signIn')}
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-xl font-semibold mb-2">{t('auth.verifyEmail')}</h2>
              <p className="text-gray-400 text-sm mb-6">{t('auth.enterOtp')}</p>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleVerify} className="space-y-4">
                <input
                  type="text"
                  className="input text-center text-2xl tracking-widest"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  placeholder="000000"
                  maxLength={6}
                />

                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <i className="fa-solid fa-spinner fa-spin" />
                      {t('common.loading')}
                    </span>
                  ) : (
                    t('auth.verify')
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
