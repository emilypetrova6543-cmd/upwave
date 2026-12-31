import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/context/AuthContext';
import { isAdminRole } from '@/lib/adminAccess';
import worldBanner from '@/assets/world-banner.jpg';
import teamPhoto from '@/assets/team-slide-3.png';
import { Headset, Activity, ShieldCheck, Info, HelpCircle, Filter, Wifi, Puzzle, MapPin, FileCheck, ArrowUpCircle, Megaphone, Bell, Star, RefreshCw, Phone, Mail, Twitter, Linkedin, Youtube } from 'lucide-react';
import SupportModal from '@/components/SupportModal';
import { Button } from '@/components/ui/button';
import { fetchProfile } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { MEMBERSHIP_DEPOSITS, getNextLevels } from '@/lib/upgradeStore';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { Progress } from '@/components/ui/progress';
import { loadItemsFromDB, isVisibleToUser, type ContentItem } from '@/pages/admin/Announcements';

const quickActionKeys = [
  { labelKey: 'dashboard.services', icon: Headset, action: 'open-support' as const },
  { labelKey: 'dashboard.activities', icon: Activity, action: 'navigate-activities' as const },
  { labelKey: 'dashboard.certificate', icon: ShieldCheck, action: 'navigate-certificate' as const },
  { labelKey: 'dashboard.about', icon: Info, action: 'navigate-about' as const },
  { labelKey: 'dashboard.termsShort', icon: FileCheck, action: 'navigate-terms' as const },
  { labelKey: 'dashboard.faq', icon: HelpCircle, action: 'navigate-faq' as const },
];

const typeIcons: Record<string, typeof Megaphone> = {
  announcement: Megaphone,
  notification: Bell,
  review: Star,
  update: RefreshCw,
};

