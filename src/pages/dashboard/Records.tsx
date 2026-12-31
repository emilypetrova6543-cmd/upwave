import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getPendingProduct, getUserSubmissions, getTodaySubmissions, loadUserSubmissions, fetchPendingProductFromDB, clearPendingProduct, addSubmission, type PendingProduct, type ProductSubmissionRecord } from '@/lib/submissionStore';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Star, DollarSign, Package, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { creditReferrerCloud, fetchProfile, releaseOnHoldFundsToBalance, updateProfile, type ProfileData } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { PENDING_PRODUCT_UPDATED_EVENT, SUBMISSIONS_UPDATED_EVENT } from '@/lib/submissionEvents';
import { checkSpinSubmissionGate } from '@/lib/eventSettingsStore';

function areSubmissionListsEqual(current: ProductSubmissionRecord[], next: ProductSubmissionRecord[]) {
  if (current.length !== next.length) return false;

  return current.every((submission, index) => {
    const other = next[index];
    return !!other
      && submission.id === other.id
      && submission.submittedAt === other.submittedAt
      && submission.rating === other.rating
      && submission.review === other.review;
  });
}

function arePendingProductsEqual(current: PendingProduct | null, next: PendingProduct | null) {
  if (!current || !next) return current === next;

  return current.userId === next.userId
    && current.productName === next.productName
    && current.productImage === next.productImage
    && current.cost === next.cost
    && current.commission === next.commission
    && current.profit === next.profit
    && current.group === next.group
    && current.isPremium === next.isPremium
    && current.productIndex === next.productIndex
    && current.createdAt === next.createdAt
    && JSON.stringify(current.secondProduct ?? null) === JSON.stringify(next.secondProduct ?? null);
}

