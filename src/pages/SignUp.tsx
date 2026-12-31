import React, { useState, useRef, useEffect, useMemo } from 'react';
import logoDark from '@/assets/logo-dark.png';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, User, Mail, Lock, Key, ArrowLeft, Phone, ChevronDown, Menu } from 'lucide-react';
import { hasFlag } from 'country-flag-icons';
import 'country-flag-icons/3x2/flags.css';
import FloatingSupport from '@/components/FloatingSupport';
import LanguageSelector from '@/components/LanguageSelector';
import COUNTRY_CODES from '@/lib/countryCodes';
import { isAdminRole } from '@/lib/adminAccess';

function PasswordInput({ id, value, onChange, placeholder, icon: Icon = Lock }: {
  id: string; value: string; onChange: (v: string) => void; placeholder: string; icon?: React.ElementType;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="new-password"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="pl-9 pr-9 h-11 text-sm border-[#d9e1e8] rounded-lg bg-white shadow-none placeholder:text-muted-foreground/60 focus-visible:ring-[#2d91ac]"
        required
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function FlagIcon({ iso, name }: { iso?: string; name: string }) {
  const safeIso = iso && hasFlag(iso) ? iso : 'US';

  return (
    <span
      role="img"
      aria-label={`${name} flag`}
      className={`flag:${safeIso} shrink-0 rounded-[2px]`}
      style={{ width: '20px', height: '14px' }}
    />
  );
}

function CountryCodePicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = COUNTRY_CODES.find(c => c.iso === value);

  const filtered = useMemo(() => {
    if (!search) return [...COUNTRY_CODES];
    const q = search.toLowerCase();
    return COUNTRY_CODES.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.code.includes(q) ||
      c.iso.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => { setOpen(!open); setSearch(''); }}
        className="flex items-center gap-2 w-[140px] h-10 border border-border rounded-lg px-3 text-xs font-semibold bg-background hover:bg-accent/50 transition-colors"
      >
        <FlagIcon iso={selected?.iso} name={selected?.name ?? 'United States'} />
        <span className="truncate">{selected ? `${selected.iso} ${selected.code}` : 'US +1'}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-50 ml-auto shrink-0" />
      </button>
      {open && (
        <div className="absolute z-50 top-11 left-0 w-[260px] bg-popover border border-border rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-border">
            <Input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search or type code..."
              className="h-8 text-xs"
            />
          </div>
          <div className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">No results</p>
            ) : (
              filtered.map(c => (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => { onChange(c.iso); setOpen(false); setSearch(''); }}
                  className={`flex items-center gap-2.5 w-full px-3 py-2.5 text-xs font-semibold hover:bg-accent/60 transition-colors ${c.iso === value ? 'bg-accent text-accent-foreground' : ''}`}
                >
                  <FlagIcon iso={c.iso} name={c.name} />
                  <span className="truncate flex items-center gap-2 flex-1">
                    <span className="shrink-0">{c.iso}</span>
                    <span className="text-muted-foreground shrink-0">{c.code}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SignUp() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [countryIso, setCountryIso] = useState('US');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [transactionPassword, setTransactionPassword] = useState('');
  const [confirmTransactionPassword, setConfirmTransactionPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const { signup, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  React.useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdminRole(user?.role) ? '/admin' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error('Full name is required'); return; }
    if (!username.trim()) { toast.error('Username is required'); return; }
    if (!email.trim()) { toast.error('Email is required'); return; }
    if (!password) { toast.error('Password is required'); return; }
    if (password !== confirmPassword) { toast.error('Passwords do not match'); return; }
    if (transactionPassword !== confirmTransactionPassword) { toast.error('Transaction passwords do not match'); return; }
    if (!referralCode.trim()) { toast.error('Invitation code is required'); return; }
    if (!agreedToTerms) { toast.error('You must agree to the Terms of Service and Privacy Policy'); return; }

    const selCountry = COUNTRY_CODES.find(c => c.iso === countryIso);
    const phone = phoneNumber ? `${selCountry?.code || '+1'}${phoneNumber}` : '';
    const result = await signup({ name, username, email, password, transactionPassword, referralCode, phone });
    if (result.success) {
      toast.success('Account created successfully!');
    } else {
      toast.error(result.error || 'Signup failed');
    }
  };

  const inputClass = "pl-9 h-11 text-sm border-[#d9e1e8] rounded-lg bg-white shadow-none focus-visible:ring-[#2d91ac]";

  return (
    <div className="min-h-screen overflow-x-hidden bg-[linear-gradient(118deg,#49b3c6_0%,#2b9bc0_48%,#3266a8_100%)]">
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
          <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-5 lg:px-12">
            <button onClick={() => navigate('/')} className="flex items-center gap-2 text-sm font-bold text-[#4d5a69]">
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <div className="flex items-center gap-4">
              <LanguageSelector />
              <button onClick={() => navigate('/signin')} className="hidden h-full bg-[#324dca] px-7 text-sm font-bold uppercase tracking-[0.08em] text-white sm:block">
                Login
              </button>
            </div>
          </div>
        </nav>
      </header>

      <main className="relative flex min-h-[calc(100vh-126px)] items-center justify-center px-4 py-8">
        <div className="absolute -left-20 bottom-0 h-72 w-72 rounded-full border-[60px] border-white/5" />
        <div className="relative w-full max-w-[620px] rounded-xl border border-white/40 bg-white p-5 shadow-[0_24px_70px_rgba(21,78,122,0.24)] sm:p-7">
          <div className="mb-5 text-center">
            <img src={logoDark} alt="Upwave" className="mx-auto h-10 object-contain" />
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-[#617188]">{t('auth.signUp')}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3" autoComplete="off">
          {/* Row: Name + Username */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="name" className="text-xs font-bold">{t('auth.fullName')}</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="name" name="signup-name" value={name} onChange={e => setName(e.target.value)} placeholder="John Doe" className={inputClass} required autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="username" className="text-xs font-bold">{t('auth.username')}</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="username" name="signup-username" value={username} onChange={e => setUsername(e.target.value)} placeholder="johndoe" className={inputClass} required autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
              </div>
            </div>
          </div>

          {/* Email */}
          <div className="space-y-1">
            <Label htmlFor="email" className="text-xs font-bold">{t('auth.email')}</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="email" name="signup-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass} required autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
            </div>
          </div>

          {/* Row: Password + Confirm */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="password" className="text-xs font-bold">{t('auth.password')}</Label>
              <PasswordInput id="password" value={password} onChange={setPassword} placeholder="Password" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm-password" className="text-xs font-bold">{t('auth.confirmPassword')}</Label>
              <PasswordInput id="confirm-password" value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm" />
            </div>
          </div>

          {/* Phone */}
          <div className="space-y-1">
            <Label className="text-xs font-bold">{t('auth.phone')} <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <div className="flex gap-2">
              <CountryCodePicker value={countryIso} onChange={setCountryIso} />
              <div className="relative flex-1">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="Phone number"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Row: Transaction Password + Confirm */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="transaction-password" className="text-xs font-bold">{t('auth.transactionPassword')}</Label>
              <PasswordInput id="transaction-password" value={transactionPassword} onChange={setTransactionPassword} placeholder="Withdrawal PIN" icon={Key} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="confirm-transaction-password" className="text-xs font-bold">{t('auth.confirmPassword')}</Label>
              <PasswordInput id="confirm-transaction-password" value={confirmTransactionPassword} onChange={setConfirmTransactionPassword} placeholder="Confirm" icon={Key} />
            </div>
          </div>

          {/* Invitation Code */}
          <div className="space-y-1">
            <Label htmlFor="referral-code" className="text-xs font-bold">{t('auth.invitationCode')}</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="referral-code" value={referralCode} onChange={e => setReferralCode(e.target.value)} placeholder="SH123456" className={inputClass} required />
            </div>
          </div>

          {/* Terms */}
          <div className="flex items-start space-x-2">
            <Checkbox id="terms" checked={agreedToTerms} onCheckedChange={(checked) => setAgreedToTerms(checked === true)} className="h-4 w-4 mt-0.5" />
            <label htmlFor="terms" className="text-xs text-muted-foreground leading-tight">
              {t('auth.termsAgree')}
            </label>
          </div>

          <Button type="submit" className="h-11 w-full rounded-lg bg-[#324dca] text-sm font-bold shadow-[0_8px_24px_rgba(50,77,202,0.22)] hover:bg-[#263fa9]">
            {t('auth.signUp')}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-[#667183]">
          {t('auth.hasAccount')}{' '}
          <Link to="/signin" className="font-bold text-[#2d7fa3] hover:underline">{t('auth.signIn')}</Link>
        </p>
      </div>
      </main>
      <FloatingSupport />
    </div>
  );
}