export default function DashboardHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [supportOpen, setSupportOpen] = useState(false);
  const { balance: userBalance } = useBalance();
  const [popupItems, setPopupItems] = useState<ContentItem[]>([]);
  const [currentPopupIndex, setCurrentPopupIndex] = useState(0);
  const [allItems, setAllItems] = useState<ContentItem[]>([]);

  const userId = user?.id || '';

  const visibleItems = useMemo(
    () => allItems.filter(item => item.active && isVisibleToUser(item, userId)),
    [allItems, userId],
  );

  const activeAnnouncements = useMemo(
    () => visibleItems.filter(item => item.type === 'announcement'),
    [visibleItems],
  );

  const announcements = activeAnnouncements.map(a => a.message);

  const popupCandidates = useMemo(
    () => visibleItems.filter(item => item.popup),
    [visibleItems],
  );

  // Load content items from database
  useEffect(() => {
    let mounted = true;

    const syncItems = async () => {
      const items = await loadItemsFromDB();
      if (mounted) {
        setAllItems(items);
      }
    };

    void syncItems();
    window.addEventListener('focus', syncItems);

    return () => {
      mounted = false;
      window.removeEventListener('focus', syncItems);
    };
  }, []);


  // Check for popup announcements from DB
  useEffect(() => {
    if (!user) return;
    if (popupCandidates.length === 0) {
      setPopupItems([]);
      setCurrentPopupIndex(0);
      return;
    }

    // Track which popups the user has already seen this session
    const seenKey = `dm_popup_seen_${user.id}`;
    const seenRaw = sessionStorage.getItem(seenKey);
    const seen: string[] = seenRaw ? JSON.parse(seenRaw) : [];
    const unseen = popupCandidates.filter(p => !seen.includes(p.id));
    if (unseen.length > 0) {
      setPopupItems(unseen);
      setCurrentPopupIndex(0);
    } else {
      setPopupItems([]);
      setCurrentPopupIndex(0);
    }
  }, [user, popupCandidates]);

  const dismissPopup = () => {
    if (!user || popupItems.length === 0) return;
    const seenKey = `dm_popup_seen_${user.id}`;
    const seenRaw = sessionStorage.getItem(seenKey);
    const seen: string[] = seenRaw ? JSON.parse(seenRaw) : [];
    seen.push(popupItems[currentPopupIndex].id);
    sessionStorage.setItem(seenKey, JSON.stringify(seen));

    if (currentPopupIndex < popupItems.length - 1) {
      setCurrentPopupIndex(prev => prev + 1);
    } else {
      setPopupItems([]);
    }
  };

  const currentLevel = (user?.membership || 'normal') as MembershipLevel;
  const nextLevels = getNextLevels(currentLevel);
  const nextLevel = nextLevels.length > 0 ? nextLevels[0] : null;
  const nextCost = nextLevel ? MEMBERSHIP_DEPOSITS[nextLevel] : 0;
  const upgradeProgress = nextCost > 0 ? Math.min((userBalance / nextCost) * 100, 100) : 100;

  if (!user) return null;

  const currentPopup = popupItems.length > 0 ? popupItems[currentPopupIndex] : null;
  const PopupIcon = currentPopup ? (typeIcons[currentPopup.type] || Megaphone) : Megaphone;

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in w-full max-w-full overflow-hidden">
      {/* Welcome */}
      <div>
        <h1 className="font-display text-2xl font-bold">{t('dashboard.welcomeBack', { name: user.name.split(' ')[0] })}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t('dashboard.whatsHappening')}</p>
      </div>

      {/* Marquee Announcement */}
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="flex items-center">
          <span className="bg-primary text-primary-foreground text-xs font-bold px-3 py-2 shrink-0 uppercase tracking-wider">
            {t('dashboard.announcements')}
          </span>
          <div className="flex-1 overflow-hidden py-2 px-4">
            <div className="marquee-wrapper">
              <div className="marquee-content">
                {announcements.map((a, i) => (
                  <span key={i} className="text-sm text-foreground/80 mx-8 whitespace-nowrap">{a}</span>
                ))}
                {announcements.map((a, i) => (
                  <span key={`dup-${i}`} className="text-sm text-foreground/80 mx-8 whitespace-nowrap">{a}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Upgrade Progress Tracker */}
      {nextLevel && !isAdminRole(user.role) && (
        <div 
          className="rounded-xl border bg-card p-4 mr-0 sm:mr-16 cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => navigate('/dashboard/activities')}
        >
          <div className="flex items-center gap-3 mb-3">
            <ArrowUpCircle className="h-5 w-5 text-primary" />
            <span className="font-display font-bold text-sm">{t('dashboard.upgradeTo', { level: MEMBERSHIP_LABELS[nextLevel] })}</span>
            <span className="ml-auto text-xs text-muted-foreground font-medium">
              ${userBalance.toFixed(0)} / ${nextCost}
            </span>
          </div>
          <Progress value={upgradeProgress} className="h-2.5 mb-2" />
          <p className="text-xs text-muted-foreground">
            {upgradeProgress >= 100
              ? `✅ ${t('dashboard.enoughFunds')}`
              : upgradeProgress >= 75
                ? `🔥 ${t('dashboard.almostThere', { amount: (nextCost - userBalance).toFixed(0), level: MEMBERSHIP_LABELS[nextLevel] })}`
                : upgradeProgress >= 50
                  ? `💪 ${t('dashboard.halfwayThere', { amount: (nextCost - userBalance).toFixed(0) })}`
                  : t('dashboard.moreNeeded', { amount: (nextCost - userBalance).toFixed(0), level: MEMBERSHIP_LABELS[nextLevel] })}
          </p>
        </div>
      )}
      <div className="relative rounded-xl overflow-hidden ml-4 sm:ml-8 mr-0 sm:mr-16" style={{ height: 'clamp(140px, 25vw, 220px)' }}>
        <img src={worldBanner} alt="" className="w-full h-full object-cover" width={1920} height={512} />
        {/* Glowing red blinking dots */}
        <div className="absolute inset-0 pointer-events-none">
          {[
            { top: '18%', left: '22%' }, { top: '25%', left: '15%' },
            { top: '30%', left: '48%' }, { top: '20%', left: '52%' },
            { top: '22%', left: '58%' }, { top: '35%', left: '55%' },
            { top: '28%', left: '72%' }, { top: '20%', left: '78%' },
            { top: '40%', left: '75%' }, { top: '55%', left: '30%' },
            { top: '60%', left: '52%' }, { top: '15%', left: '85%' },
            { top: '45%', left: '42%' }, { top: '35%', left: '12%' },
            { top: '50%', left: '68%' }, { top: '25%', left: '35%' },
          ].map((pos, i) => (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                top: pos.top,
                left: pos.left,
                width: '6px',
                height: '6px',
                backgroundColor: 'hsl(0 80% 50%)',
                boxShadow: '0 0 8px 3px hsl(0 80% 50% / 0.6)',
                animation: `glitter ${1.5 + Math.random() * 2}s ease-in-out ${Math.random() * 3}s infinite`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="rounded-xl border bg-card p-3 mr-0 sm:mr-16">
        <div className="grid grid-cols-6 gap-1 sm:gap-3">
          {quickActionKeys.map((item) => (
            <button
              key={item.labelKey}
              onClick={() => {
                if (item.action === 'open-support') setSupportOpen(true);
                if (item.action === 'navigate-activities') navigate('/dashboard/activities');
                if (item.action === 'navigate-terms') navigate('/dashboard/terms');
                if (item.action === 'navigate-faq') navigate('/dashboard/faq');
                if (item.action === 'navigate-about') navigate('/dashboard/about');
                if (item.action === 'navigate-certificate') navigate('/dashboard/certificate');
              }}
              className="flex flex-col items-center justify-center gap-1.5 rounded-lg border bg-muted/30 py-3 px-1 hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <item.icon className="h-5 w-5 text-primary" />
              <span className="text-[10px] sm:text-xs font-medium text-foreground truncate w-full text-center">{t(item.labelKey)}</span>
            </button>
          ))}
        </div>
      </div>
      {/* Event Series Section */}
      <section className="rounded-2xl overflow-hidden mr-0 sm:mr-16" style={{ background: 'linear-gradient(135deg, hsl(180,60%,92%) 0%, hsl(170,70%,80%) 100%)' }}>
        <div className="grid md:grid-cols-2 gap-6 items-center p-6 md:p-10">
          <div>
            <h2 className="font-display text-3xl md:text-5xl font-bold text-[hsl(220,60%,16%)] mb-4 leading-tight">Event Series</h2>
            <p className="text-[hsl(220,40%,28%)] text-sm md:text-base leading-relaxed">
              Stay connected with Upwave through our event series—from Masters of Brand Measurement webinars to Industry Icons conversations and special events—each offering fresh insights on the trends, tech, and talent redefining media and measurement.
            </p>
          </div>
          <div className="rounded-xl overflow-hidden bg-black aspect-video shadow-xl">
            <iframe
              src="https://www.youtube.com/embed/qNvN39EHnxM"
              title="Upwave Event Series"
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* Explore Upwave Events Section */}
      <section className="rounded-t-2xl mr-0 sm:mr-16 p-8 md:p-12 text-center" style={{ background: 'hsl(220,60%,16%)' }}>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-white mb-2">Explore Upwave Events</h2>
        <p className="text-white/70 text-sm mb-8">
          Filter by series below—or watch on Upwave's{' '}
          <a href="https://www.youtube.com/@upwave" target="_blank" rel="noreferrer" className="underline hover:text-white">YouTube</a>
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 max-w-5xl mx-auto">
          {[
            { title: 'MASTERS', sub: 'OF BRAND', sub2: 'MEASUREMENT', mark: true },
            { title: 'INDUSTRY', sub: 'ICONS', mark: true, big: true },
            { title: 'EXPERT', sub: 'UPDATE', mark: true },
            { title: 'SPECIAL', sub: 'EVENTS', mark: false },
          ].map((s, i) => (
            <button key={i} className="border border-white/50 rounded-sm px-6 py-8 hover:bg-white/10 transition flex items-center justify-center gap-3 text-white">
              {s.mark && <span className="font-display font-bold text-2xl leading-none">ⵡ</span>}
              <div className="text-center leading-tight">
                <div className={`font-bold tracking-wider ${s.big ? 'text-base' : 'text-base'}`}>{s.title}</div>
                {s.sub && <div className={`font-light tracking-widest ${s.big ? 'text-2xl font-bold' : 'text-xs'}`}>{s.sub}</div>}
                {s.sub2 && <div className="font-light text-[10px] tracking-widest">{s.sub2}</div>}
              </div>
            </button>
          ))}
        </div>
        <div className="border-t border-white/20 mt-10 max-w-4xl mx-auto" />
      </section>

      {/* Footer */}
      <footer className="rounded-b-2xl mr-0 sm:mr-16 px-6 md:px-12 py-12 text-white -mt-4 sm:-mt-6" style={{ background: 'hsl(220,60%,16%)' }}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 max-w-6xl mx-auto">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-sm bg-white/10 flex items-center justify-center font-display font-bold">U</div>
              <span className="font-display text-xl font-bold">Upwave</span>
            </div>
            <p className="text-sm text-white/80 leading-relaxed">
              1160 Battery Street East, Suite 100<br />San Francisco, CA 94111
            </p>
            <div className="flex items-center gap-3 mt-4 text-white/70">
              <Twitter className="h-4 w-4 hover:text-white cursor-pointer" />
              <Linkedin className="h-4 w-4 hover:text-white cursor-pointer" />
              <Youtube className="h-4 w-4 hover:text-white cursor-pointer" />
              <Phone className="h-4 w-4 hover:text-white cursor-pointer" />
              <Mail className="h-4 w-4 hover:text-white cursor-pointer" />
            </div>
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-widest text-white/90 mb-4">PLATFORM</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li className="hover:text-white cursor-pointer">Allocate with Brand Optimization</li>
              <li className="hover:text-white cursor-pointer">Validate with Brand Reach</li>
              <li className="hover:text-white cursor-pointer">Measure with Brand Lift</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-widest text-white/90 mb-4">INSIGHTS</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li className="hover:text-white cursor-pointer">Digital Network</li>
              <li className="hover:text-white cursor-pointer">White Papers</li>
              <li className="hover:text-white cursor-pointer">Knowledge Base</li>
              <li className="hover:text-white cursor-pointer">Events</li>
              <li className="hover:text-white cursor-pointer">Guides</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-widest text-white/90 mb-4">COMPANY</h3>
            <ul className="space-y-2 text-sm text-white/80">
              <li className="hover:text-white cursor-pointer" onClick={() => navigate('/dashboard/about')}>About</li>
              <li className="hover:text-white cursor-pointer">Blog</li>
              <li className="hover:text-white cursor-pointer">Careers</li>
              <li className="hover:text-white cursor-pointer">Press</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/15 mt-10 pt-6 max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-white/70">
            <span className="hover:text-white cursor-pointer">Privacy Policy</span><span>|</span>
            <span className="hover:text-white cursor-pointer">Terms & Conditions</span><span>|</span>
            <span className="hover:text-white cursor-pointer">Publisher Policy</span><span>|</span>
            <span className="hover:text-white cursor-pointer">Transparency In Coverage</span>
          </div>
          <p className="text-center text-xs text-white/60 mt-4">© Upwave. All Rights Reserved.</p>
        </div>
      </footer>

      <SupportModal open={supportOpen} onOpenChange={setSupportOpen} />

      {/* Popup Announcement Dialog */}
      <Dialog open={currentPopup !== null} onOpenChange={(open) => { if (!open) dismissPopup(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-2">
              <PopupIcon className="h-7 w-7 text-primary" />
            </div>
            <DialogTitle className="text-lg font-bold">{currentPopup?.title}</DialogTitle>
            <DialogDescription className="text-sm mt-2 whitespace-pre-wrap">
              {currentPopup?.message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button onClick={dismissPopup} className="px-8 font-bold">
              {popupItems.length > 1 && currentPopupIndex < popupItems.length - 1 ? t('dashboard.next') : t('dashboard.gotIt')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
