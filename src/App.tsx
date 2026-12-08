import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sticker,
  Ticket,
  X,
} from 'lucide-react';
import {
  STORAGE_KEY as LEGACY_STORAGE_KEY,
  createEmptyState,
  createSampleState,
} from './data/sampleData';
import { auth, isFirebaseConfigured } from './firebase';
import {
  AccessMode,
  CelebrationEvent,
  JourneyState,
  RewardItem,
  SharedSpaceMetadata,
  SpinTicketEvent,
  SpinTicketEventType,
  StickerLogEntry,
  StorageSyncMode,
  WeightEntry,
} from './types/journey';
import { StickerBoard } from './components/StickerBoard';
import { WeightTracker } from './components/WeightTracker';
import { RewardWheel } from './components/RewardWheel';
import { RewardManager } from './components/RewardManager';
import { StickerImportModal } from './components/StickerImportModal';
import { PinGate } from './components/PinGate';
import { OwnerUnlockModal, PinSettingsModal } from './components/PinAccessModals';
import {
  CelebrationModal,
  ResetModal,
  StickerModal,
  WeightModal,
} from './components/JourneyModals';
import { getNextThreshold, reconcileJourneyState } from './utils/milestones';
import {
  loadActivePinSession,
  lookupPinSpace,
  sanitizeJourneyForFirestore,
  saveActivePinSession,
  subscribeToCloudSpace,
  syncJourneyToSpace,
} from './utils/pinSync';
import { playStampSound, playWinFanfare } from './utils/sound';

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createSpinEvent(
  type: SpinTicketEventType,
  delta: number,
  description: string
): SpinTicketEvent {
  return {
    id: generateId('sh'),
    timestamp: new Date().toISOString(),
    type,
    delta,
    description,
  };
}

function fireConfettiBurst(): void {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  try {
    confetti({
      particleCount: 85,
      spread: 72,
      origin: { y: 0.62 },
      colors: ['#059669', '#EA580C', '#D97706', '#0284C7', '#10B981'],
    });
  } catch {
    // Ignore confetti errors in non-canvas environments
  }
}

interface ToastState {
  message: string;
  tone: 'info' | 'warning';
}

