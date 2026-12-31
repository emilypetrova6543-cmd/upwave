import { useState, useEffect } from 'react';
import { ArrowLeft, Gift, Wallet, MessageCircle, ChevronDown, ChevronRight, Pen, Save, Wrench, UserPlus, Image, BarChart3, ShieldCheck, Upload, Trash2, Loader2, Gamepad2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useNavigate } from 'react-router-dom';
import { getRegistrationBonus, saveRegistrationBonus, getWalletAddresses, saveWalletAddresses, loadWalletAddresses, getWhatsAppNumber, saveWhatsAppNumber, getTelegramUsername, saveTelegramUsername, loadWhatsAppNumber, loadTelegramUsername } from '@/lib/userStore';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import CarouselPosters from './CarouselPosters';
import ActivityCharts from './ActivityCharts';
import EventSettings from '@/components/EventSettings';
import LandingImages from './LandingImages';
import LeadershipPhotos from './LeadershipPhotos';

interface SectionProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  editable?: boolean;
  onSave?: () => void;
  editMode?: boolean;
  onEditToggle?: () => void;
}

function CollapsibleSection({ title, subtitle, icon, iconBg, children, defaultOpen = false, editable = false, onSave, editMode, onEditToggle }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <button
        type="button"
        className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors"
        onClick={() => setOpen(v => !v)}
      >
        <div className="flex items-center gap-3">
          <div className={`h-9 w-9 rounded-full ${iconBg} flex items-center justify-center`}>
            {icon}
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {editable && open && (
            <span
              role="button"
              className="p-1.5 rounded-md hover:bg-muted transition-colors"
              onClick={e => {
                e.stopPropagation();
                if (editMode && onSave) onSave();
                onEditToggle?.();
              }}
            >
              {editMode ? <Save className="h-4 w-4 text-green-500" /> : <Pen className="h-4 w-4 text-muted-foreground" />}
            </span>
          )}
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="border-t p-4">{children}</div>}
    </div>
  );
}