export default function Records() {
  const { user } = useAuth();
  const { balance: globalBalance } = useBalance();
  const [showPendingDialog, setShowPendingDialog] = useState(false);
  const [userRating, setUserRating] = useState(0);
  const [userReview, setUserReview] = useState('');
  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [submissions, setSubmissions] = useState<ProductSubmissionRecord[]>([]);
  const [pendingProduct, setPendingProductState] = useState<PendingProduct | null>(null);
  const [spinGateStatus, setSpinGateStatus] = useState<'checking' | 'clear' | 'blocked' | 'error'>('checking');
  const [spinGatePosition, setSpinGatePosition] = useState<number | null>(null);
  const [submittingPending, setSubmittingPending] = useState(false);
  const navigate = useNavigate();

  const applySubmissions = useCallback((next: ProductSubmissionRecord[]) => {
    setSubmissions(current => areSubmissionListsEqual(current, next) ? current : next);
  }, []);

  const applyPendingProduct = useCallback((next: PendingProduct | null) => {
    setPendingProductState(current => arePendingProductsEqual(current, next) ? current : next);
  }, []);

  const loadProfileData = useCallback(async () => {
    if (!user) return;
    const profile = await fetchProfile(user.id);
    if (profile) setCloudProfile(profile);
  }, [user]);

  const refreshSpinGate = useCallback(async () => {
    if (!user) return { blocked: false, failed: false, submissionPosition: null as number | null };
    setSpinGateStatus('checking');
    try {
      const gate = await checkSpinSubmissionGate(user.id);
      setSpinGatePosition(gate.assignment?.submissionPosition ?? null);
      setSpinGateStatus(gate.blocked ? 'blocked' : 'clear');
      if (gate.blocked) window.dispatchEvent(new CustomEvent('dm-spin-gate-open'));
      return { blocked: gate.blocked, failed: false, submissionPosition: gate.submissionPosition };
    } catch (error) {
      console.error('Failed to validate the Spin & Win submission gate:', error);
      setSpinGatePosition(null);
      setSpinGateStatus('error');
      return { blocked: true, failed: true, submissionPosition: null };
    }
  }, [user]);

  const syncSubmissionsFromCache = useCallback(() => {
    if (!user) return;
    applySubmissions(getUserSubmissions(user.id));
  }, [user, applySubmissions]);

  const syncPendingFromCache = useCallback(() => {
    if (!user) return;
    // Try localStorage first for instant display
    const localPending = getPendingProduct(user.id);
    if (localPending) applyPendingProduct(localPending);
    // Always follow up with authoritative DB fetch
    void fetchPendingProductFromDB(user.id).then(dbPending => {
      if (dbPending) {
        applyPendingProduct(dbPending);
      } else {
        // Only clear if local also has nothing (avoid transient nulls)
        const freshLocal = getPendingProduct(user.id);
        applyPendingProduct(freshLocal ?? null);
      }
    });
  }, [user, applyPendingProduct]);

  const loadSubmissionData = useCallback(async () => {
    if (!user) return;
    const records = await loadUserSubmissions(user.id);
    applySubmissions(records);
  }, [user, applySubmissions]);

  const loadPendingData = useCallback(async () => {
    if (!user) return;
    const dbPending = await fetchPendingProductFromDB(user.id);
    if (dbPending) {
      applyPendingProduct(dbPending);
    } else {
      // Only clear if localStorage also confirms no pending product
      const freshLocal = getPendingProduct(user.id);
      applyPendingProduct(freshLocal ?? null);
    }
  }, [user, applyPendingProduct]);

  useEffect(() => {
    if (!user) return;

    syncSubmissionsFromCache();
    syncPendingFromCache();
    void Promise.all([loadProfileData(), loadSubmissionData(), loadPendingData()]);
  }, [user, syncSubmissionsFromCache, syncPendingFromCache, loadProfileData, loadSubmissionData, loadPendingData]);

  useEffect(() => {
    if (user) void refreshSpinGate();
  }, [user, refreshSpinGate]);

  useEffect(() => {
    if (!user) return;
    const handleSpinClaimed = (event: Event) => {
      const detail = (event as CustomEvent<{ eventType?: string }>).detail;
      if (detail?.eventType !== 'spin') return;
      void Promise.all([
        refreshSpinGate(),
        fetchProfile(user.id, true).then(profile => {
          if (profile) setCloudProfile(profile);
        }),
      ]);
    };
    window.addEventListener('dm-event-claimed', handleSpinClaimed);
    return () => window.removeEventListener('dm-event-claimed', handleSpinClaimed);
  }, [user, refreshSpinGate]);

  useEffect(() => {
    if (!user) return;

    const handleSubmissionEvent: EventListener = (event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== user.id) return;
      syncSubmissionsFromCache();
    };

    const handlePendingEvent: EventListener = (event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== user.id) return;
      // Read localStorage immediately (already written), then verify with DB
      syncPendingFromCache();
    };

    const handleStorage = () => {
      syncPendingFromCache();
      void loadPendingData();
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      syncSubmissionsFromCache();
      syncPendingFromCache();
      void loadSubmissionData();
      void loadPendingData();
    };

    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, handleSubmissionEvent);
    window.addEventListener(PENDING_PRODUCT_UPDATED_EVENT, handlePendingEvent);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, handleSubmissionEvent);
      window.removeEventListener(PENDING_PRODUCT_UPDATED_EVENT, handlePendingEvent);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, syncSubmissionsFromCache, syncPendingFromCache, loadSubmissionData, loadPendingData]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`records-all-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` }, () => {
        void loadProfileData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spin_assignments', filter: `user_id=eq.${user.id}` }, () => {
        void refreshSpinGate();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions', filter: `user_id=eq.${user.id}` }, () => {
        void loadSubmissionData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pending_products', filter: `user_id=eq.${user.id}` }, () => {
        void loadPendingData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadProfileData, loadSubmissionData, loadPendingData, refreshSpinGate]);

  if (!user) return null;

  const todayEarnings = getTodaySubmissions(user.id).reduce((sum, s) => sum + s.profit, 0) + Number(cloudProfile?.today_earnings ?? 0);

  const currentBalance = cloudProfile?.balance ?? globalBalance;
  const hasNegativeBalance = currentBalance < 0;
  const pendingSubmitBlocked = submittingPending || spinGateStatus !== 'clear' || hasNegativeBalance;
  const openSpinGate = () => window.dispatchEvent(new CustomEvent('dm-spin-gate-open'));

  const handleSubmitPending = async () => {
    if (!pendingProduct || submittingPending) return;
    setSubmittingPending(true);
    try {
      const spinGate = await refreshSpinGate();
      if (spinGate.failed) {
        toast.error('Unable to verify your Spin & Win requirement. This task cannot be submitted yet.', { duration: 7000 });
        return;
      }
      if (spinGate.blocked) {
        toast.error(`Spin and claim the assigned reward before submitting product #${spinGate.submissionPosition}.`, { duration: 7000 });
        return;
      }

      const freshProfile = await fetchProfile(user.id, true);
      if (!freshProfile) {
        toast.error('Unable to verify your balance. This task cannot be submitted yet.', { duration: 7000 });
        return;
      }
      setCloudProfile(freshProfile);
      if (freshProfile.balance < 0) {
        toast.error(`Your balance is -$${Math.abs(freshProfile.balance).toFixed(2)}. Top up before submitting this task.`, { duration: 8000 });
        navigate('/dashboard/wallet');
        return;
      }

      const createdSubmission = await addSubmission({
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        userId: user.id,
        productName: pendingProduct.productName,
        productImage: pendingProduct.productImage,
        cost: pendingProduct.cost,
        commission: pendingProduct.commission,
        profit: pendingProduct.profit,
        rating: userRating || undefined,
        review: userReview || undefined,
        submittedAt: new Date().toISOString(),
        group: pendingProduct.group,
        isPremium: pendingProduct.isPremium,
      });
      if (!createdSubmission) {
        toast.error('Unable to submit the pending task right now. Please try again.');
        return;
      }

      applySubmissions(getUserSubmissions(user.id));

      // If negative was cleared, on-hold was already returned to balance — only add profit
      if (freshProfile.negative_cleared) {
        await updateProfile(user.id, {
          balance: freshProfile.balance + pendingProduct.profit,
          negative_cleared: false,
        });
      } else {
        await releaseOnHoldFundsToBalance(user.id, pendingProduct.profit);
      }
      if (freshProfile.referred_by) {
        await creditReferrerCloud(freshProfile.referred_by, pendingProduct.profit, user.id);
      }

      await clearPendingProduct(user.id);
      applyPendingProduct(null);
      toast.success(`Pending product submitted! Earned $${pendingProduct.profit.toFixed(2)}`);
      setShowPendingDialog(false);
      setUserRating(0);
      setUserReview('');
      void loadProfileData();
    } finally {
      setSubmittingPending(false);
    }
  };

  const openPendingSubmit = () => {
    setUserRating(0);
    setUserReview('');
    setShowPendingDialog(true);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl font-bold">Submission Records</h1>
        <p className="text-muted-foreground text-sm mt-1">View all your product submissions</p>
      </div>

      {spinGateStatus === 'blocked' && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
          <p className="text-sm font-semibold">Complete and claim your assigned Spin &amp; Win reward before submitting the pending product at position #{spinGatePosition}.</p>
          <Button type="button" onClick={openSpinGate} className="font-bold">Open Spin &amp; Win</Button>
        </div>
      )}
      {spinGateStatus === 'error' && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center">
          <p className="text-sm font-semibold">We couldn’t verify your Spin &amp; Win assignment. Pending task submission remains locked.</p>
          <Button type="button" variant="outline" onClick={() => { void refreshSpinGate(); }}>Retry Check</Button>
        </div>
      )}

      {/* Summary Stats - 3 columns */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="card-elevated">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Package className="h-4 w-4 text-primary" />
              <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Total Submitted</p>
            </div>
            <p className="text-2xl font-black font-display">{submissions.length}</p>
          </CardContent>
        </Card>

        <Card className={`card-elevated ${pendingProduct ? 'border-amber-500/40' : ''}`}>
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Clock className="h-4 w-4 text-amber-500" />
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Pending</p>
            </div>
            <p className="text-2xl font-black font-display text-amber-500">{pendingProduct ? 1 : 0}</p>
          </CardContent>
        </Card>

        <Card className="card-elevated">
          <CardContent className="pt-4 pb-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <DollarSign className="h-4 w-4 text-green-600" />
              <p className="text-[10px] font-bold uppercase tracking-wider text-green-600">Today's Earnings</p>
            </div>
            <p className="text-2xl font-black font-display text-green-600">${todayEarnings.toFixed(2)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Pending Product Card - Tappable */}
      {pendingProduct && (
        <button onClick={openPendingSubmit} className="w-full text-left">
          <Card className="card-elevated border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 transition-colors cursor-pointer">
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="h-4 w-4 text-amber-500" />
                <p className="text-xs font-bold text-amber-600 uppercase">
                  {pendingProduct.isPremium && pendingProduct.secondProduct ? '🎁 Premium Combo - Tap to submit' : 'Pending - Tap to submit'}
                </p>
              </div>
              {pendingProduct.isPremium && pendingProduct.secondProduct ? (
                <div className="space-y-2">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border">
                      <img src={pendingProduct.productImage} alt="Product 1" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-display text-sm font-bold line-clamp-1">{pendingProduct.productName.split(' + ')[0]}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Cost: <span className="font-semibold text-foreground">${pendingProduct.cost.toFixed(2)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border">
                      <img src={pendingProduct.secondProduct.image} alt="Product 2" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-display text-sm font-bold line-clamp-1">{pendingProduct.secondProduct.name}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Cost: <span className="font-semibold text-foreground">${pendingProduct.secondProduct.cost.toFixed(2)}</span>
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground border-t pt-1">
                    Combined: <span className="font-semibold text-foreground">${(pendingProduct.cost + pendingProduct.secondProduct.cost).toFixed(2)}</span>
                    <span className="mx-1.5">•</span>
                    Profit: <span className="font-semibold text-green-600">${pendingProduct.profit.toFixed(2)}</span>
                  </p>
                  <p className="text-[10px] text-amber-600 font-medium">Tap to submit this premium combo</p>
                </div>
              ) : (
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border">
                    <img src={pendingProduct.productImage} alt={pendingProduct.productName} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-sm font-bold line-clamp-1">{pendingProduct.productName}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Cost: <span className="font-semibold text-foreground">${pendingProduct.cost.toFixed(2)}</span>
                      <span className="mx-1.5">•</span>
                      Profit: <span className="font-semibold text-green-600">${pendingProduct.profit.toFixed(2)}</span>
                    </p>
                    <p className="text-[10px] text-amber-600 mt-1 font-medium">Tap to submit this product</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </button>
      )}

      {/* Submissions List */}
      {submissions.length === 0 && !pendingProduct ? (
        <Card className="card-elevated">
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
            <p className="text-muted-foreground">No submissions yet. Start submitting tasks!</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {submissions.map(sub => (
            <Card key={sub.id} className="card-elevated overflow-hidden">
              <CardContent className="p-0">
                <div className="flex gap-3 p-3">
                  <div className="flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border">
                    <img src={sub.productImage} alt={sub.productName} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm font-bold line-clamp-1">{sub.productName}</h3>
                      {sub.isPremium && (
                        <Badge className="bg-amber-500 text-white text-[9px] shrink-0">Premium</Badge>
                      )}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <p className="text-xs text-muted-foreground">
                        Cost: <span className="font-semibold text-foreground">${sub.cost.toFixed(2)}</span>
                        <span className="mx-2">•</span>
                        Profit: <span className="font-semibold text-green-600">${sub.profit.toFixed(2)}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Commission: {sub.commission}%
                        <span className="mx-2">•</span>
                        Group: {sub.group}
                      </p>
                    </div>
                    {sub.rating && (
                      <div className="flex items-center gap-0.5 mt-1">
                        {[1, 2, 3, 4, 5].map(s => (
                          <Star key={s} className={`h-3 w-3 ${s <= sub.rating! ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/20'}`} />
                        ))}
                      </div>
                    )}
                    {sub.review && (
                      <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2 italic">"{sub.review}"</p>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {new Date(sub.submittedAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pending Submission Dialog */}
      <Dialog open={showPendingDialog} onOpenChange={setShowPendingDialog}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[95vh] p-0 overflow-y-auto bg-background border rounded-2xl shadow-xl" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Pending Product Submission</DialogTitle>
          {spinGateStatus === 'blocked' && (
            <div role="alert" className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
              <p className="text-sm font-semibold">Spin &amp; Win must be completed and its reward claimed before submitting this product.</p>
              <Button type="button" onClick={openSpinGate} className="font-bold">Open Spin &amp; Win</Button>
            </div>
          )}
          {spinGateStatus === 'error' && (
            <div role="alert" className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center">
              <p className="text-sm font-semibold">We couldn’t verify your Spin &amp; Win assignment. Submission remains locked.</p>
              <Button type="button" variant="outline" onClick={() => { void refreshSpinGate(); }}>Retry Check</Button>
            </div>
          )}
          {pendingProduct && (
            <div className="text-center">
              {pendingProduct.isPremium && pendingProduct.secondProduct ? (
                <>
                  <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                    <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">🎁 Premium Combo - Pending</p>
                  </div>
                  <h2 className="font-display text-base font-bold pt-4 px-5">
                    {pendingProduct.productName.split(' + ')[0]} + {pendingProduct.secondProduct.name}
                  </h2>

                  {/* Product 1 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={pendingProduct.productImage} alt="Product 1" className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{pendingProduct.productName.split(' + ')[0]}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${pendingProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Product 2 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={pendingProduct.secondProduct.image} alt="Product 2" className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{pendingProduct.secondProduct.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${pendingProduct.secondProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Combined details */}
                  <div className="px-5 pt-3 pb-2 space-y-1">
                    <div className="border-t pt-3 space-y-1">
                      <p className="text-sm text-muted-foreground">
                        Combined Cost: <span className="font-bold text-foreground">${(pendingProduct.cost + pendingProduct.secondProduct.cost).toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Profit: <span className="font-bold text-green-600">${pendingProduct.profit.toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Commission: <span className="font-bold text-foreground">{pendingProduct.commission}%</span>
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                    <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">⚠ Pending Product</p>
                  </div>
                  <h2 className="font-display text-xl font-bold pt-6 px-12">{pendingProduct.productName}</h2>
                  <div className="px-5 pt-5">
                    <div className="mx-auto aspect-square w-full max-w-[28rem] overflow-hidden rounded-2xl border bg-white shadow-md">
                      <img src={pendingProduct.productImage} alt={pendingProduct.productName} className="h-full w-full object-contain p-4" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pt-5 text-base text-muted-foreground sm:text-lg">
                    <p>Cost: <span className="font-bold text-foreground">${pendingProduct.cost.toFixed(2)}</span></p>
                    <span aria-hidden="true" className="text-muted-foreground/60">•</span>
                    <p>Commission: <span className="font-bold text-foreground">{pendingProduct.commission}%</span></p>
                    <span aria-hidden="true" className="text-muted-foreground/60">•</span>
                    <p>Profit: <span className="font-bold text-emerald-600">${pendingProduct.profit.toFixed(2)}</span></p>
                  </div>
                </>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 px-5 pt-5 pb-4">
                <p className="text-base">Rating (optional):</p>
                <div className="flex justify-center gap-1">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button key={star} type="button" aria-label={`Rate ${star} out of 5 stars`} aria-pressed={star === userRating} onClick={() => setUserRating(prev => prev === star ? 0 : star)} className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Star aria-hidden="true" className={`h-8 w-8 transition-colors ${star <= userRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/50'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="px-5">
                <Textarea value={userReview} onChange={e => setUserReview(e.target.value)} placeholder="Review (optional): Share your thoughts..." className="min-h-[60px] resize-none rounded-xl border-2 bg-background px-4 py-3 text-base" />
              </div>
              <div className="px-5 pt-5 pb-6">
                {hasNegativeBalance ? (
                  <>
                    <p className="text-sm font-bold text-destructive mb-3">
                      Negative Balance: -${Math.abs(currentBalance).toFixed(2)}
                    </p>
                    <Button onClick={handleSubmitPending} className="w-full font-bold font-display text-sm py-3 bg-amber-500 hover:bg-amber-600 text-white">
                      Deposit
                    </Button>
                  </>
                ) : (
                  <Button onClick={handleSubmitPending} disabled={pendingSubmitBlocked} className="h-[4.5rem] w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 font-display text-lg font-bold text-white hover:from-blue-700 hover:to-blue-600">
                    {submittingPending ? 'Submitting...' : spinGateStatus === 'blocked' ? 'Claim Spin & Win First' : spinGateStatus === 'checking' ? 'Checking Spin Requirement...' : spinGateStatus === 'error' ? 'Retry Spin Check' : 'Submit Task'}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
