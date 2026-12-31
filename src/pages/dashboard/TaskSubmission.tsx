import { useState, useEffect, useCallback, useRef } from 'react';
import FitText from '@/components/FitText';

import { useAuth } from '@/context/AuthContext';
import { MEMBERSHIP_LIMITS, MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { toast } from 'sonner';
import { ArrowLeft, DollarSign, Wallet, Clock, Star, Heart, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { getCarouselProducts } from '@/lib/contentStore';
import { addSubmission, loadUserSubmissions, getTodaySubmissions, getUserSubmissions, getPendingProduct, setPendingProduct, clearPendingProduct, fetchPendingProductFromDB, type PendingProduct } from '@/lib/submissionStore';
import { getUpgradeTarget, loadUpgradeTargets } from '@/lib/upgradeStore';
import { fetchProfile, holdFundsForTask, releaseOnHoldFundsToBalance, creditReferrerCloud, type ProfileData } from '@/lib/profileStore';
import { useBalance } from '@/context/BalanceContext';
import { supabase } from '@/integrations/supabase/client';
import { fetchUserTaskAssignment, upsertTaskAssignment, type TaskAssignmentRecord } from '@/lib/taskAssignmentStore';
import { getTaskResetBlocked, getTaskResetGateKey, primeTaskResetBlocked, setTaskResetBlocked } from '@/lib/taskResetGateStore';
import { getAvailableTaskGroups, getTaskGroupProducts, parseTaskGroup, pickRandomTaskGroup, type TaskWarehouseDays } from '@/lib/taskGroups';
import { generateWarehouseForLevelWithEdits } from '@/pages/admin/ProductWarehouse';
import { checkSpinSubmissionGate, getUnclaimedAssignedEvents } from '@/lib/eventSettingsStore';
import { notifyTaskSubmittedForEvents } from '@/lib/eventRewardEvents';

// Required balance per membership level for auto-reset
const MEMBERSHIP_REQUIRED_BALANCE: Record<MembershipLevel, number> = {
  normal: 50,
  silver: 50,
  gold: 50,
  platinum: 50,
  diamond: 50,
};

const brandColors: Record<string, string> = {
  SHEIN: '0 0% 10%',
  Amazon: '33 100% 50%',
  Walmart: '210 80% 45%',
  Alibaba: '25 90% 52%',
  eBay: '0 72% 50%',
  Target: '0 72% 50%',
  Nike: '0 0% 15%',
  Zara: '0 0% 10%',
};

// Get warehouse products for the user's assigned group - loads edits from DB
async function getAssignedProductsFromAssignment(assignment: TaskAssignmentRecord | null, membership: MembershipLevel) {
  if (!assignment?.group) return { products: [], group: '', premiumProduct: null, isValid: false };

  const warehouseDays = await generateWarehouseForLevelWithEdits(membership) as TaskWarehouseDays;
  const parsedGroup = parseTaskGroup(assignment.group);
  const normalizedGroup = parsedGroup?.normalized ?? assignment.group;
  const products = getTaskGroupProducts(warehouseDays, normalizedGroup) as any[];

  return {
    products: products && products.length > 0 ? products : [],
    group: normalizedGroup,
    premiumProduct: assignment.premiumProduct,
    isValid: products.length > 0,
  };
}

const levelConfig: Record<MembershipLevel, { count: number; commission: number }> = {
  normal: { count: 30, commission: 0.5 },
  silver: { count: 35, commission: 0.75 },
  gold: { count: 40, commission: 1 },
  platinum: { count: 45, commission: 1.25 },
  diamond: { count: 50, commission: 1.5 },
};



// A premium combo is "done" only if a premium submission exists at or after
// the admin-assigned position (1-based). Earlier premiums from a previous
// assignment no longer block a newly assigned one.
function isPremiumAlreadySubmitted(userId: string, position: number): boolean {
  const ordered = [...getUserSubmissions(userId)].sort(
    (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
  );
  const startIdx = Math.max(0, (position || 1) - 1);
  return ordered.slice(startIdx).some((s: any) => s.isPremium);
}


// Calculate per-product profit: commission% × price
function calculateProductProfit(
  membership: MembershipLevel,
  productIndex: number,
  _totalProducts: number,
  premiumProduct: any | null,
  _userId: string,
  _group: string,
  productPrice: number = 0,
): { regularProfit: number; premiumProfit: number; isPremiumPos: boolean } {
  const baseComm = levelConfig[membership].commission;

  // Calculate premium combo profit if exists
  const premiumPos = premiumProduct ? (premiumProduct.position || 1) - 1 : -1;
  let premiumTotalProfit = 0;
  if (premiumProduct) {
    const premComm = baseComm * 10;
    premiumTotalProfit = +(premiumProduct.amount * premComm / 100).toFixed(2);
    if (premiumProduct.price2) {
      premiumTotalProfit += +(premiumProduct.price2 * premComm / 100).toFixed(2);
    }
  }

  const isPremiumPos = productIndex === premiumPos;

  if (isPremiumPos) {
    return { regularProfit: 0, premiumProfit: premiumTotalProfit, isPremiumPos: true };
  }

  // Simple: profit = commission% × product price
  const profit = +(productPrice * baseComm / 100).toFixed(2);

  return { regularProfit: Math.max(0.01, profit), premiumProfit: 0, isPremiumPos: false };
}

export default function TaskSubmission() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { balance: globalBalance, onHoldBalance: globalOnHold } = useBalance();
  const skipPendingOnCloseRef = useRef(false);
  const skipPendingRecoveryUntilRef = useRef(0);
  const submissionSyncInFlightRef = useRef(false);

  // Product submission dialog
  const [showProduct, setShowProduct] = useState(false);
  const [currentProductIndex, setCurrentProductIndex] = useState(0);
  const [userRating, setUserRating] = useState(0);
  const [userReview, setUserReview] = useState('');
  const [isSubmittingPending, setIsSubmittingPending] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

   // Snapshot of the product locked at dialog-open time so it never changes mid-submission
  const [lockedProduct, setLockedProduct] = useState<{
    name: string; image: string; cost: number; profit: number; commission: number;
    group: string; isPremium: boolean; productIndex: number;
    // For premium dual-product combos
    secondProduct?: { name: string; image: string; cost: number; profit: number };
  } | null>(null);

  const [cloudProfile, setCloudProfile] = useState<ProfileData | null>(null);
  const [dbAssignment, setDbAssignment] = useState<TaskAssignmentRecord | null>(null);
  const [assignmentLoaded, setAssignmentLoaded] = useState(false);
  const [resetBlocked, setResetBlocked] = useState<boolean | null>(null);
  const [spinGateStatus, setSpinGateStatus] = useState<'checking' | 'clear' | 'blocked' | 'error'>('checking');
  const [spinGatePosition, setSpinGatePosition] = useState<number | null>(null);

  // Force re-render when submissions change
  const [storageVersion, setStorageVersion] = useState(0);
  // DB-backed total submission count for the user
  const [dbSubmittedCount, setDbSubmittedCount] = useState<number | null>(null);
  const effectiveMembership = (cloudProfile?.membership ?? user?.membership ?? 'normal') as MembershipLevel;

  // Load total submission count from DB so it only resets when admin clears records or deletes the task
  const loadSubmissionCount = useCallback(async (userId: string) => {
    const { count, error } = await supabase
      .from('submissions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (error) { console.error('Failed to count submissions:', error); return null; }
    const c = count ?? 0;
    // Cap at membership limit so display never exceeds max
    const membershipCap = MEMBERSHIP_LIMITS[(cloudProfile?.membership ?? user?.membership ?? 'normal') as MembershipLevel];
    const capped = Math.min(c, membershipCap);
    setDbSubmittedCount(capped);
    return capped;
  }, []);

  const syncSubmissionState = useCallback(async () => {
    if (!user || submissionSyncInFlightRef.current) return;

    submissionSyncInFlightRef.current = true;
    try {
      await Promise.all([
        loadUserSubmissions(user.id),
        loadSubmissionCount(user.id),
        fetchPendingProductFromDB(user.id),
      ]);
      setStorageVersion(v => v + 1);
    } finally {
      submissionSyncInFlightRef.current = false;
    }
  }, [user, loadSubmissionCount]);

  const loadCloudProfile = useCallback(async () => {
    if (!user) return null;
    const profile = await fetchProfile(user.id);
    setCloudProfile(profile);
    return profile;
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
    const handleSubmission = () => { void refreshSpinGate(); };
    window.addEventListener('dm-event-claimed', handleSpinClaimed);
    window.addEventListener('dm-task-submitted-for-events', handleSubmission);
    return () => {
      window.removeEventListener('dm-event-claimed', handleSpinClaimed);
      window.removeEventListener('dm-task-submitted-for-events', handleSubmission);
    };
  }, [user, refreshSpinGate]);

  const loadAssignment = useCallback(async () => {
    if (!user) return;
    const assignment = await fetchUserTaskAssignment(user.id);
    setDbAssignment(assignment);
    setAssignmentLoaded(true);
    return assignment;
  }, [user]);

  const loadResetGate = useCallback(async (forceRefresh = false) => {
    if (!user) return false;
    const blocked = await getTaskResetBlocked(user.id, forceRefresh);
    setResetBlocked(blocked);
    primeTaskResetBlocked(user.id, blocked);
    return blocked;
  }, [user]);

  // Auto-create task assignment only when user has no active assignment and admin has already cleared records
  const autoResetRef = useRef(false);
  const tryAutoReset = useCallback(async ({
    assignment,
    balance,
    membership,
    blocked,
  }: {
    assignment: TaskAssignmentRecord | null;
    balance: number;
    membership: MembershipLevel;
    blocked: boolean | null;
  }): Promise<TaskAssignmentRecord | null> => {
    if (!user || autoResetRef.current) return null;

    const membershipLimit = MEMBERSHIP_LIMITS[membership];
    const requiredBalance = MEMBERSHIP_REQUIRED_BALANCE[membership];

    // blocked===null means gate was never set (e.g. older accounts) — treat as unblocked
    if (balance < requiredBalance || blocked === true) return null;

    const submittedCount = getUserSubmissions(user.id).length;
    const warehouseDays = await generateWarehouseForLevelWithEdits(membership) as TaskWarehouseDays;
    const availableGroups = getAvailableTaskGroups(warehouseDays);
    const currentAssignmentProducts = assignment ? getTaskGroupProducts(warehouseDays, assignment.group) as any[] : [];
    const shouldRepairEmptyAssignment = Boolean(assignment && submittedCount === 0 && currentAssignmentProducts.length === 0);

    if (availableGroups.length === 0) return null;

    // Only auto-create when there is no assignment, or repair a broken 0/X assignment with no products.
    if (assignment && !shouldRepairEmptyAssignment) return assignment;

    autoResetRef.current = true;
    try {
      const randomGroup = pickRandomTaskGroup(availableGroups, shouldRepairEmptyAssignment ? assignment?.group : undefined);
      if (!randomGroup) return null;

      const newAssignment = await upsertTaskAssignment({
        userId: user.id,
        userName: user.name || user.username,
        membership,
        maxSubmissions: membershipLimit,
        premiumTasks: 0,
        group: randomGroup,
        premiumProduct: null,
      });

      if (newAssignment) {
        await setTaskResetBlocked(user.id, false);
        primeTaskResetBlocked(user.id, false);
        setResetBlocked(false);
        setDbAssignment(newAssignment);
        setAssignedProducts(getTaskGroupProducts(warehouseDays, randomGroup) as any[]);
        setAssignedGroup(randomGroup);
        setPremiumProduct(newAssignment.premiumProduct ?? null);
        setCurrentProductIndex(0);
        await loadUserSubmissions(user.id);
        setStorageVersion(v => v + 1);
        // Silent assignment — no toast notification to user
      }
      return newAssignment;
    } finally {
      autoResetRef.current = false;
    }
  }, [user]);

  // Pre-load warehouse data on mount so handleStart doesn't wait for DB
  const warehousePreloaded = useRef(false);
  useEffect(() => {
    if (!user || warehousePreloaded.current) return;
    warehousePreloaded.current = true;
    generateWarehouseForLevelWithEdits(effectiveMembership).catch(() => {});
  }, [user, effectiveMembership]);

  useEffect(() => {
    if (!user) return;

    setAssignmentLoaded(false);
    setResetBlocked(null);

    void Promise.all([
      loadCloudProfile(),
      loadAssignment(),
      loadResetGate(true),
      loadUpgradeTargets(),
      loadUserSubmissions(user.id),
      loadSubmissionCount(user.id),
    ]).then(() => {
      setStorageVersion(v => v + 1);
    });
  }, [user, loadCloudProfile, loadAssignment, loadResetGate, loadSubmissionCount]);

  useEffect(() => {
    if (!user) return;

    const runSync = async () => {
      if (document.visibilityState !== 'visible') return;
      await syncSubmissionState();
    };

    void runSync();

    const intervalId = window.setInterval(() => {
      void runSync();
    }, 8000);

    const handleFocus = () => {
      void runSync();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, syncSubmissionState]);

  // Auto-reset: trigger whenever profile or assignment changes
  useEffect(() => {
    if (!user || !assignmentLoaded || resetBlocked === null) return;

    void tryAutoReset({
      assignment: dbAssignment,
      balance: cloudProfile?.balance ?? 0,
      membership: effectiveMembership,
      blocked: resetBlocked,
    });
  }, [user, assignmentLoaded, dbAssignment, cloudProfile?.balance, effectiveMembership, resetBlocked, tryAutoReset, storageVersion]);

  // Realtime subscription for profile balance changes, task assignment changes, and admin reset gate changes
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('task-balance-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `user_id=eq.${user.id}` }, () => {
        loadCloudProfile();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spin_assignments', filter: `user_id=eq.${user.id}` }, () => {
        void refreshSpinGate();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignments', filter: `user_id=eq.${user.id}` }, (payload: any) => {
        // If deleted, clear assignment immediately
        if (payload.eventType === 'DELETE') {
          setDbAssignment(null);
          setAssignmentLoaded(true);
        } else {
          loadAssignment();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings', filter: `key=eq.${getTaskResetGateKey(user.id)}` }, (payload: any) => {
        const nextBlocked = Boolean((payload?.new?.value as { blocked?: boolean } | undefined)?.blocked);
        primeTaskResetBlocked(user.id, nextBlocked);
        setResetBlocked(nextBlocked);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'upgrade_targets', filter: `user_id=eq.${user.id}` }, () => {
        loadUpgradeTargets();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions', filter: `user_id=eq.${user.id}` }, async (payload: any) => {
        await syncSubmissionState();
        // If submissions were deleted (admin clear), also reload assignment
        if (payload.eventType === 'DELETE') {
          loadAssignment();
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pending_products', filter: `user_id=eq.${user.id}` }, async () => {
        await syncSubmissionState();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, loadCloudProfile, loadAssignment, refreshSpinGate, syncSubmissionState]);

  // Keep currentProductIndex in sync with DB submission count
  useEffect(() => {
    if (!user) return;
    // Use DB count if available, fallback to in-memory — capped at membership limit
    const memLimit = MEMBERSHIP_LIMITS[effectiveMembership];
    const count = Math.min(dbSubmittedCount ?? getUserSubmissions(user.id).length, memLimit);
    setCurrentProductIndex(count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageVersion, user?.id, dbSubmittedCount]);

  // Get assigned products for this user from DB assignment (async due to DB edits)
  const [assignedProducts, setAssignedProducts] = useState<any[]>([]);
  const [assignedGroup, setAssignedGroup] = useState('');
  const [premiumProduct, setPremiumProduct] = useState<any>(null);

  useEffect(() => {
    if (!user) {
      setAssignedProducts([]);
      setAssignedGroup('');
      setPremiumProduct(null);
      setDbSubmittedCount(0);
      return;
    }
    if (!dbAssignment) {
      setAssignedProducts([]);
      setAssignedGroup('');
      setPremiumProduct(null);
      return;
    }
    getAssignedProductsFromAssignment(dbAssignment, effectiveMembership).then(result => {
      setAssignedProducts(result.products);
      setAssignedGroup(result.group);
      setPremiumProduct(result.premiumProduct);
    });
    // Reload DB count when assignment changes
    loadSubmissionCount(user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, effectiveMembership, dbAssignment]);

  const carouselProducts = user ? getCarouselProducts(effectiveMembership) : [];
  const userId = user?.id ?? '';

  const membershipLimit = MEMBERSHIP_LIMITS[effectiveMembership];
  const limit = Math.min(dbAssignment?.maxSubmissions ?? membershipLimit, membershipLimit);
  // Use DB-backed count as primary source, fallback to in-memory cache — always capped at limit
  const rawSubmitted = dbSubmittedCount ?? getUserSubmissions(userId).length;
  const submitted = Math.min(rawSubmitted, limit);
  const todaySubmissions = getTodaySubmissions(userId);
  const todayEarnings = todaySubmissions.reduce((sum, s) => sum + s.profit, 0);

  // Use cloud balance with global fallback for instant display
  const balance = cloudProfile?.balance ?? globalBalance;
  const onHold = cloudProfile?.on_hold_balance ?? globalOnHold;

  const currentProduct = assignedProducts[currentProductIndex] || null;
  const cost = currentProduct?.price ?? 0;

  // Premium combo must appear at the position assigned for the user. If the saved
  // position is in the past (e.g. admin assigned position 3 but the user has
  // already submitted past it), still surface the premium on the very next
  // submission so it never gets skipped — but only if no premium submission has
  // been recorded yet for this cycle.
  const hasSubmittedPremium = premiumProduct ? isPremiumAlreadySubmitted(userId, premiumProduct.position || 1) : false;
  const premiumTargetPosition = premiumProduct ? Math.max(premiumProduct.position || 1, currentProductIndex + 1) : 0;
  const isPremiumPosition = !!premiumProduct && !hasSubmittedPremium && (currentProductIndex + 1) === premiumTargetPosition;
  // Use the effective position for profit calculation so the premium row gets
  // the combo commission even when the original assigned position was in the past.
  const effectivePremium = premiumProduct && isPremiumPosition
    ? { ...premiumProduct, position: premiumTargetPosition }
    : premiumProduct;

  // Profit = commission% × price
  const profitCalc = calculateProductProfit(
    effectiveMembership, currentProductIndex, limit,
    effectivePremium, userId, dbAssignment?.group || '', cost
  );

  const commissionRate = levelConfig[effectiveMembership].commission;
  const membershipBaseCommission = levelConfig[effectiveMembership].commission;
  const premiumCommissionRate = isPremiumPosition ? (membershipBaseCommission * 10) : commissionRate;
  const displayName = isPremiumPosition ? premiumProduct.name : (currentProduct?.name || 'Product');
  const displayCost = isPremiumPosition ? premiumProduct.amount : cost;
  const displayProfit = profitCalc.isPremiumPos ? profitCalc.premiumProfit : profitCalc.regularProfit;
  const displayImage = isPremiumPosition ? (premiumProduct.image || currentProduct?.image || '') : (currentProduct?.image || '');

  const pendingProduct = user ? getPendingProduct(userId) : null;

  const buildCurrentPendingSnapshot = useCallback((): PendingProduct | null => {
    if (!user || onHold <= 0) return null;

    const activeGroup = assignedGroup || dbAssignment?.group || '';
    const hasRecoverableProduct = !!currentProduct || !!(premiumProduct && isPremiumPosition);

    if (!activeGroup || !hasRecoverableProduct) return null;

    const isPremium = !!(premiumProduct && isPremiumPosition);
    let secondProductData: PendingProduct['secondProduct'];
    let taskCost = isPremium ? premiumProduct.amount : displayCost;
    let taskProfit = displayProfit;

    if (isPremium && premiumProduct) {
      const p2Cost = premiumProduct.price2 || 0;
      const p1Cost = premiumProduct.price1 || (premiumProduct.amount - p2Cost);
      const totalComboCost = p1Cost + p2Cost;
      const secondProfit = totalComboCost > 0 ? +(displayProfit * p2Cost / totalComboCost).toFixed(2) : 0;

      secondProductData = {
        name: premiumProduct.name2 || 'Product 2',
        image: premiumProduct.image2 || premiumProduct.image || '',
        cost: p2Cost,
        profit: secondProfit,
      };

      taskProfit = displayProfit + secondProfit;
    }

    if (taskCost <= 0) return null;

    return {
      userId: user.id,
      productName: isPremium && premiumProduct ? `${premiumProduct.name} + ${secondProductData?.name || 'Product'}` : displayName,
      productImage: displayImage,
      cost: taskCost,
      commission: isPremium && premiumProduct ? premiumCommissionRate : commissionRate,
      profit: taskProfit,
      group: activeGroup,
      isPremium,
      productIndex: currentProductIndex,
      createdAt: new Date().toISOString(),
      secondProduct: secondProductData,
    };
  }, [
    user,
    onHold,
    assignedGroup,
    dbAssignment?.group,
    currentProduct,
    premiumProduct,
    isPremiumPosition,
    displayCost,
    displayProfit,
    displayName,
    displayImage,
    premiumCommissionRate,
    commissionRate,
    currentProductIndex,
  ]);

  // Check if user has any real task assignment from DB
  const hasAssignment = !!dbAssignment;

  useEffect(() => {
    if (!user || showProduct || isStarting || isSubmitting || pendingProduct) return;
    if (onHold <= 0 || Date.now() < skipPendingRecoveryUntilRef.current) return;

    const recoveredPending = buildCurrentPendingSnapshot();
    if (!recoveredPending) return;

    void setPendingProduct(recoveredPending).then(() => {
      setStorageVersion(v => v + 1);
    });
  }, [user, showProduct, isStarting, isSubmitting, pendingProduct, onHold, buildCurrentPendingSnapshot]);

  if (!user) return null;

  const handleStart = async () => {
    // Prevent double-clicks
    if (isStarting) return;
    setIsStarting(true);

    try {
    // Check if user has an upgrade target set by admin
    const upgradeTarget = getUpgradeTarget(user.id);
    if (upgradeTarget) {
      toast.error(`You must upgrade to ${MEMBERSHIP_LABELS[upgradeTarget.targetLevel]} before you can submit tasks. Go to Activities to upgrade.`, { duration: 6000 });
      return;
    }

    // ── FAST LOCAL CHECK FIRST ──
    const localPending = getPendingProduct(user.id);
    if (localPending) {
      toast.error('You have a pending product on hold. Please submit it from your Records page before starting a new task.', { duration: 6000 });
      return;
    }

    // ── PARALLEL DB CHECKS: fetch profile, pending product, assignment, reset gate all at once ──
    const [freshProfile, dbPending, latestAssignment, latestResetBlocked, latestSubmittedCount] = await Promise.all([
      fetchProfile(user.id),
      fetchPendingProductFromDB(user.id),
      dbAssignment ? Promise.resolve(dbAssignment) : loadAssignment(),
      resetBlocked !== null ? Promise.resolve(resetBlocked) : loadResetGate(true),
      loadSubmissionCount(user.id),
    ]);

    // ── SINGLE-PRODUCT ON-HOLD GUARD ──
    if (dbPending) {
      toast.error('You have a pending product on hold. Please submit it from your Records page before starting a new task.', { duration: 6000 });
      return;
    }
    if (freshProfile && freshProfile.on_hold_balance > 0) {
      toast.error('You already have funds on hold for a pending product. Please submit or resolve it from your Records page first.', { duration: 6000 });
      return;
    }
    // ── NEGATIVE BALANCE GUARD ──
    if (freshProfile && freshProfile.balance < 0) {
      const negativeAmount = Math.abs(freshProfile.balance);
      toast.error(`Your balance is -$${negativeAmount.toFixed(2)}. Please deposit funds to clear your negative balance before starting a new task.`, { duration: 8000 });
      return;
    }
    setCloudProfile(freshProfile);
    const latestProfile = freshProfile;

    const spinGate = await refreshSpinGate();
    if (spinGate.failed) {
      toast.error('Unable to verify your Spin & Win requirement. Submission is locked until the check succeeds.', { duration: 7000 });
      return;
    }
    if (spinGate.blocked) {
      toast.error(`Claim your assigned Spin & Win reward before continuing with product #${spinGate.submissionPosition}.`, { duration: 7000 });
      return;
    }

    setStorageVersion(v => v + 1);

    const liveMembership = (latestProfile?.membership ?? user.membership) as MembershipLevel;
    const liveBalance = Number(latestProfile?.balance ?? globalBalance);
    const liveLimit = Math.min(latestAssignment?.maxSubmissions ?? MEMBERSHIP_LIMITS[liveMembership], MEMBERSHIP_LIMITS[liveMembership]);
    let liveSubmitted = Math.min(latestSubmittedCount ?? getUserSubmissions(user.id).length, liveLimit);
    let liveAssignment = latestAssignment;

    // Use already-cached products if we have them for this assignment
    let liveAssignmentResult = (latestAssignment && assignedProducts.length > 0 && assignedGroup === latestAssignment.group)
      ? { products: assignedProducts, group: assignedGroup, premiumProduct: latestAssignment.premiumProduct ?? null, isValid: true }
      : latestAssignment
        ? await getAssignedProductsFromAssignment(latestAssignment, liveMembership)
        : { products: [], group: '', premiumProduct: null, isValid: false };

    if (latestAssignment) {
      setAssignedProducts(liveAssignmentResult.products);
      setAssignedGroup(liveAssignmentResult.group);
      setPremiumProduct(liveAssignmentResult.premiumProduct);
      setCurrentProductIndex(liveSubmitted);
    }

    // Auto-reset path: no assignment but eligible
    if (!latestAssignment) {
      const requiredBalance = MEMBERSHIP_REQUIRED_BALANCE[liveMembership];
      if (liveBalance < requiredBalance) {
        toast.error('Insufficient funds, please add funds.', { duration: 6000 });
        return;
      } else {
        // If background auto-reset is running, wait for it then re-load
        if (autoResetRef.current) {
          for (let i = 0; i < 15; i++) {
            await new Promise(r => setTimeout(r, 200));
            if (!autoResetRef.current) break;
          }
          const bgAssignment = await loadAssignment();
          if (bgAssignment) {
            liveAssignment = bgAssignment;
            liveAssignmentResult = await getAssignedProductsFromAssignment(bgAssignment, liveMembership);
            liveSubmitted = (await loadSubmissionCount(user.id)) ?? getUserSubmissions(user.id).length;
            setAssignedProducts(liveAssignmentResult.products);
            setAssignedGroup(liveAssignmentResult.group);
            setPremiumProduct(liveAssignmentResult.premiumProduct);
            setCurrentProductIndex(liveSubmitted);
          } else {
            toast.error('Unable to load your task set right now. Please try again.', { duration: 5000 });
            return;
          }
        } else {
          const membershipLimitLocal = MEMBERSHIP_LIMITS[liveMembership];
          const warehouseDays = await generateWarehouseForLevelWithEdits(liveMembership) as TaskWarehouseDays;
          const availableGroups = getAvailableTaskGroups(warehouseDays);
          if (availableGroups.length === 0) {
            toast.error('No tasks available right now. Please contact customer support.', { duration: 5000 });
            return;
          }
          const randomGroup = pickRandomTaskGroup(availableGroups);
          if (!randomGroup) {
            toast.error('Unable to assign tasks. Please try again.', { duration: 5000 });
            return;
          }
          const newAssignment = await upsertTaskAssignment({
            userId: user.id,
            userName: user.name || user.username,
            membership: liveMembership,
            maxSubmissions: membershipLimitLocal,
            premiumTasks: 0,
            group: randomGroup,
            premiumProduct: null,
          });
          if (!newAssignment) {
            toast.error('Unable to create task set. Please try again.', { duration: 5000 });
            return;
          }
          await setTaskResetBlocked(user.id, false);
          primeTaskResetBlocked(user.id, false);
          setResetBlocked(false);
          setDbAssignment(newAssignment);
          liveAssignment = newAssignment;
          const products = getTaskGroupProducts(warehouseDays, randomGroup) as any[];
          liveAssignmentResult = { products, group: randomGroup, premiumProduct: null, isValid: products.length > 0 };
          liveSubmitted = 0;
          setAssignedProducts(products);
          setAssignedGroup(randomGroup);
          setPremiumProduct(null);
          setCurrentProductIndex(0);
          // Silent assignment — no toast notification to user
        }
      }
    }

    // If all tasks completed, admin must clear records first
    if (liveSubmitted >= liveLimit) {
      toast.error(`All products completed! (${liveSubmitted}/${liveLimit}). Please contact admin to reset your records.`, { duration: 6000 });
      return;
    }

    // Repair broken assignment with empty products
    if (liveSubmitted === 0 && liveAssignmentResult.products.length === 0 && !latestResetBlocked && liveBalance >= MEMBERSHIP_REQUIRED_BALANCE[liveMembership]) {
      const repairedAssignment = await tryAutoReset({
        assignment: liveAssignment,
        balance: liveBalance,
        membership: liveMembership,
        blocked: false,
      });
      if (repairedAssignment) {
        liveAssignment = repairedAssignment;
        liveAssignmentResult = await getAssignedProductsFromAssignment(repairedAssignment, liveMembership);
        liveSubmitted = 0;
        setAssignedProducts(liveAssignmentResult.products);
        setAssignedGroup(liveAssignmentResult.group);
        setPremiumProduct(liveAssignmentResult.premiumProduct);
        setCurrentProductIndex(0);
      }
      if (liveAssignmentResult.products.length === 0) {
        toast.error('No tasks available right now. Please contact customer support for assistance.', { duration: 5000 });
        return;
      }
    }

    // Use local variables for product data
    const localProducts = liveAssignmentResult.products as any[];
    const localGroup = liveAssignmentResult.group;
    const localPremium = liveAssignmentResult.premiumProduct as any;
    const localProductIndex = liveSubmitted;
    const localProduct = localProducts[localProductIndex] || null;
    // Resolve the effective premium position so an admin-assigned combo always
    // surfaces at its slot — even if its saved position is in the past.
    const localHasSubmittedPremium = localPremium ? isPremiumAlreadySubmitted(user.id, localPremium.position || 1) : false;
    const localPremiumTargetPos = localPremium ? Math.max(localPremium.position || 1, localProductIndex + 1) : 0;
    const localPremiumDueNow = !!localPremium && !localHasSubmittedPremium && (localProductIndex + 1) === localPremiumTargetPos;

    if (!localProduct && !localPremiumDueNow) {
      toast.error('No tasks available right now. Please contact customer support for assistance.', { duration: 5000 });
      return;
    }

    // ── EVENT/REWARD POSITION GATE ──
    // If admin assigned an event at this exact product position, force the user
    // to claim it before they can submit this product.
    try {
      const unclaimedEvents = await getUnclaimedAssignedEvents(user.id);
      const triggerPosition = localProductIndex + 1; // 1-based
      const gating = unclaimedEvents.find(ev => ev.type === 'checkin' && ev.position === triggerPosition);
      if (gating) {
        const gateProduct = localPremiumDueNow;
        const gateCost = gateProduct ? localPremium.amount : (localProduct?.price ?? 0);
        const gateProfitCalc = calculateProductProfit(
          liveMembership, localProductIndex, liveLimit,
          gateProduct ? { ...localPremium, position: localPremiumTargetPos } : localPremium,
          user.id, localGroup, gateCost,
        );
        const gateBaseComm = levelConfig[liveMembership].commission;
        let gateSecondProduct: { name: string; image: string; cost: number; profit: number } | undefined;

        if (gateProduct) {
          const p2Cost = localPremium.price2 || 0;
          const p1Cost = localPremium.price1 || (localPremium.amount - p2Cost);
          const totalComboCost = p1Cost + p2Cost;
          const p2Profit = totalComboCost > 0 ? +(gateProfitCalc.premiumProfit * p2Cost / totalComboCost).toFixed(2) : 0;
          gateSecondProduct = {
            name: localPremium.name2 || 'Product 2',
            image: localPremium.image2 || localPremium.image || '',
            cost: p2Cost,
            profit: p2Profit,
          };
        }

        await setPendingProduct({
          userId: user.id,
          productName: gateProduct ? `${localPremium.name} + ${gateSecondProduct?.name || 'Product'}` : (localProduct?.name || 'Product'),
          productImage: gateProduct ? (localPremium.image || localProduct?.image || '') : (localProduct?.image || ''),
          cost: gateProduct ? localPremium.amount : gateCost,
          commission: gateProduct ? gateBaseComm * 10 : gateBaseComm,
          profit: gateProduct ? gateProfitCalc.premiumProfit + (gateSecondProduct?.profit || 0) : gateProfitCalc.regularProfit,
          group: localGroup,
          isPremium: !!gateProduct,
          productIndex: localProductIndex,
          createdAt: new Date().toISOString(),
          secondProduct: gateSecondProduct,
        });
        setStorageVersion(v => v + 1);

        const eventLabel = gating.type === 'checkin' ? 'check-in bonus' : 'Spin & Win reward';
        toast.error(
          `You have a ${eventLabel} waiting at product #${triggerPosition}. Please claim it before continuing.`,
          { duration: 6000 }
        );
        // Notify the global EventRewardPopup to re-evaluate so it pops immediately.
        window.dispatchEvent(new CustomEvent('dm-event-assignments-changed'));
        return;
      }
    } catch (err) {
      console.error('Event position gate check failed:', err);
      // Non-fatal — continue with normal flow.
    }

    // Use local variables for all remaining logic
    const localIsPremiumPos = localPremiumDueNow;
    const localCost = localProduct?.price ?? 0;
    const localEffectivePremium = localPremium && localPremiumDueNow
      ? { ...localPremium, position: localPremiumTargetPos }
      : localPremium;
    const localProfitCalc = calculateProductProfit(
      liveMembership, localProductIndex, liveLimit,
      localEffectivePremium, user.id, localGroup, localCost,
    );
    const localCommRate = levelConfig[liveMembership].commission;
    const localMembershipBaseComm = levelConfig[liveMembership].commission;
    const localPremiumCommRate = localIsPremiumPos ? (localMembershipBaseComm * 10) : localCommRate;
    const localDisplayName = localIsPremiumPos ? localPremium.name : (localProduct?.name || 'Product');
    const localDisplayCost = localIsPremiumPos ? localPremium.amount : localCost;
    const localDisplayProfit = localProfitCalc.isPremiumPos ? localProfitCalc.premiumProfit : localProfitCalc.regularProfit;
    const localDisplayImage = localIsPremiumPos ? (localPremium.image || localProduct?.image || '') : (localProduct?.image || '');

    const isPremium = localIsPremiumPos;
    let taskCost = isPremium ? localPremium.amount : localCost;
    let secondProductData: { name: string; image: string; cost: number; profit: number } | undefined;

    if (isPremium) {
      const p2Cost = localPremium.price2 || 0;
      const p1Cost = localPremium.price1 || (localPremium.amount - p2Cost);
      const totalPremProfit = localProfitCalc.premiumProfit;
      const totalComboCost = p1Cost + p2Cost;
      const p2Profit = totalComboCost > 0 ? +(totalPremProfit * p2Cost / totalComboCost).toFixed(2) : 0;
      secondProductData = {
        name: localPremium.name2 || 'Product 2',
        image: localPremium.image2 || localPremium.image || '',
        cost: p2Cost,
        profit: p2Profit,
      };
      taskCost = localPremium.amount;
    }

    // Check if user has sufficient balance
    if (liveBalance < taskCost) {
      await holdFundsForTask(user.id, taskCost);
      await loadCloudProfile();
      
      await setPendingProduct({
        userId: user.id,
        productName: isPremium ? `${localPremium.name} + ${secondProductData?.name || 'Product'}` : localDisplayName,
        productImage: localDisplayImage,
        cost: taskCost,
        commission: isPremium ? localPremiumCommRate : localCommRate,
        profit: isPremium ? localDisplayProfit + (secondProductData?.profit || 0) : localDisplayProfit,
        group: localGroup,
        isPremium: !!isPremium,
        productIndex: localProductIndex,
        createdAt: new Date().toISOString(),
        secondProduct: isPremium && secondProductData ? secondProductData : undefined,
      });
      const negativeAmount = taskCost - liveBalance;
      toast.error(
        `Insufficient balance! Your balance is now -$${negativeAmount.toFixed(2)}. Product is on hold ($${taskCost.toFixed(2)}). Please deposit funds to continue.`,
        { duration: 8000 }
      );
      return;
    }

    // Deduct cost from balance and hold it
    await holdFundsForTask(user.id, taskCost);
    await loadCloudProfile();

    await setPendingProduct({
      userId: user.id,
      productName: isPremium ? `${localPremium.name} + ${secondProductData?.name || 'Product'}` : localDisplayName,
      productImage: localDisplayImage,
      cost: taskCost,
      commission: isPremium ? localPremiumCommRate : localCommRate,
      profit: isPremium ? localDisplayProfit + (secondProductData?.profit || 0) : localDisplayProfit,
      group: localGroup,
      isPremium: !!isPremium,
      productIndex: localProductIndex,
      createdAt: new Date().toISOString(),
      secondProduct: isPremium && secondProductData ? secondProductData : undefined,
    });
    setStorageVersion(v => v + 1);

    // Lock the product snapshot so it can't change while dialog is open
    setLockedProduct({
      name: localDisplayName, image: localDisplayImage, 
      cost: isPremium ? (localPremium.price1 || localPremium.amount) : localDisplayCost,
      profit: localDisplayProfit, commission: isPremium ? localPremiumCommRate : localCommRate,
      group: localGroup, isPremium: !!isPremium, productIndex: localProductIndex,
      secondProduct: secondProductData,
    });
    setIsSubmittingPending(false);
    setUserRating(0);
    setUserReview('');
    setShowProduct(true);
    } finally {
      setIsStarting(false);
    }
  };

  // When user closes the dialog without submitting, keep funds on hold and put product in pending
  const handleDialogClose = (open: boolean) => {
    if (!open && skipPendingOnCloseRef.current) {
      skipPendingOnCloseRef.current = false;
      setShowProduct(false);
      setLockedProduct(null);
      return;
    }

    if (!open && showProduct && !isSubmittingPending) {
      const lp = lockedProduct;
      if (lp && onHold > 0) {
        const existingPending = getPendingProduct(user.id);

        if (!existingPending) {
          void setPendingProduct({
            userId: user.id,
            productName: lp.name,
            productImage: lp.image,
            cost: lp.cost + (lp.secondProduct?.cost || 0),
            commission: lp.commission,
            profit: lp.profit + (lp.secondProduct?.profit || 0),
            group: lp.group,
            isPremium: lp.isPremium,
            productIndex: lp.productIndex,
            createdAt: new Date().toISOString(),
            secondProduct: lp.secondProduct,
          });
        }

        toast.warning('Product moved to Pending. Funds remain on hold until you submit it.');
      }
    }
    setShowProduct(false);
    setLockedProduct(null);
  };

  const creditAndRecord = async (name: string, image: string, pCost: number, pComm: number, pProfit: number, pGroup: string, premium: boolean, returnHeld: boolean) => {
    const createdSubmission = await addSubmission({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      userId: user.id,
      productName: name,
      productImage: image,
      cost: pCost,
      commission: pComm,
      profit: pProfit,
      rating: userRating || undefined,
      review: userReview || undefined,
      submittedAt: new Date().toISOString(),
      group: pGroup,
      isPremium: premium,
    });

    if (!createdSubmission) {
      throw new Error('Failed to record task submission. Please try again.');
    }

    await loadUserSubmissions(user.id);
    // Refresh DB-backed count immediately after submission
    await loadSubmissionCount(user.id);
    notifyTaskSubmittedForEvents();

    // Return held amount + profit to balance via cloud
    try {
      if (returnHeld) {
        await releaseOnHoldFundsToBalance(user.id, pProfit);
        await loadCloudProfile();
      }

      // Credit referrer via cloud (only if referral commission is enabled for this user)
      const profile = await fetchProfile(user.id);
      if (profile?.referred_by) {
        await creditReferrerCloud(profile.referred_by, pProfit, user.id);
      }
    } catch (error) {
      console.error('Post-submission sync failed:', error);
      void loadCloudProfile();
    }

    return createdSubmission;
  };

  const handleSubmitProduct = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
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
        toast.error(`Your balance is -$${Math.abs(freshProfile.balance).toFixed(2)}. Top up your balance before submitting this task.`, { duration: 8000 });
        return;
      }

      skipPendingRecoveryUntilRef.current = Date.now() + 4000;

      if (isSubmittingPending && pendingProduct) {
        await creditAndRecord(pendingProduct.productName, pendingProduct.productImage, pendingProduct.cost, pendingProduct.commission, pendingProduct.profit, pendingProduct.group, pendingProduct.isPremium, true);
        await clearPendingProduct(user.id);
        toast.success(`Pending product submitted! Earned $${pendingProduct.profit.toFixed(2)}`);
      } else if (lockedProduct) {
        const totalProfit = lockedProduct.profit + (lockedProduct.secondProduct?.profit || 0);
        const totalCost = lockedProduct.cost + (lockedProduct.secondProduct?.cost || 0);
        await creditAndRecord(lockedProduct.name, lockedProduct.image, totalCost, lockedProduct.commission, totalProfit, lockedProduct.group, lockedProduct.isPremium, true);
        await clearPendingProduct(user.id);
        toast.success(`Submitted! Earned $${totalProfit.toFixed(2)}`);
      }
      skipPendingOnCloseRef.current = true;
      setShowProduct(false);
      setIsSubmittingPending(false);
      setLockedProduct(null);

      // After submission, use the updated local cache and only refresh what is still needed
      const latestAssignment = await fetchUserTaskAssignment(user.id);
      const latestSubmittedCount = await loadSubmissionCount(user.id);
      if (latestAssignment) {
        const latestLimit = Math.min(latestAssignment.maxSubmissions, MEMBERSHIP_LIMITS[effectiveMembership]);
        if ((latestSubmittedCount ?? getUserSubmissions(user.id).length) >= latestLimit) {
          await setTaskResetBlocked(user.id, true);
          primeTaskResetBlocked(user.id, true);
          setResetBlocked(true);
        }
      }
      setStorageVersion(v => v + 1);
      void loadCloudProfile();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Display values for dialog - use locked snapshot or pending product data
  const dialogName = isSubmittingPending && pendingProduct ? pendingProduct.productName : (lockedProduct?.name ?? displayName);
  const dialogImage = isSubmittingPending && pendingProduct ? pendingProduct.productImage : (lockedProduct?.image ?? displayImage);
  const dialogCost = isSubmittingPending && pendingProduct ? pendingProduct.cost : (lockedProduct?.cost ?? displayCost);
  const dialogProfit = isSubmittingPending && pendingProduct ? pendingProduct.profit : (lockedProduct?.profit ?? displayProfit);
  const dialogCommission = isSubmittingPending && pendingProduct ? pendingProduct.commission : (lockedProduct?.commission ?? commissionRate);

  // Carousel for display
  const scrollProducts = [...carouselProducts, ...carouselProducts];
  const taskSubmitDisabled = isSubmitting || spinGateStatus !== 'clear' || balance < 0;
  const openSpinGate = () => window.dispatchEvent(new CustomEvent('dm-spin-gate-open'));

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-display text-xl font-bold">Starting</h1>
        </div>
        <span className="text-sm font-semibold text-primary">{MEMBERSHIP_LABELS[effectiveMembership]}</span>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-primary/15 py-5 px-4 text-center shadow-md">
          <div className="flex items-center justify-center gap-1.5 mb-2">
            <Wallet className="h-4 w-4 text-primary" />
            <p className="text-xs font-bold uppercase tracking-wider text-primary">Balance</p>
          </div>
          <FitText align="center" className="text-2xl font-black font-display text-foreground tabular-nums">${balance.toFixed(2)}</FitText>
        </div>
        <div className="rounded-xl border-2 py-5 px-4 text-center shadow-md" style={{ borderColor: 'hsl(var(--membership-gold) / 0.3)', background: 'linear-gradient(to bottom right, hsl(var(--membership-gold) / 0.05), hsl(var(--membership-gold) / 0.15))' }}>
          <div className="flex items-center justify-center gap-1.5 mb-2">
            <Clock className="h-4 w-4" style={{ color: 'hsl(var(--membership-gold))' }} />
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'hsl(var(--membership-gold))' }}>On Hold</p>
          </div>
          <FitText align="center" className="text-2xl font-black font-display tabular-nums" style={{ color: 'hsl(var(--membership-gold))' }}>${onHold.toFixed(2)}</FitText>
        </div>
      </div>

      {/* Moving Carousel */}
      <div>
        <h3 className="font-display text-base font-semibold mb-3">Top Rated & Best Selling Products</h3>
        <div className="overflow-hidden rounded-xl border bg-card py-4">
          <div className="product-carousel-track">
            {scrollProducts.map((product, i) => (
              <div
                key={`${product.id}-${i}`}
                className="flex-shrink-0 w-44 mx-3 rounded-xl border bg-card overflow-hidden text-left card-elevated group"
              >
                <div className="relative h-28 overflow-hidden">
                  <img src={product.image} alt={product.title} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110" />
                  <span className="absolute top-1.5 left-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground">
                    {product.tag}
                  </span>
                  <span
                    className="absolute top-1.5 right-1.5 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full text-white"
                    style={{ backgroundColor: `hsl(${brandColors[product.brand] || '0 0% 30%'})` }}
                  >
                    {product.brand}
                  </span>
                </div>
                <div className="p-2.5 space-y-1.5">
                  <p className="text-[11px] font-semibold font-display line-clamp-1">{product.title}</p>
                  <div className="flex items-center gap-1">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span className="text-[10px] font-bold text-foreground">{product.rating}</span>
                    <span className="text-[9px] text-muted-foreground">({(product.reviews / 1000).toFixed(1)}k)</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span className="flex items-center gap-0.5 text-[9px]">
                      <Heart className="h-2.5 w-2.5 fill-destructive text-destructive" />
                      {(product.likes / 1000).toFixed(1)}k
                    </span>
                    <span className="flex items-center gap-0.5 text-[9px]">
                      <Eye className="h-2.5 w-2.5" />
                      {(product.sold / 1000).toFixed(1)}k sold
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-primary">${product.price}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* START Button */}
      {spinGateStatus === 'blocked' && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
          <p className="text-sm font-semibold">Complete your assigned Spin &amp; Win and click “Claim Reward” before continuing with product #{spinGatePosition ?? (currentProductIndex + 1)}.</p>
          <Button type="button" onClick={openSpinGate} className="font-bold">Open Spin &amp; Win</Button>
        </div>
      )}
      {spinGateStatus === 'error' && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center">
          <p className="text-sm font-semibold">We couldn’t verify your Spin &amp; Win assignment. Task submission remains locked.</p>
          <Button type="button" variant="outline" onClick={() => { void refreshSpinGate(); }}>Retry Check</Button>
        </div>
      )}
      {balance < 0 && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center">
          <p className="text-sm font-semibold">Your balance is short by ${Math.abs(balance).toFixed(2)}. Top up before continuing this task.</p>
          <Button type="button" variant="outline" onClick={() => navigate('/dashboard/wallet')}>Go to Wallet</Button>
        </div>
      )}
      <div className="flex justify-center">
        <Button
          onClick={handleStart}
          disabled={isStarting || spinGateStatus !== 'clear' || balance < 0 || (hasAssignment && submitted >= limit)}
          className="rounded-xl py-3 px-8 text-sm font-bold font-display gap-2"
        >
          {isStarting ? 'Loading...' : spinGateStatus === 'checking' ? 'CHECKING SPIN...' : spinGateStatus === 'blocked' ? 'CLAIM SPIN & WIN FIRST' : balance < 0 ? 'TOP UP TO CONTINUE' : `START ${submitted}/${limit}`}
        </Button>
      </div>

      {/* Operating Hours Notice */}
      <div className="rounded-xl border bg-card p-4 space-y-2">
        <h3 className="font-display font-bold text-sm">Operating Hours</h3>
        <p className="text-sm text-muted-foreground">• Users may optimize the Product during the daily operation hours from 10:00 to 22:59</p>
        <div className="rounded-lg border bg-accent/10 p-3 text-center">
          <p className="text-xs text-muted-foreground">
            <strong>Notice:</strong> For further explanation, please click "Support" on the platform to contact our online customer service
          </p>
        </div>
      </div>

      {/* Product Submission Dialog */}
      <Dialog open={showProduct} onOpenChange={handleDialogClose}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[95vh] p-0 overflow-y-auto bg-background border rounded-2xl shadow-xl" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Product Submission</DialogTitle>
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
          {balance < 0 && (
            <div role="alert" className="mx-5 mt-5 flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center">
              <p className="text-sm font-semibold">Your balance is -${Math.abs(balance).toFixed(2)}. Top up before submitting this product.</p>
              <Button type="button" variant="outline" onClick={() => navigate('/dashboard/wallet')}>Go to Wallet</Button>
            </div>
          )}
          {(currentProduct || isSubmittingPending) && (
            <div className="text-center">
              {isSubmittingPending && (
                <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                  <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">⚠ Pending Product</p>
                </div>
              )}

              {/* Premium dual-product layout */}
              {lockedProduct?.secondProduct && !isSubmittingPending ? (
                <>
                  {/* Premium Combo Banner */}
                  <div className="bg-amber-500/10 border-b border-amber-500/20 px-5 py-2">
                    <p className="text-xs font-bold text-amber-600 uppercase tracking-wider">🎁 Premium Combo</p>
                  </div>

                  <h2 className="font-display text-base font-bold pt-4 px-5">
                    {lockedProduct.name} + {lockedProduct.secondProduct.name}
                  </h2>

                  {/* Product 1 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={lockedProduct.image} alt={lockedProduct.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{lockedProduct.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${lockedProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Product 2 */}
                  <div className="px-5 pt-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl overflow-hidden border shadow-md w-24 h-24 flex-shrink-0">
                        <img src={lockedProduct.secondProduct.image} alt={lockedProduct.secondProduct.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="text-left space-y-1 pt-1 flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{lockedProduct.secondProduct.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Cost: <span className="font-bold text-foreground">${lockedProduct.secondProduct.cost.toFixed(2)}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Combined details */}
                  <div className="px-5 pt-3 pb-2 space-y-1">
                    <div className="border-t pt-3 space-y-1">
                      <p className="text-sm text-muted-foreground">
                        Combined Cost: <span className="font-bold text-foreground">${(lockedProduct.cost + lockedProduct.secondProduct.cost).toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Total Profit: <span className="font-bold text-green-600">${(lockedProduct.profit + lockedProduct.secondProduct.profit).toFixed(2)}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Commission: <span className="font-bold text-foreground">{lockedProduct.commission}%</span>
                      </p>
                    </div>
                  </div>

                  <div className="border-t mx-5" />
                  <div className="px-5 pt-3 pb-2">
                    <p className="text-sm text-muted-foreground mb-2">Rating (optional):</p>
                    <div className="flex justify-center gap-1">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button key={star} onClick={() => setUserRating(prev => prev === star ? 0 : star)} className="focus:outline-none">
                          <Star className={`h-6 w-6 transition-colors ${star <= userRating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="px-5 pb-3">
                    <p className="text-sm text-muted-foreground mb-1">Review (optional):</p>
                    <Textarea value={userReview} onChange={e => setUserReview(e.target.value)} placeholder="Share your thoughts..." className="text-sm min-h-[50px]" />
                  </div>

                  {/* Single submit for both */}
                  <div className="px-5 pb-5 pt-1">
                    <Button onClick={handleSubmitProduct} disabled={taskSubmitDisabled} className="w-full font-bold font-display text-sm py-3">
                      {isSubmitting ? 'Submitting...' : spinGateStatus === 'blocked' ? 'Claim Spin & Win First' : balance < 0 ? 'Top Up to Continue' : 'Submit'}
                    </Button>
                  </div>
                </>
              ) : (
                /* Standard single-product layout */
                <>
                  <h2 className="font-display text-xl font-bold pt-6 px-12">{dialogName}</h2>
                  <div className="px-5 pt-5">
                    <div className="mx-auto aspect-square w-full max-w-[28rem] overflow-hidden rounded-2xl border bg-white shadow-md">
                      <img src={dialogImage} alt={dialogName} className="h-full w-full object-contain p-4" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pt-5 text-base text-muted-foreground sm:text-lg">
                    <p>Cost: <span className="font-bold text-foreground">${dialogCost.toFixed(2)}</span></p>
                    <span aria-hidden="true" className="text-muted-foreground/60">•</span>
                    <p>Commission: <span className="font-bold text-foreground">{dialogCommission}%</span></p>
                    <span aria-hidden="true" className="text-muted-foreground/60">•</span>
                    <p>Profit: <span className="font-bold text-emerald-600">${dialogProfit.toFixed(2)}</span></p>
                  </div>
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
                    <Button onClick={handleSubmitProduct} disabled={taskSubmitDisabled} className="h-[4.5rem] w-full rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 font-display text-lg font-bold text-white hover:from-blue-700 hover:to-blue-600">
                      {isSubmitting ? 'Submitting...' : spinGateStatus === 'blocked' ? 'Claim Spin & Win First' : balance < 0 ? 'Top Up to Continue' : 'Submit Task'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