function BusinessLicenseSection() {
  const [licenses, setLicenses] = useState<{ name: string; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchLicenses = async () => {
    setLoading(true);
    const { data } = await supabase.storage.from('certificates').list('licenses', { sortBy: { column: 'created_at', order: 'desc' } });
    const items = (data || []).filter(f => !f.name.startsWith('.')).map(f => ({
      name: f.name,
      url: supabase.storage.from('certificates').getPublicUrl(`licenses/${f.name}`).data.publicUrl,
    }));
    setLicenses(items);
    setLoading(false);
  };

  useEffect(() => { fetchLicenses(); }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Please upload a JPG or PNG image'); return; }
    setUploading(true);
    const fileName = `${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from('certificates').upload(`licenses/${fileName}`, file);
    if (error) { toast.error('Upload failed: ' + error.message); }
    else { toast.success('Business license uploaded'); await fetchLicenses(); }
    setUploading(false);
    e.target.value = '';
  };

  const handleDelete = async (name: string) => {
    const { error } = await supabase.storage.from('certificates').remove([`licenses/${name}`]);
    if (error) { toast.error('Delete failed'); }
    else { toast.success('License removed'); setLicenses(prev => prev.filter(l => l.name !== name)); }
  };

  return (
    <CollapsibleSection
      title="Business Licenses"
      subtitle="Upload business license certificates visible to users"
      icon={<ShieldCheck className="h-4 w-4 text-emerald-500" />}
      iconBg="bg-emerald-500/10"
    >
      <div className="space-y-4">
        <label className="flex items-center gap-3 cursor-pointer hover:bg-accent/50 rounded-lg p-3 transition-colors border-2 border-dashed border-primary/30">
          {uploading ? <Loader2 className="h-5 w-5 text-primary animate-spin" /> : <Upload className="h-5 w-5 text-primary" />}
          <span className="text-sm font-medium">{uploading ? 'Uploading...' : 'Upload Business License (JPG/PNG)'}</span>
          <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>

        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : licenses.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No licenses uploaded yet</p>
        ) : (
          <div className="grid gap-3">
            {licenses.map(l => (
              <div key={l.name} className="rounded-lg border overflow-hidden">
                <img src={l.url} alt={l.name} className="w-full object-contain max-h-[400px]" />
                <div className="p-2 flex items-center justify-between border-t">
                  <span className="text-xs text-muted-foreground truncate">{l.name}</span>
                  <button onClick={() => handleDelete(l.name)} className="text-destructive hover:bg-destructive/10 rounded-lg p-1.5 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

export default function PlatformSettings() {
  const navigate = useNavigate();
  const [maintenance, setMaintenance] = useState(false);
  const [registrations, setRegistrations] = useState(true);

  const [bonus, setBonus] = useState(getRegistrationBonus);
  const [bonusAmount, setBonusAmount] = useState(bonus.amount.toString());
  const [bonusEditing, setBonusEditing] = useState(false);

  const [wallets, setWallets] = useState(getWalletAddresses);
  const [walletsEditing, setWalletsEditing] = useState(false);

  const [whatsapp, setWhatsapp] = useState(getWhatsAppNumber);
  const [whatsappEditing, setWhatsappEditing] = useState(false);

  const [telegram, setTelegram] = useState(getTelegramUsername);
  const [telegramEditing, setTelegramEditing] = useState(false);

  // Load from DB on mount
  useEffect(() => {
    loadWhatsAppNumber().then(setWhatsapp).catch(error => {
      console.error('Failed to load WhatsApp setting:', error);
      toast.error('Could not load WhatsApp setting from Supabase');
    });
    loadTelegramUsername().then(setTelegram).catch(error => {
      console.error('Failed to load Telegram setting:', error);
      toast.error('Could not load Telegram setting from Supabase');
    });
    loadWalletAddresses().then(setWallets).catch(error => {
      console.error('Failed to load wallet settings:', error);
      toast.error('Could not load wallet settings from Supabase');
    });

    const channel = supabase
      .channel('platform-settings-wallets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings', filter: 'key=eq.wallet_addresses' }, (payload: any) => {
        const v = payload?.new?.value;
        if (v && typeof v === 'object') setWallets(prev => ({ ...prev, ...v }));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const handleBonusToggle = (enabled: boolean) => {
    const updated = { ...bonus, enabled };
    setBonus(updated);
    saveRegistrationBonus(updated);
    toast.success(enabled ? 'Registration bonus enabled' : 'Registration bonus disabled');
  };

  const handleBonusAmountSave = () => {
    const amount = Number(bonus.amount);
    if (isNaN(amount) || amount < 0) return toast.error('Invalid amount');
    const updated = { ...bonus, amount };
    setBonus(updated);
    saveRegistrationBonus(updated);
    setBonusEditing(false);
    toast.success(`Registration bonus updated to $${amount.toFixed(2)}`);
  };

  const handleWalletSave = async () => {
    try {
      await saveWalletAddresses(wallets);
      setWalletsEditing(false);
      toast.success('Deposit wallet addresses updated');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save wallet addresses');
    }
  };

  const handleWhatsAppSave = async () => {
    try {
      await saveWhatsAppNumber(whatsapp);
      setWhatsappEditing(false);
      toast.success('WhatsApp number updated');
    } catch (error) {
      console.error('Failed to save WhatsApp setting:', error);
      toast.error('Failed to save WhatsApp number');
    }
  };

  const handleTelegramSave = async () => {
    try {
      await saveTelegramUsername(telegram);
      setTelegramEditing(false);
      toast.success('Telegram username updated');
    } catch (error) {
      console.error('Failed to save Telegram setting:', error);
      toast.error('Failed to save Telegram username');
    }
  };

  const walletFields: { key: keyof typeof wallets; label: string; icon: string }[] = [
    { key: 'btc', label: 'Bitcoin (BTC)', icon: '₿' },
    { key: 'eth', label: 'Ethereum (ETH)', icon: 'Ξ' },
    { key: 'usdt_trc', label: 'USDT (TRC-20)', icon: '₮' },
    { key: 'usdt_erc', label: 'USDT (ERC-20)', icon: '₮' },
    { key: 'bnb', label: 'BNB (BSC)', icon: '◆' },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Platform Settings</h1>
      </div>
      <p className="text-sm text-muted-foreground">Payment methods and platform configuration.</p>

      <div className="space-y-3">
        {/* Maintenance Mode */}
        <CollapsibleSection
          title="Maintenance Mode"
          subtitle="Temporarily disable the platform for users"
          icon={<Wrench className="h-4 w-4 text-orange-500" />}
          iconBg="bg-orange-500/10"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm">Enable maintenance mode</p>
            <Switch checked={maintenance} onCheckedChange={(v) => { setMaintenance(v); toast.success(v ? 'Maintenance mode enabled' : 'Maintenance mode disabled'); }} />
          </div>
        </CollapsibleSection>

        {/* Allow Registrations */}
        <CollapsibleSection
          title="Allow New Registrations"
          subtitle="Allow new users to sign up"
          icon={<UserPlus className="h-4 w-4 text-blue-500" />}
          iconBg="bg-blue-500/10"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm">Allow registrations</p>
            <Switch checked={registrations} onCheckedChange={(v) => { setRegistrations(v); toast.success(v ? 'Registrations enabled' : 'Registrations disabled'); }} />
          </div>
        </CollapsibleSection>

        {/* Registration Bonus */}
        <CollapsibleSection
          title="Registration Bonus"
          subtitle="Give new users a welcome bonus on signup"
          icon={<Gift className="h-4 w-4 text-green-500" />}
          iconBg="bg-green-500/10"
          editable
          editMode={bonusEditing}
          onEditToggle={() => bonusEditing ? handleBonusAmountSave() : setBonusEditing(true)}
          onSave={handleBonusAmountSave}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm">Enable bonus</p>
              <Switch checked={bonus.enabled} onCheckedChange={handleBonusToggle} />
            </div>
            {bonus.enabled && (
              <div className="space-y-2">
                <Label htmlFor="bonus-amount">Bonus Amount ($)</Label>
                {bonusEditing ? (
                  <div className="flex items-center gap-2">
                    <Input id="bonus-amount" type="number" min="0" step="0.01" value={bonusAmount} onChange={e => setBonusAmount(e.target.value)} className="max-w-[160px]" />
                    <Button size="sm" onClick={handleBonusAmountSave}>Save</Button>
                  </div>
                ) : (
                  <p className="text-sm font-semibold">${bonus.amount.toFixed(2)}</p>
                )}
                <p className="text-xs text-muted-foreground">Each new user will receive <strong>${bonus.amount.toFixed(2)}</strong> upon registration.</p>
              </div>
            )}
          </div>
        </CollapsibleSection>

        {/* Deposit Wallet Addresses */}
        <CollapsibleSection
          title="Deposit Wallet Addresses"
          subtitle="Update the crypto wallet addresses users send deposits to"
          icon={<Wallet className="h-4 w-4 text-primary" />}
          iconBg="bg-primary/10"
          editable
          editMode={walletsEditing}
          onEditToggle={() => walletsEditing ? handleWalletSave() : setWalletsEditing(true)}
          onSave={handleWalletSave}
        >
          <div className="space-y-4">
            {walletFields.map(({ key, label, icon }) => (
              <div key={key} className="space-y-1.5">
                <Label className="text-xs flex items-center gap-2">
                  <span className="text-base">{icon}</span> {label}
                </Label>
                {walletsEditing ? (
                  <Input
                    value={wallets[key]}
                    onChange={e => setWallets(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={`Enter ${label} address`}
                    className="font-mono text-xs"
                  />
                ) : (
                  <p className="text-xs font-mono text-muted-foreground bg-muted/50 rounded-md px-3 py-2 break-all">{wallets[key] || '—'}</p>
                )}
              </div>
            ))}
            {walletsEditing && <Button onClick={handleWalletSave} className="w-full sm:w-auto">Save Wallet Addresses</Button>}
          </div>
        </CollapsibleSection>

        {/* WhatsApp Number */}
        <CollapsibleSection
          title="WhatsApp Support Number"
          subtitle="Update the WhatsApp number for customer support"
          icon={<MessageCircle className="h-4 w-4 text-green-500" />}
          iconBg="bg-green-500/10"
          editable
          editMode={whatsappEditing}
          onEditToggle={() => whatsappEditing ? handleWhatsAppSave() : setWhatsappEditing(true)}
          onSave={handleWhatsAppSave}
        >
          <div className="space-y-2">
            <Label className="text-xs">Phone Number (with country code)</Label>
            {whatsappEditing ? (
              <div className="flex items-center gap-2">
                <Input value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="+1234567890" className="max-w-[250px]" />
                <Button size="sm" onClick={handleWhatsAppSave}>Save</Button>
              </div>
            ) : (
              <p className="text-sm font-semibold">{whatsapp || 'Not set'}</p>
            )}
            <p className="text-xs text-muted-foreground">Include country code, e.g. +1 for US, +44 for UK</p>
          </div>
        </CollapsibleSection>

        {/* Telegram Username */}
        <CollapsibleSection
          title="Telegram Support"
          subtitle="Update the Telegram username for customer support"
          icon={<Send className="h-4 w-4 text-blue-400" />}
          iconBg="bg-blue-400/10"
          editable
          editMode={telegramEditing}
          onEditToggle={() => telegramEditing ? handleTelegramSave() : setTelegramEditing(true)}
          onSave={handleTelegramSave}
        >
          <div className="space-y-2">
            <Label className="text-xs">Telegram Username (without @)</Label>
            {telegramEditing ? (
              <div className="flex items-center gap-2">
                <Input value={telegram} onChange={e => setTelegram(e.target.value)} placeholder="username" className="max-w-[250px]" />
                <Button size="sm" onClick={handleTelegramSave}>Save</Button>
              </div>
            ) : (
              <p className="text-sm font-semibold">{telegram ? `@${telegram}` : 'Not set'}</p>
            )}
            <p className="text-xs text-muted-foreground">Enter just the username, e.g. "support_bot"</p>
          </div>
        </CollapsibleSection>

        {/* Carousel Posters */}
        <CollapsibleSection
          title="Carousel Posters"
          subtitle="Manage the moving carousel products per VIP level"
          icon={<Image className="h-4 w-4 text-purple-500" />}
          iconBg="bg-purple-500/10"
        >
          <CarouselPosters />
        </CollapsibleSection>

        {/* Activity Charts */}
        <CollapsibleSection
          title="Activities Management"
          subtitle="Edit check-in program, membership & employee levels"
          icon={<BarChart3 className="h-4 w-4 text-blue-500" />}
          iconBg="bg-blue-500/10"
        >
          <ActivityCharts />
        </CollapsibleSection>

        {/* Events Settings */}
        <CollapsibleSection
          title="Events & Rewards"
          subtitle="Manage check-in, spin wheel, and magic box events"
          icon={<Gamepad2 className="h-4 w-4 text-pink-500" />}
          iconBg="bg-pink-500/10"
        >
          <EventSettings />
        </CollapsibleSection>

        {/* Landing Page Images */}
        <CollapsibleSection
          title="Landing Page Images"
          subtitle="Replace photos shown on the public landing page"
          icon={<Image className="h-4 w-4 text-indigo-500" />}
          iconBg="bg-indigo-500/10"
        >
          <LandingImages />
        </CollapsibleSection>

        {/* Leadership Photos */}
        <CollapsibleSection
          title="Leadership Photos"
          subtitle="Manage leadership team photos shown on the About page"
          icon={<Image className="h-4 w-4 text-cyan-500" />}
          iconBg="bg-cyan-500/10"
        >
          <LeadershipPhotos />
        </CollapsibleSection>

        {/* Business License */}
        <BusinessLicenseSection />
      </div>
    </div>
  );
}
