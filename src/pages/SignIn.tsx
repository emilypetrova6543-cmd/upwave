import React, { useState } from 'react';
import logoDark from '@/assets/logo-dark.png';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, Mail, Lock, ArrowLeft, Menu } from 'lucide-react';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';
import { isAdminRole } from '@/lib/adminAccess';

export default function SignIn() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { login, isAuthenticated, user, isLoading } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  React.useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(isAdminRole(user?.role) ? '/admin' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user, navigate, isLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await login(identifier, password);
      if (result.success) {
        toast.success(t('auth.welcomeBack'));
        navigate(result.redirectTo ?? '/dashboard', { replace: true });
      } else {
        toast.error(result.error || t('auth.invalidCredentials'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen overflow-hidden bg-[linear-gradient(118deg,#49b3c6_0%,#2b9bc0_48%,#3266a8_100%)]">
      <header>
        <div className="h-[72px] bg-[linear-gradient(100deg,#0d7188,#184a86)] text-white">
          <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between px-5 lg:px-12">
            <button onClick={() => navigate('/')} aria-label="Upwave home">
              <img src={logoDark} alt="Upwave" className="h-11 w-auto mix-blend-multiply" />
            </button>
            <button onClick={() => navigate('/')} className="flex items-center gap-2 rounded-md border border-white/25 px-3 py-2 text-sm font-bold uppercase tracking-[0.12em]">
              <Menu className="h-5 w-5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
        <nav className="h-[54px] bg-white/95 text-[15px] font-semibold text-[#4d5a69] shadow-sm">
          <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-3 sm:px-5 lg:px-12">
            <button onClick={() => navigate('/')} className="flex items-center gap-2 text-sm font-bold text-[#4d5a69]">
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div className="flex items-center gap-2 sm:gap-4">
              <LanguageSelector />
              <button onClick={() => navigate('/signup')} className="flex h-[54px] shrink-0 items-center justify-center whitespace-nowrap bg-[#324dca] px-2.5 text-center text-xs font-bold uppercase tracking-[0.08em] text-white sm:px-7 sm:text-sm">
                Request Demo
              </button>
            </div>
          </div>
        </nav>
      </header>

      <main className="relative flex min-h-[calc(100vh-126px)] items-center justify-center px-4 py-10">
        <div className="absolute -left-20 bottom-0 h-72 w-72 rounded-full border-[60px] border-white/5" />
        <div className="relative w-full max-w-md rounded-xl border border-white/40 bg-white p-7 shadow-[0_24px_70px_rgba(21,78,122,0.24)] sm:p-9">
          <div className="mb-7 text-center">
            <img src={logoDark} alt="Upwave" className="mx-auto h-10 object-contain" />
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-[#617188]">{t('auth.signIn')}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" autoComplete="on">
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-sm font-bold text-[#253449]">{t('auth.email')}</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8391a2]" />
                <Input id="identifier" name="username" autoComplete="username" value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder={t('auth.email')} className="h-12 rounded-lg border border-[#d9e1e8] pl-12 text-base shadow-none focus-visible:ring-[#2d91ac]" required />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-bold text-[#253449]">{t('auth.password')}</Label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8391a2]" />
                <Input id="password" name="password" autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={t('auth.password')} className="h-12 rounded-lg border border-[#d9e1e8] pl-12 pr-12 text-base shadow-none focus-visible:ring-[#2d91ac]" required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8391a2] hover:text-[#253449]" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="h-12 w-full rounded-lg bg-[#324dca] text-base font-bold shadow-[0_8px_24px_rgba(50,77,202,0.22)] hover:bg-[#263fa9]">
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[#667183]">
            {t('auth.noAccount')}{' '}
            <Link to="/signup" className="font-bold text-[#2d7fa3] hover:underline">{t('auth.signUp')}</Link>
          </p>
        </div>
      </main>
      <FloatingSupport />
    </div>
  );
}