export default function App() {
  // Auth & PIN Access State
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(loadActivePinSession())
  );

  const [accessMode, setAccessMode] = useState<AccessMode>('locked');
  const [activePin, setActivePin] = useState<string>('');
  const [spaceMetadata, setSpaceMetadata] = useState<SharedSpaceMetadata | null>(null);
  const [syncBadge, setSyncBadge] = useState<StorageSyncMode>('local');
  const [isSyncing, setIsSyncing] = useState(false);
  const [showHeaderPin, setShowHeaderPin] = useState(false);

  // Journey State & Modals
  const [state, setState] = useState<JourneyState>(() => createEmptyState());
  const [ownerMutationSeq, setOwnerMutationSeq] = useState(0);
  const lastSyncedSeqRef = useRef(0);

  const [stickerModalOpen, setStickerModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [editingWeight, setEditingWeight] = useState<WeightEntry | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [ownerUnlockOpen, setOwnerUnlockOpen] = useState(false);
  const [pinSettingsOpen, setPinSettingsOpen] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [justCompletedCard, setJustCompletedCard] = useState(false);

  const showToast = useCallback((message: string, tone: 'info' | 'warning' = 'info') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Firebase Auth listener
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Restore active tab session on page reload (after authReady)
  useEffect(() => {
    if (!authReady) return;
    const cached = loadActivePinSession();
    if (!cached) {
      setRestoringSession(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const result = await lookupPinSpace(cached.pin);
        if (cancelled) return;
        if (!result.found) {
          saveActivePinSession(null);
          setAccessMode('locked');
          return;
        }
        setActivePin(cached.pin);
        setSpaceMetadata(result.metadata);
        setState(result.journey);
        setSyncBadge(result.metadata.source);

        // Enforce owner verification for Cloud-backed sessions on reload
        if (cached.mode === 'owner') {
          if (
            result.metadata.source === 'cloud' &&
            (!auth.currentUser || auth.currentUser.uid !== result.metadata.ownerUid)
          ) {
            setAccessMode('viewer');
            saveActivePinSession({
              pin: cached.pin,
              shareKey: result.shareKey,
              mode: 'viewer',
            });
          } else {
            setAccessMode('owner');
          }
        } else {
          setAccessMode('viewer');
        }
      } catch {
        if (!cancelled) {
          setAccessMode('locked');
        }
      } finally {
        if (!cancelled) {
          setRestoringSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady]);

  // Real-time Firestore listener when unlocked on a Cloud-synced space
  useEffect(() => {
    if (
      accessMode === 'locked' ||
      !spaceMetadata ||
      spaceMetadata.source !== 'cloud' ||
      !isFirebaseConfigured
    ) {
      return;
    }

    const unsubscribe = subscribeToCloudSpace(
      spaceMetadata.shareKey,
      (remoteJourney, remoteMeta) => {
        setState((prev) => {
          const prevStr = JSON.stringify(prev);
          const nextStr = JSON.stringify(remoteJourney);
          return prevStr === nextStr ? prev : remoteJourney;
        });
        setSpaceMetadata((prev) => (prev ? { ...prev, ...remoteMeta } : prev));
        setSyncBadge('cloud');
      },
      () => {
        showToast('This shared PIN was changed or removed by its owner.', 'warning');
        saveActivePinSession(null);
        setAccessMode('locked');
        setActivePin('');
        setSpaceMetadata(null);
      },
      () => {
        setSyncBadge('local');
      }
    );

    return unsubscribe;
  }, [accessMode, spaceMetadata?.shareKey, spaceMetadata?.source, showToast]);

  // Sync owner mutations to Firestore + localStorage per PIN
  useEffect(() => {
    if (
      accessMode !== 'owner' ||
      !spaceMetadata ||
      ownerMutationSeq === 0 ||
      ownerMutationSeq === lastSyncedSeqRef.current
    ) {
      return;
    }
    lastSyncedSeqRef.current = ownerMutationSeq;

    let cancelled = false;
    setIsSyncing(true);
    void (async () => {
      try {
        const resultMode = await syncJourneyToSpace(spaceMetadata, state);
        if (!cancelled) {
          setSyncBadge(resultMode);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncBadge('local');
          showToast(
            err instanceof Error
              ? `Cloud sync paused (${err.message}); saved to local fallback.`
              : 'Cloud sync failed; saved to local fallback.',
            'warning'
          );
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ownerMutationSeq, accessMode, spaceMetadata, state, showToast]);

  const readOnly = accessMode !== 'owner';

  const currentWeight = useMemo<number | null>(() => {
    if (state.weights.length === 0) return state.startingWeight;
    const sorted = [...state.weights].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt - b.createdAt;
    });
    return sorted[sorted.length - 1].weight;
  }, [state.weights, state.startingWeight]);

  const totalLostKg = useMemo<number | null>(() => {
    if (currentWeight === null || state.startingWeight === null) return null;
    return Number((state.startingWeight - currentWeight).toFixed(1));
  }, [currentWeight, state.startingWeight]);

  const nextWeightThreshold = useMemo(
    () => getNextThreshold(state.startingWeight, state.rewardedThresholds),
    [state.startingWeight, state.rewardedThresholds]
  );

  // Unlock callback from PinGate
  const handleUnlockFromGate = useCallback(
    (params: {
      pin: string;
      journey: JourneyState;
      metadata: SharedSpaceMetadata;
      mode: 'viewer' | 'owner';
      offlineFallback?: boolean;
    }) => {
      setActivePin(params.pin);
      setSpaceMetadata(params.metadata);
      setState(params.journey);
      setAccessMode(params.mode);
      setSyncBadge(params.metadata.source);
      setShowHeaderPin(false);
      saveActivePinSession({
        pin: params.pin,
        shareKey: params.metadata.shareKey,
        mode: params.mode,
      });

      if (params.offlineFallback) {
        showToast(
          'Offline or cloud unreachable — loaded cached data in Local-only fallback mode.',
          'warning'
        );
      } else if (params.mode === 'viewer') {
        showToast(
          `Unlocked "${params.metadata.displayLabel}" in Shared Viewer Mode (Read-Only).`
        );
      } else {
        showToast(
          `Unlocked "${params.metadata.displayLabel}" in Owner / Editor Mode (${
            params.metadata.source === 'cloud' ? 'Cloud Synced' : 'Local Fallback'
          }).`
        );
      }
    },
    [showToast]
  );

  const handleLockAndSwitchPin = useCallback(() => {
    saveActivePinSession(null);
    setAccessMode('locked');
    setActivePin('');
    setSpaceMetadata(null);
    setState(createEmptyState());
    setShowHeaderPin(false);
    setEditingWeight(null);
    setStickerModalOpen(false);
    setImportModalOpen(false);
    setWeightModalOpen(false);
    setResetModalOpen(false);
    setOwnerUnlockOpen(false);
    setPinSettingsOpen(false);
    setCelebration(null);
  }, []);

  const handleSwitchToViewer = useCallback(() => {
    if (!spaceMetadata) return;
    setAccessMode('viewer');
    saveActivePinSession({
      pin: activePin,
      shareKey: spaceMetadata.shareKey,
      mode: 'viewer',
    });
    showToast('Switched to Read-Only Viewer Mode.');
  }, [activePin, spaceMetadata, showToast]);

  const handleOwnerUnlocked = useCallback(() => {
    if (!spaceMetadata) return;
    setAccessMode('owner');
    saveActivePinSession({
      pin: activePin,
      shareKey: spaceMetadata.shareKey,
      mode: 'owner',
    });
    showToast('Owner / Editor Mode unlocked. All changes sync automatically.');
  }, [activePin, spaceMetadata, showToast]);

  const handlePinSettingsUpdated = useCallback(
    (nextPin: string, nextMeta: SharedSpaceMetadata) => {
      setActivePin(nextPin);
      setSpaceMetadata(nextMeta);
      setSyncBadge(nextMeta.source);
      saveActivePinSession({
        pin: nextPin,
        shareKey: nextMeta.shareKey,
        mode: 'owner',
      });
      showToast(
        nextPin !== activePin
          ? `Share PIN updated to ${nextPin} (${
              nextMeta.source === 'cloud' ? 'Cloud Shared Storage' : 'Local Fallback'
            }).`
          : nextMeta.source === 'cloud'
            ? 'Synced cleanly with Cloud Shared Storage.'
            : 'PIN & space settings updated.'
      );
    },
    [activePin, showToast]
  );

  // Single-source-of-truth reconciler + Spin Ticket History tracking
  const applyReconciledUpdate = useCallback(
    (
      buildCandidate: (prev: JourneyState) => JourneyState,
      context: {
        actionLabel: string;
        addedCount?: number;
        loggedWeight?: number;
        isDeletionOrEdit?: boolean;
        importedFileName?: string;
        importedCount?: number;
      }
    ) => {
      if (readOnly) return;

      const candidate = buildCandidate(state);
      const reconciled = reconcileJourneyState(candidate);

      const weightTicketDelta = reconciled.ticketsFromWeight - state.ticketsFromWeight;
      const stickerTicketDelta = reconciled.ticketsFromStickers - state.ticketsFromStickers;
      const totalEarnedBefore = state.ticketsFromStickers + state.ticketsFromWeight;
      const totalEarnedAfter = reconciled.ticketsFromStickers + reconciled.ticketsFromWeight;
      const spinDelta = reconciled.availableSpins - state.availableSpins;
      const isOverdrawn = reconciled.spinsUsed > totalEarnedAfter;

      const newEvents: SpinTicketEvent[] = [];

      if (weightTicketDelta > 0) {
        const newlyCrossed = reconciled.rewardedThresholds.filter(
          (t) => !state.rewardedThresholds.includes(t)
        );
        if (newlyCrossed.length > 0) {
          newlyCrossed.forEach((t) => {
            const desc =
              context.loggedWeight !== undefined
                ? `Weight ${context.loggedWeight.toFixed(1)} kg dropped < ${t.toFixed(1)} kg`
                : `Weight dropped < ${t.toFixed(1)} kg threshold`;
            newEvents.unshift(createSpinEvent('weight_milestone', 1, desc));
          });
        } else {
          newEvents.unshift(
            createSpinEvent(
              'weight_milestone',
              weightTicketDelta,
              `Crossed ${weightTicketDelta} weight ${
                weightTicketDelta === 1 ? 'threshold' : 'thresholds'
              }`
            )
          );
        }
      } else if (weightTicketDelta < 0) {
        newEvents.unshift(
          createSpinEvent(
            'adjustment',
            weightTicketDelta,
            `${context.actionLabel}: weight tickets adjusted (${state.ticketsFromWeight} → ${reconciled.ticketsFromWeight})`
          )
        );
      }

      if (stickerTicketDelta > 0) {
        newEvents.unshift(
          createSpinEvent(
            'sticker_milestone',
            stickerTicketDelta,
            context.importedFileName
              ? `Imported stickers reached ${reconciled.totalStickers} total (+${stickerTicketDelta} ${
                  stickerTicketDelta === 1 ? 'ticket' : 'tickets'
                })`
              : `Reached ${reconciled.totalStickers} stickers (+${stickerTicketDelta} ${
                  stickerTicketDelta === 1 ? 'ticket' : 'tickets'
                })`
          )
        );
      } else if (stickerTicketDelta < 0) {
        newEvents.unshift(
          createSpinEvent(
            'adjustment',
            stickerTicketDelta,
            `${context.actionLabel}: sticker tickets adjusted (${state.ticketsFromStickers} → ${reconciled.ticketsFromStickers})`
          )
        );
      }

      const next: JourneyState =
        newEvents.length > 0
          ? {
              ...reconciled,
              spinHistory: [...newEvents, ...reconciled.spinHistory],
            }
          : reconciled;

      setState(next);
      setOwnerMutationSeq((v) => v + 1);

      if (weightTicketDelta > 0) {
        const newlyCrossed = next.rewardedThresholds.filter(
          (t) => !state.rewardedThresholds.includes(t)
        );
        const thresholdListText =
          newlyCrossed.length > 0
            ? newlyCrossed.map((t) => `< ${t.toFixed(1)} kg`).join(', ')
            : `${weightTicketDelta} threshold(s)`;

        setJustCompletedCard(true);
        window.setTimeout(() => setJustCompletedCard(false), 1600);
        fireConfettiBurst();
        playWinFanfare(next.soundEnabled);

        if (context.loggedWeight !== undefined) {
          setCelebration({
            id: generateId('cel'),
            type: 'weight',
            title:
              weightTicketDelta === 1
                ? 'Weight Spin Ticket Unlocked!'
                : `${weightTicketDelta} Spin Tickets Unlocked!`,
            subtitle: `Weight ${context.loggedWeight.toFixed(1)} kg dropped ${thresholdListText}.`,
            spinsEarned: weightTicketDelta,
          });
        }

        showToast(
          isOverdrawn
            ? `Crossed ${thresholdListText}: +${weightTicketDelta} weight ticket earned, but spins remain clamped to 0 (${next.spinsUsed} used > ${totalEarnedAfter} earned).`
            : `Crossed ${thresholdListText}: +${weightTicketDelta} spin ${
                weightTicketDelta === 1 ? 'ticket' : 'tickets'
              } added (${next.availableSpins} available)!`,
          isOverdrawn ? 'warning' : 'info'
        );
        return;
      }

      if (stickerTicketDelta > 0) {
        setJustCompletedCard(true);
        window.setTimeout(() => setJustCompletedCard(false), 1600);
        fireConfettiBurst();
        playWinFanfare(next.soundEnabled);

        setCelebration({
          id: generateId('cel'),
          type: 'sticker',
          title: `Card #${next.ticketsFromStickers} Complete!`,
          subtitle: `You reached ${next.totalStickers} stickers and earned +${stickerTicketDelta} spin ${
            stickerTicketDelta === 1 ? 'ticket' : 'tickets'
          }.`,
          spinsEarned: stickerTicketDelta,
        });

        showToast(
          isOverdrawn
            ? `Reached ${next.totalStickers} stickers (+${stickerTicketDelta} ticket), spins remain 0 due to prior usage.`
            : `+${stickerTicketDelta} spin ${
                stickerTicketDelta === 1 ? 'ticket' : 'tickets'
              } unlocked (${next.availableSpins} available)!`,
          isOverdrawn ? 'warning' : 'info'
        );
        return;
      }

      if ((context.addedCount && context.addedCount > 0) || context.importedFileName) {
        playStampSound(next.soundEnabled);
        if (isOverdrawn) {
          const neededForNext =
            (next.spinsUsed - next.ticketsFromWeight + 1) * 15 - next.totalStickers;
          showToast(
            `${context.actionLabel} (${next.totalStickers} total stickers). ${Math.max(
              1,
              neededForNext
            )} more stickers or a weight milestone needed for your next usable spin.`,
            'warning'
          );
        } else {
          const remaining = 15 - (next.totalStickers % 15);
          const countAdded = context.importedCount ?? context.addedCount ?? 0;
          showToast(
            context.importedFileName
              ? `${context.actionLabel} (+${countAdded} stickers, ${next.totalStickers} total). ${remaining} more until next sticker spin.`
              : `+${countAdded} ${countAdded === 1 ? 'sticker' : 'stickers'} added! ${remaining} more until your next spin.`
          );
        }
        return;
      }

      if (totalEarnedAfter < totalEarnedBefore || spinDelta < 0) {
        if (isOverdrawn) {
          showToast(
            `${context.actionLabel}: Earned tickets updated (${totalEarnedBefore} → ${totalEarnedAfter}). Available spins clamped to 0 (${next.spinsUsed} used).`,
            'warning'
          );
        } else {
          showToast(
            `${context.actionLabel}: Available spins adjusted (${state.availableSpins} → ${next.availableSpins}).`,
            'warning'
          );
        }
        return;
      }

      showToast(`${context.actionLabel}.`);
    },
    [readOnly, state, showToast]
  );

  // Add Daily Stickers
  const handleAddStickers = useCallback(
    (date: string, count: number, note: string) => {
      if (readOnly) return;
      const safeCount = Math.min(20, Math.max(1, Math.floor(count) || 1));
      const newEntry: StickerLogEntry = {
        id: generateId('sl'),
        date,
        count: safeCount,
        note,
        createdAt: Date.now(),
      };

      applyReconciledUpdate(
        (prev) => ({
          ...prev,
          stickerLogs: [newEntry, ...prev.stickerLogs],
        }),
        { actionLabel: 'Stickers added', addedCount: safeCount }
      );
    },
    [readOnly, applyReconciledUpdate]
  );

  // Import Stickers from Excel / CSV
  const handleImportStickers = useCallback(
    (
      rows: Array<{ date: string; count: number }>,
      mode: 'append' | 'replace',
      fileName: string
    ) => {
      if (readOnly) return;
      const baseTime = Date.now();
      const importedEntries: StickerLogEntry[] = rows.map((row, index) => ({
        id: generateId(`imp_${index}`),
        date: row.date,
        count: row.count,
        note: `Imported from ${fileName}`,
        createdAt: baseTime - index,
      }));
      const importedCount = importedEntries.reduce((sum, entry) => sum + entry.count, 0);

      applyReconciledUpdate(
        (prev) => ({
          ...prev,
          stickerLogs:
            mode === 'replace'
              ? importedEntries
              : [...importedEntries, ...prev.stickerLogs],
        }),
        {
          actionLabel:
            mode === 'replace'
              ? `Replaced sticker logs from ${fileName}`
              : `Imported ${rows.length} rows from ${fileName}`,
          importedFileName: fileName,
          importedCount,
        }
      );
    },
    [readOnly, applyReconciledUpdate]
  );

  const handleDeleteStickerLog = useCallback(
    (id: string) => {
      if (readOnly) return;
      applyReconciledUpdate(
        (prev) => ({
          ...prev,
          stickerLogs: prev.stickerLogs.filter((s) => s.id !== id),
        }),
        { actionLabel: 'Sticker log deleted', isDeletionOrEdit: true }
      );
    },
    [readOnly, applyReconciledUpdate]
  );

  const handleSaveWeight = useCallback(
    (weight: number, date: string, note: string, editId?: string) => {
      if (readOnly) return;
      if (editId) {
        applyReconciledUpdate(
          (prev) => ({
            ...prev,
            weights: prev.weights.map((w) =>
              w.id === editId ? { ...w, weight, date, note } : w
            ),
          }),
          {
            actionLabel: 'Weight entry updated',
            loggedWeight: weight,
            isDeletionOrEdit: true,
          }
        );
      } else {
        const newWeight: WeightEntry = {
          id: generateId('w'),
          date,
          weight,
          note,
          createdAt: Date.now(),
        };
        applyReconciledUpdate(
          (prev) => ({
            ...prev,
            weights: [...prev.weights, newWeight],
          }),
          { actionLabel: `Logged weight ${weight.toFixed(1)} kg`, loggedWeight: weight }
        );
      }
    },
    [readOnly, applyReconciledUpdate]
  );

  const handleDeleteWeight = useCallback(
    (id: string) => {
      if (readOnly) return;
      applyReconciledUpdate(
        (prev) => ({
          ...prev,
          weights: prev.weights.filter((w) => w.id !== id),
        }),
        { actionLabel: 'Weight entry deleted', isDeletionOrEdit: true }
      );
    },
    [readOnly, applyReconciledUpdate]
  );

  const handleUpdateTargets = useCallback(
    (startingWeight: number, goalWeight: number | null) => {
      if (readOnly) return;
      applyReconciledUpdate(
        (prev) => ({
          ...prev,
          startingWeight,
          goalWeight,
        }),
        { actionLabel: 'Weight targets updated', isDeletionOrEdit: true }
      );
    },
    [readOnly, applyReconciledUpdate]
  );

  // Reward Wheel Handlers
  const handleConsumeSpin = useCallback(() => {
    if (readOnly) return;
    setState((prev) => {
      const spinEvent = createSpinEvent('spin_used', -1, 'Spun Reward Wheel');
      return reconcileJourneyState({
        ...prev,
        spinsUsed: prev.spinsUsed + 1,
        spinHistory: [spinEvent, ...prev.spinHistory],
      });
    });
    setOwnerMutationSeq((v) => v + 1);
  }, [readOnly]);

  const handleWinReward = useCallback(
    (reward: RewardItem) => {
      if (readOnly) return;
      fireConfettiBurst();
      playWinFanfare(state.soundEnabled);

      setState((prev) => {
        let updatedLatestSpin = false;
        const nextSpinHistory = prev.spinHistory.map((ev) => {
          if (
            !updatedLatestSpin &&
            ev.type === 'spin_used' &&
            ev.description === 'Spun Reward Wheel'
          ) {
            updatedLatestSpin = true;
            return {
              ...ev,
              description: `Spun Reward Wheel (Won: ${reward.title})`,
            };
          }
          return ev;
        });

        return {
          ...prev,
          spinHistory: nextSpinHistory,
          wonRewards: [
            {
              id: generateId('won'),
              rewardId: reward.id,
              title: reward.title,
              color: reward.color,
              wonAt: new Date().toISOString(),
              claimed: false,
            },
            ...prev.wonRewards,
          ],
        };
      });
      setOwnerMutationSeq((v) => v + 1);

      setCelebration({
        id: generateId('win'),
        type: 'win',
        title: reward.title,
        subtitle:
          'Congratulations! This reward has been saved to your Won Rewards History so you can redeem it whenever you are ready.',
      });
    },
    [readOnly, state.soundEnabled]
  );

  const handleAddReward = useCallback(
    (title: string, color: string) => {
      if (readOnly) return;
      setState((prev) => ({
        ...prev,
        rewards: [...prev.rewards, { id: generateId('r'), title, color, active: true }],
      }));
      setOwnerMutationSeq((v) => v + 1);
    },
    [readOnly]
  );

  const handleUpdateReward = useCallback(
    (id: string, updates: Partial<Pick<RewardItem, 'title' | 'color' | 'active'>>) => {
      if (readOnly) return;
      setState((prev) => ({
        ...prev,
        rewards: prev.rewards.map((r) => (r.id === id ? { ...r, ...updates } : r)),
      }));
      setOwnerMutationSeq((v) => v + 1);
    },
    [readOnly]
  );

  const handleDeleteReward = useCallback(
    (id: string) => {
      if (readOnly) return;
      setState((prev) => ({
        ...prev,
        rewards: prev.rewards.filter((r) => r.id !== id),
      }));
      setOwnerMutationSeq((v) => v + 1);
    },
    [readOnly]
  );

  const handleToggleWonClaimed = useCallback(
    (id: string) => {
      if (readOnly) return;
      setState((prev) => ({
        ...prev,
        wonRewards: prev.wonRewards.map((w) =>
          w.id === id ? { ...w, claimed: !w.claimed } : w
        ),
      }));
      setOwnerMutationSeq((v) => v + 1);
    },
    [readOnly]
  );

  const handleDeleteWonReward = useCallback(
    (id: string) => {
      if (readOnly) return;
      setState((prev) => ({
        ...prev,
        wonRewards: prev.wonRewards.filter((w) => w.id !== id),
      }));
      setOwnerMutationSeq((v) => v + 1);
    },
    [readOnly]
  );

  const handleLoadSampleData = useCallback(() => {
    if (readOnly) return;
    setState(createSampleState());
    setJustCompletedCard(false);
    setEditingWeight(null);
    setOwnerMutationSeq((v) => v + 1);
    showToast('Sample journey loaded (14/15 stickers, 3 weight tickets, 2 available spins).');
  }, [readOnly, showToast]);

  const handleClearData = useCallback(() => {
    if (readOnly) return;
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    setState(sanitizeJourneyForFirestore(createEmptyState()));
    setJustCompletedCard(false);
    setEditingWeight(null);
    setOwnerMutationSeq((v) => v + 1);
    showToast(
      'All data, including weight logs, stickers, rewards, and spin history, has been cleared.'
    );
  }, [readOnly, showToast]);

  const handleOpenAddWeight = useCallback(() => {
    if (readOnly) return;
    setEditingWeight(null);
    setWeightModalOpen(true);
  }, [readOnly]);

  const handleOpenEditWeight = useCallback(
    (entry: WeightEntry) => {
      if (readOnly) return;
      setEditingWeight(entry);
      setWeightModalOpen(true);
    },
    [readOnly]
  );

  // Loading state while auth / session restores
  if (!authReady || restoringSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-sm font-medium text-slate-500">Loading FitSpin...</div>
      </div>
    );
  }

  // PIN Gate Screen
  if (accessMode === 'locked' || !spaceMetadata) {
    return <PinGate currentUser={currentUser} onUnlockSpace={handleUnlockFromGate} />;
  }

  const totalEarnedTickets = state.ticketsFromStickers + state.ticketsFromWeight;
  const isSpinsOverdrawn = state.spinsUsed > totalEarnedTickets;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar: Clean 3-Zone Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#"
            className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            FitSpin
          </a>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#sticker-board"
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Sticker Board
            </a>
            <a
              href="#weight-tracker"
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Weight Log
            </a>
            <a
              href="#reward-wheel"
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Reward Wheel
            </a>
            <a
              href="#prize-table"
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Prize Table
            </a>
          </nav>

          {/* Zone 3: Lock / Switch PIN + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLockAndSwitchPin}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Lock / Switch PIN
            </button>

            {readOnly ? (
              <button
                type="button"
                onClick={() => setOwnerUnlockOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Unlock Owner
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStickerModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Log Stickers
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Shared PIN & Cloud Sync Control Strip */}
        <section
          aria-label="PIN Access and Sync Status"
          className={`border rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            readOnly
              ? 'bg-slate-100/80 border-slate-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="font-bold text-slate-900">{spaceMetadata.displayLabel}</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-semibold ${
                readOnly ? 'text-slate-700' : 'text-emerald-700'
              }`}
            >
              {readOnly ? 'Shared Viewer Mode (Read-Only)' : 'Owner / Editor Mode'}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-num text-slate-700">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              PIN: <span className="font-bold">{showHeaderPin ? activePin : '••••'}</span>
              <button
                type="button"
                onClick={() => setShowHeaderPin((v) => !v)}
                aria-label={showHeaderPin ? 'Hide active PIN' : 'Show active PIN'}
                className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                {showHeaderPin ? (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                syncBadge === 'cloud' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {syncBadge === 'cloud' ? (
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {isSyncing
                ? 'Syncing to Cloud...'
                : syncBadge === 'cloud'
                  ? 'Cloud Shared Storage'
                  : 'Local-only fallback'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {readOnly ? (
              <button
                type="button"
                onClick={() => setOwnerUnlockOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Unlock Owner to Edit
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPinSettingsOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  PIN &amp; Sync Settings
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToViewer}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Preview Viewer Mode
                </button>
              </>
            )}
          </div>
        </section>

        {/* Top Summary Bar */}
        <section
          aria-label="Journey Summary"
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 items-center">
            {/* Metric 1: Total Stickers */}
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                <Sticker className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500">Total Stickers</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold font-mono-num text-slate-900">
                    {state.totalStickers}
                  </span>
                  <span className="text-xs font-mono-num text-emerald-700 font-semibold">
                    {state.totalStickers % 15}/15 on card
                  </span>
                </div>
              </div>
            </div>

            {/* Metric 2: Weight & Total Lost */}
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <Scale className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500">Current Weight</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold font-mono-num text-slate-900">
                    {currentWeight !== null ? `${currentWeight.toFixed(1)} kg` : '—'}
                  </span>
                  {totalLostKg !== null ? (
                    <span
                      className={`text-xs font-mono-num font-semibold ${
                        totalLostKg >= 0 ? 'text-emerald-700' : 'text-orange-600'
                      }`}
                    >
                      {totalLostKg >= 0
                        ? `-${totalLostKg.toFixed(1)}`
                        : `+${Math.abs(totalLostKg).toFixed(1)}`}{' '}
                      kg
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 font-medium">No target yet</span>
                  )}
                </div>
              </div>
            </div>

            {/* Metric 3: Available Spins (Highlighted) */}
            <a
              href="#reward-wheel"
              className={`flex items-center gap-3.5 p-2.5 -m-1 rounded-xl border transition-colors ${
                state.availableSpins > 0
                  ? 'bg-orange-50/70 border-orange-200 hover:bg-orange-50'
                  : isSpinsOverdrawn
                    ? 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  state.availableSpins > 0
                    ? 'bg-orange-600 text-white'
                    : isSpinsOverdrawn
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-200 text-slate-500'
                }`}
              >
                <Ticket className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-600">Available Wheel Spins</div>
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-extrabold font-mono-num ${
                      state.availableSpins > 0
                        ? 'text-orange-700'
                        : isSpinsOverdrawn
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {state.availableSpins}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      isSpinsOverdrawn
                        ? 'text-amber-700'
                        : state.availableSpins > 0
                          ? 'text-orange-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {state.availableSpins > 0
                      ? `${totalEarnedTickets} earned · ${state.spinsUsed} used`
                      : isSpinsOverdrawn
                        ? `Adjusted (${state.spinsUsed} used / ${totalEarnedTickets} earned)`
                        : '15 stickers or < 1 kg drop'}
                  </span>
                </div>
              </div>
            </a>

            {/* Quick Actions & Demo Controls (Owner Only) */}
            <div className="flex flex-wrap items-center lg:justify-end gap-2">
              {readOnly ? (
                <span className="text-xs text-slate-500 font-medium">
                  Editing locked in Viewer Mode
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleOpenAddWeight}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Log Weight
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleData}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" aria-hidden="true" />
                    Load Sample Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear Data
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Main Split Layout: Left (Stickers & Weight) / Right (Wheel & Prizes) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-6">
            <StickerBoard
              totalStickers={state.totalStickers}
              justCompletedCard={justCompletedCard}
              stickerLogs={state.stickerLogs}
              readOnly={readOnly}
              onOpenStickerModal={() => setStickerModalOpen(true)}
              onOpenImportModal={() => setImportModalOpen(true)}
              onQuickAddStickers={handleAddStickers}
              onDeleteStickerLog={handleDeleteStickerLog}
            />

            <WeightTracker
              startingWeight={state.startingWeight}
              goalWeight={state.goalWeight}
              lowestRecordedWeight={state.lowestRecordedWeight}
              ticketsFromWeight={state.ticketsFromWeight}
              rewardedThresholds={state.rewardedThresholds}
              weights={state.weights}
              readOnly={readOnly}
              onOpenWeightModal={handleOpenAddWeight}
              onEditWeight={handleOpenEditWeight}
              onUpdateTargets={handleUpdateTargets}
              onDeleteWeight={handleDeleteWeight}
            />
          </div>

          {/* Right Column */}
          <div className="lg:col-span-5 space-y-6">
            <RewardWheel
              rewards={state.rewards}
              availableSpins={state.availableSpins}
              ticketsFromStickers={state.ticketsFromStickers}
              ticketsFromWeight={state.ticketsFromWeight}
              spinsUsed={state.spinsUsed}
              totalStickers={state.totalStickers}
              soundEnabled={state.soundEnabled}
              readOnly={readOnly}
              onToggleSound={() =>
                setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              onConsumeSpin={handleConsumeSpin}
              onWinReward={handleWinReward}
            />

            <RewardManager
              rewards={state.rewards}
              wonRewards={state.wonRewards}
              spinHistory={state.spinHistory}
              readOnly={readOnly}
              onAddReward={handleAddReward}
              onUpdateReward={handleUpdateReward}
              onDeleteReward={handleDeleteReward}
              onToggleWonClaimed={handleToggleWonClaimed}
              onDeleteWonReward={handleDeleteWonReward}
            />
          </div>
        </div>
      </main>

      {/* Quiet Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-40 max-w-sm px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-sm ${
            toast.tone === 'warning'
              ? 'bg-amber-950 text-amber-50 border border-amber-700'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.tone === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Modals */}
      <StickerModal
        open={!readOnly && stickerModalOpen}
        onClose={() => setStickerModalOpen(false)}
        onSubmit={handleAddStickers}
      />

      <StickerImportModal
        open={!readOnly && importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleImportStickers}
      />

      <WeightModal
        open={!readOnly && weightModalOpen}
        defaultWeight={currentWeight}
        nextThreshold={nextWeightThreshold}
        editingEntry={editingWeight}
        onClose={() => {
          setWeightModalOpen(false);
          setEditingWeight(null);
        }}
        onSubmit={handleSaveWeight}
      />

      <ResetModal
        open={!readOnly && resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirm={handleClearData}
      />

      <OwnerUnlockModal
        open={ownerUnlockOpen}
        metadata={spaceMetadata}
        currentUser={currentUser}
        onClose={() => setOwnerUnlockOpen(false)}
        onUnlocked={handleOwnerUnlocked}
      />

      <PinSettingsModal
        open={!readOnly && pinSettingsOpen}
        currentPin={activePin}
        metadata={spaceMetadata}
        journey={state}
        currentUser={currentUser}
        onClose={() => setPinSettingsOpen(false)}
        onUpdated={handlePinSettingsUpdated}
      />

      <CelebrationModal
        event={celebration}
        onClose={() => setCelebration(null)}
      />
    </div>
  );
}

