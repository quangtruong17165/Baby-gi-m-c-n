import {
  Unsubscribe,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../firebase';
import { createEmptyState, loadJourneyState } from '../data/sampleData';
import { JourneyState, SharedSpaceMetadata, StorageSyncMode } from '../types/journey';
import { reconcileJourneyState } from './milestones';

const LOCAL_DATA_PREFIX = 'fitspin_pin_data_v1_';
const LOCAL_META_PREFIX = 'fitspin_pin_meta_v1_';
const SESSION_KEY = 'fitspin_active_pin_session_v1';

interface LocalPinMetaRecord {
  displayLabel: string;
  hasOwnerEditPin: boolean;
  editPinHash?: string;
  updatedAtIso: string;
  source: StorageSyncMode;
  ownerUid?: string | null;
}

export interface PinSessionCache {
  pin: string;
  shareKey: string;
  mode: 'viewer' | 'owner';
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveShareKey(pin: string): Promise<string> {
  if (!isValidFourDigitPin(pin)) {
    throw new Error('Share PIN must be exactly 4 digits (0000–9999).');
  }
  return sha256Hex(`fitspin-share-v1:${pin}`);
}

export async function deriveEditPinHash(shareKey: string, editPin: string): Promise<string> {
  if (!isValidFourDigitPin(editPin)) {
    throw new Error('Owner Edit PIN must be exactly 4 digits (0000–9999).');
  }
  return sha256Hex(`${shareKey}:edit-v1:${editPin}`);
}

export function saveActivePinSession(session: PinSessionCache | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export function loadActivePinSession(): PinSessionCache | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinSessionCache>;
    if (
      typeof parsed.pin === 'string' &&
      isValidFourDigitPin(parsed.pin) &&
      typeof parsed.shareKey === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.shareKey) &&
      (parsed.mode === 'viewer' || parsed.mode === 'owner')
    ) {
      return {
        pin: parsed.pin,
        shareKey: parsed.shareKey,
        mode: parsed.mode,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Ensures JourneyState conforms cleanly to Firestore rules and firebase-blueprint.json bounds.
 */
export function sanitizeJourneyForFirestore(journey: JourneyState): JourneyState {
  const reconciled = reconcileJourneyState(journey);

  return {
    startingWeight:
      typeof reconciled.startingWeight === 'number'
        ? Math.min(300, Math.max(20, Number(reconciled.startingWeight.toFixed(1))))
        : null,
    goalWeight:
      typeof reconciled.goalWeight === 'number'
        ? Math.min(300, Math.max(20, Number(reconciled.goalWeight.toFixed(1))))
        : null,
    lowestRecordedWeight:
      typeof reconciled.lowestRecordedWeight === 'number'
        ? Math.min(300, Math.max(20, Number(reconciled.lowestRecordedWeight.toFixed(1))))
        : null,
    rewardedThresholds: reconciled.rewardedThresholds.slice(0, 200),
    totalStickers: Math.min(100000, Math.max(0, Math.floor(reconciled.totalStickers))),
    ticketsFromStickers: Math.min(
      10000,
      Math.max(0, Math.floor(reconciled.ticketsFromStickers))
    ),
    ticketsFromWeight: Math.min(1000, Math.max(0, Math.floor(reconciled.ticketsFromWeight))),
    spinsUsed: Math.min(10000, Math.max(0, Math.floor(reconciled.spinsUsed))),
    availableSpins: Math.min(10000, Math.max(0, Math.floor(reconciled.availableSpins))),
    stickerLogs: reconciled.stickerLogs.slice(0, 500).map((s) => ({
      id: String(s.id).slice(0, 80),
      date: String(s.date).slice(0, 20),
      count: Math.max(1, Math.floor(s.count)),
      note: String(s.note ?? '').slice(0, 200),
      createdAt: Number(s.createdAt) || Date.now(),
    })),
    weights: reconciled.weights.slice(0, 500).map((w) => ({
      id: String(w.id).slice(0, 80),
      date: String(w.date).slice(0, 20),
      weight: Number(w.weight),
      note: String(w.note ?? '').slice(0, 200),
      createdAt: Number(w.createdAt) || Date.now(),
    })),
    rewards: reconciled.rewards.slice(0, 50).map((r) => ({
      id: String(r.id).slice(0, 80),
      title: String(r.title).slice(0, 80),
      color: String(r.color || '#059669').slice(0, 20),
      active: Boolean(r.active),
    })),
    wonRewards: reconciled.wonRewards.slice(0, 200).map((w) => ({
      id: String(w.id).slice(0, 80),
      rewardId: String(w.rewardId).slice(0, 80),
      title: String(w.title).slice(0, 80),
      color: String(w.color || '#059669').slice(0, 20),
      wonAt: String(w.wonAt).slice(0, 40),
      claimed: Boolean(w.claimed),
    })),
    spinHistory: reconciled.spinHistory.slice(0, 500).map((ev) => ({
      id: String(ev.id).slice(0, 80),
      timestamp: String(ev.timestamp).slice(0, 40),
      type: ev.type,
      delta: Math.trunc(ev.delta),
      description: String(ev.description).slice(0, 160),
    })),
    soundEnabled: Boolean(reconciled.soundEnabled),
  };
}

function saveLocalPinData(
  shareKey: string,
  journey: JourneyState,
  meta: LocalPinMetaRecord
): void {
  try {
    localStorage.setItem(`${LOCAL_DATA_PREFIX}${shareKey}`, JSON.stringify(journey));
    localStorage.setItem(`${LOCAL_META_PREFIX}${shareKey}`, JSON.stringify(meta));
  } catch {
    // Ignore localStorage quota issues
  }
}

function loadLocalPinData(
  shareKey: string
): { journey: JourneyState; meta: LocalPinMetaRecord } | null {
  try {
    const rawData = localStorage.getItem(`${LOCAL_DATA_PREFIX}${shareKey}`);
    const rawMeta = localStorage.getItem(`${LOCAL_META_PREFIX}${shareKey}`);
    if (!rawData || !rawMeta) return null;
    const journey = reconcileJourneyState(JSON.parse(rawData) as JourneyState);
    const meta = JSON.parse(rawMeta) as LocalPinMetaRecord;
    return { journey, meta };
  } catch {
    return null;
  }
}

function removeLocalPinData(shareKey: string): void {
  try {
    localStorage.removeItem(`${LOCAL_DATA_PREFIX}${shareKey}`);
    localStorage.removeItem(`${LOCAL_META_PREFIX}${shareKey}`);
  } catch {
    // Ignore storage errors
  }
}

function isNetworkOrOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('failed to get document')
  );
}

export type LookupPinResult =
  | {
      found: true;
      shareKey: string;
      journey: JourneyState;
      metadata: SharedSpaceMetadata;
      offlineFallback: boolean;
    }
  | {
      found: false;
      shareKey: string;
      cloudReachable: boolean;
    };

export async function lookupPinSpace(pin: string): Promise<LookupPinResult> {
  const shareKey = await deriveShareKey(pin);
  let cloudReachable = false;

  if (isFirebaseConfigured && typeof navigator !== 'undefined' && navigator.onLine !== false) {
    const path = `sharedSpaces/${shareKey}`;
    try {
      const snap = await getDoc(doc(db, 'sharedSpaces', shareKey));
      cloudReachable = true;
      if (snap.exists()) {
        const data = snap.data() as {
          ownerUid: string;
          displayLabel: string;
          hasOwnerEditPin: boolean;
          journey: JourneyState;
          updatedAt?: { toDate?: () => Date };
        };
        const journey = sanitizeJourneyForFirestore(data.journey);
        const updatedAtIso = data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString();

        const existingLocal = loadLocalPinData(shareKey);
        saveLocalPinData(shareKey, journey, {
          displayLabel: data.displayLabel || 'Shared Journey',
          hasOwnerEditPin: Boolean(data.hasOwnerEditPin),
          editPinHash: existingLocal?.meta.editPinHash,
          updatedAtIso,
          source: 'cloud',
          ownerUid: data.ownerUid,
        });

        return {
          found: true,
          shareKey,
          journey,
          offlineFallback: false,
          metadata: {
            shareKey,
            displayLabel: data.displayLabel || 'Shared Journey',
            ownerUid: data.ownerUid,
            hasOwnerEditPin: Boolean(data.hasOwnerEditPin),
            source: 'cloud',
            updatedAtIso,
          },
        };
      }
    } catch (error) {
      if (!isNetworkOrOfflineError(error)) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  }

  // Fallback to localStorage per PIN
  const local = loadLocalPinData(shareKey);
  if (local) {
    return {
      found: true,
      shareKey,
      journey: local.journey,
      offlineFallback: local.meta.source === 'cloud',
      metadata: {
        shareKey,
        displayLabel: local.meta.displayLabel || 'Local Journey',
        ownerUid: local.meta.ownerUid ?? null,
        hasOwnerEditPin: Boolean(local.meta.hasOwnerEditPin),
        source: 'local',
        updatedAtIso: local.meta.updatedAtIso,
      },
    };
  }

  return { found: false, shareKey, cloudReachable };
}

export async function createPinSpace(params: {
  pin: string;
  editPin?: string;
  displayLabel: string;
  initialJourney?: JourneyState;
}): Promise<{
  shareKey: string;
  journey: JourneyState;
  metadata: SharedSpaceMetadata;
}> {
  const shareKey = await deriveShareKey(params.pin);
  const label = params.displayLabel.trim().slice(0, 80) || 'My FitSpin Journey';
  const cleanJourney = sanitizeJourneyForFirestore(
    params.initialJourney ?? createEmptyState()
  );

  const hasOwnerEditPin = Boolean(params.editPin && params.editPin.trim().length > 0);
  const editPinHash =
    hasOwnerEditPin && params.editPin
      ? await deriveEditPinHash(shareKey, params.editPin.trim())
      : undefined;

  const user = auth.currentUser;
  const canUseCloud = Boolean(
    isFirebaseConfigured &&
      user &&
      user.emailVerified &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
  );

  if (canUseCloud && user) {
    const spacePath = `sharedSpaces/${shareKey}`;
    try {
      const existingSnap = await getDoc(doc(db, 'sharedSpaces', shareKey));
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as { ownerUid?: string };
        if (existingData.ownerUid !== user.uid) {
          throw new Error(
            'This 4-digit Share PIN is already claimed in Cloud Shared Storage. Enter it on the Unlock tab to view, or choose another 4-digit PIN.'
          );
        }
      }

      await setDoc(doc(db, 'sharedSpaces', shareKey), {
        ownerUid: user.uid,
        displayLabel: label,
        hasOwnerEditPin,
        journey: cleanJourney,
        createdAt: existingSnap.exists()
          ? existingSnap.data().createdAt
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const privatePath = `sharedSpaces/${shareKey}/private/ownerLock`;
      if (hasOwnerEditPin && editPinHash) {
        await setDoc(doc(db, 'sharedSpaces', shareKey, 'private', 'ownerLock'), {
          ownerUid: user.uid,
          editPinHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        // Ensure no stale ownerLock exists if edit PIN disabled
        try {
          const lockSnap = await getDoc(doc(db, 'sharedSpaces', shareKey, 'private', 'ownerLock'));
          if (lockSnap.exists()) {
            await deleteDoc(doc(db, 'sharedSpaces', shareKey, 'private', 'ownerLock'));
          }
        } catch (delErr) {
          if (!isNetworkOrOfflineError(delErr)) {
            handleFirestoreError(delErr, OperationType.DELETE, privatePath);
          }
        }
      }

      const nowIso = new Date().toISOString();
      saveLocalPinData(shareKey, cleanJourney, {
        displayLabel: label,
        hasOwnerEditPin,
        editPinHash,
        updatedAtIso: nowIso,
        source: 'cloud',
        ownerUid: user.uid,
      });

      return {
        shareKey,
        journey: cleanJourney,
        metadata: {
          shareKey,
          displayLabel: label,
          ownerUid: user.uid,
          hasOwnerEditPin,
          source: 'cloud',
          updatedAtIso: nowIso,
        },
      };
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('already claimed in Cloud Shared Storage')
      ) {
        throw error;
      }
      if (!isNetworkOrOfflineError(error)) {
        handleFirestoreError(error, OperationType.WRITE, spacePath);
      }
    }
  }

  // Local-only fallback mode
  const existingLocal = loadLocalPinData(shareKey);
  if (existingLocal && !params.initialJourney) {
    throw new Error(
      'This 4-digit PIN already exists in Local Storage. Use Unlock with PIN to open it, or pick a different 4-digit PIN.'
    );
  }

  const nowIso = new Date().toISOString();
  saveLocalPinData(shareKey, cleanJourney, {
    displayLabel: label,
    hasOwnerEditPin,
    editPinHash,
    updatedAtIso: nowIso,
    source: 'local',
    ownerUid: null,
  });

  return {
    shareKey,
    journey: cleanJourney,
    metadata: {
      shareKey,
      displayLabel: label,
      ownerUid: null,
      hasOwnerEditPin,
      source: 'local',
      updatedAtIso: nowIso,
    },
  };
}

export async function syncJourneyToSpace(
  metadata: SharedSpaceMetadata,
  journey: JourneyState
): Promise<StorageSyncMode> {
  const cleanJourney = sanitizeJourneyForFirestore(journey);
  const nowIso = new Date().toISOString();
  const existingLocal = loadLocalPinData(metadata.shareKey);

  saveLocalPinData(metadata.shareKey, cleanJourney, {
    displayLabel: metadata.displayLabel,
    hasOwnerEditPin: metadata.hasOwnerEditPin,
    editPinHash: existingLocal?.meta.editPinHash,
    updatedAtIso: nowIso,
    source: metadata.source,
    ownerUid: metadata.ownerUid,
  });

  if (
    metadata.source === 'cloud' &&
    isFirebaseConfigured &&
    auth.currentUser &&
    auth.currentUser.uid === metadata.ownerUid &&
    (typeof navigator === 'undefined' || navigator.onLine !== false)
  ) {
    const path = `sharedSpaces/${metadata.shareKey}`;
    try {
      await updateDoc(doc(db, 'sharedSpaces', metadata.shareKey), {
        journey: cleanJourney,
        updatedAt: serverTimestamp(),
      });
      return 'cloud';
    } catch (error) {
      if (isNetworkOrOfflineError(error)) {
        return 'local';
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return 'local';
}

export async function verifyOwnerAccess(params: {
  metadata: SharedSpaceMetadata;
  enteredEditPin?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { metadata, enteredEditPin } = params;

  if (metadata.source === 'cloud') {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) {
      return {
        ok: false,
        error: 'Please sign in with the Owner Google account to unlock Cloud Editor mode.',
      };
    }
    if (metadata.ownerUid && user.uid !== metadata.ownerUid) {
      return {
        ok: false,
        error: 'This Google account does not own this shared PIN space. Viewer Mode remains active.',
      };
    }

    if (metadata.hasOwnerEditPin) {
      if (!enteredEditPin || !isValidFourDigitPin(enteredEditPin)) {
        return { ok: false, error: 'Enter the 4-digit Owner Edit PIN.' };
      }
      const privatePath = `sharedSpaces/${metadata.shareKey}/private/ownerLock`;
      try {
        const lockSnap = await getDoc(
          doc(db, 'sharedSpaces', metadata.shareKey, 'private', 'ownerLock')
        );
        if (!lockSnap.exists()) {
          return { ok: true };
        }
        const lockData = lockSnap.data() as { editPinHash?: string };
        const candidateHash = await deriveEditPinHash(metadata.shareKey, enteredEditPin);
        if (candidateHash !== lockData.editPinHash) {
          return { ok: false, error: 'Incorrect 4-digit Owner Edit PIN.' };
        }
      } catch (error) {
        if (isNetworkOrOfflineError(error)) {
          const local = loadLocalPinData(metadata.shareKey);
          if (local?.meta.editPinHash) {
            const candidateHash = await deriveEditPinHash(metadata.shareKey, enteredEditPin);
            return candidateHash === local.meta.editPinHash
              ? { ok: true }
              : { ok: false, error: 'Incorrect 4-digit Owner Edit PIN.' };
          }
          return { ok: false, error: 'Cannot verify Owner Edit PIN while offline.' };
        }
        handleFirestoreError(error, OperationType.GET, privatePath);
      }
    }

    return { ok: true };
  }

  // Local-only fallback verification
  const local = loadLocalPinData(metadata.shareKey);
  if (metadata.hasOwnerEditPin && local?.meta.editPinHash) {
    if (!enteredEditPin || !isValidFourDigitPin(enteredEditPin)) {
      return { ok: false, error: 'Enter the 4-digit Owner Edit PIN.' };
    }
    const candidateHash = await deriveEditPinHash(metadata.shareKey, enteredEditPin);
    if (candidateHash !== local.meta.editPinHash) {
      return { ok: false, error: 'Incorrect 4-digit Owner Edit PIN.' };
    }
  }

  return { ok: true };
}

export async function promoteLocalSpaceToCloud(params: {
  metadata: SharedSpaceMetadata;
  journey: JourneyState;
}): Promise<SharedSpaceMetadata> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified Google account to sync to Cloud Shared Storage.');
  }

  const shareKey = params.metadata.shareKey;
  const cleanJourney = sanitizeJourneyForFirestore(params.journey);
  const local = loadLocalPinData(shareKey);
  const path = `sharedSpaces/${shareKey}`;

  try {
    const existingSnap = await getDoc(doc(db, 'sharedSpaces', shareKey));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as { ownerUid?: string };
      if (existingData.ownerUid !== user.uid) {
        throw new Error(
          'This 4-digit PIN is already claimed by another user in Cloud Shared Storage. Change your Share PIN first, then sync.'
        );
      }
    }

    await setDoc(doc(db, 'sharedSpaces', shareKey), {
      ownerUid: user.uid,
      displayLabel: params.metadata.displayLabel,
      hasOwnerEditPin: params.metadata.hasOwnerEditPin,
      journey: cleanJourney,
      createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.metadata.hasOwnerEditPin && local?.meta.editPinHash) {
      await setDoc(doc(db, 'sharedSpaces', shareKey, 'private', 'ownerLock'), {
        ownerUid: user.uid,
        editPinHash: local.meta.editPinHash,
        updatedAt: serverTimestamp(),
      });
    }

    const nowIso = new Date().toISOString();
    saveLocalPinData(shareKey, cleanJourney, {
      displayLabel: params.metadata.displayLabel,
      hasOwnerEditPin: params.metadata.hasOwnerEditPin,
      editPinHash: local?.meta.editPinHash,
      updatedAtIso: nowIso,
      source: 'cloud',
      ownerUid: user.uid,
    });

    return {
      ...params.metadata,
      ownerUid: user.uid,
      source: 'cloud',
      updatedAtIso: nowIso,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('already claimed by another user')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSpacePinAndSettings(params: {
  currentMetadata: SharedSpaceMetadata;
  currentPin: string;
  newPin: string;
  newDisplayLabel: string;
  newEditPin?: string; // empty string removes edit PIN, undefined keeps existing
  journey: JourneyState;
}): Promise<SharedSpaceMetadata> {
  const { currentMetadata, currentPin, newPin, newDisplayLabel, newEditPin, journey } = params;
  const label = newDisplayLabel.trim().slice(0, 80) || currentMetadata.displayLabel;
  const cleanJourney = sanitizeJourneyForFirestore(journey);
  const newShareKey = await deriveShareKey(newPin);
  const oldShareKey = currentMetadata.shareKey;
  const pinChanged = newPin !== currentPin;

  // Determine edit PIN state
  let nextHasEditPin = currentMetadata.hasOwnerEditPin;
  let nextEditPinHash: string | undefined;

  if (typeof newEditPin === 'string') {
    if (newEditPin.trim() === '') {
      nextHasEditPin = false;
      nextEditPinHash = undefined;
    } else {
      nextHasEditPin = true;
      nextEditPinHash = await deriveEditPinHash(newShareKey, newEditPin.trim());
    }
  } else if (currentMetadata.hasOwnerEditPin) {
    // If Share PIN stayed the same, preserve existing hash; if Share PIN changed without re-entering edit PIN, keep existing edit PIN only if passed
    const local = loadLocalPinData(oldShareKey);
    if (!pinChanged && local?.meta.editPinHash) {
      nextEditPinHash = local.meta.editPinHash;
    } else {
      nextHasEditPin = false;
      nextEditPinHash = undefined;
    }
  }

  const user = auth.currentUser;
  const isCloudOwner = Boolean(
    currentMetadata.source === 'cloud' &&
      isFirebaseConfigured &&
      user &&
      user.emailVerified &&
      user.uid === currentMetadata.ownerUid
  );

  if (isCloudOwner && user) {
    const newPath = `sharedSpaces/${newShareKey}`;
    try {
      if (pinChanged) {
        const collisionSnap = await getDoc(doc(db, 'sharedSpaces', newShareKey));
        if (collisionSnap.exists()) {
          const existingOwner = (collisionSnap.data() as { ownerUid?: string }).ownerUid;
          if (existingOwner !== user.uid) {
            throw new Error(
              'That new 4-digit PIN is already claimed in Cloud Shared Storage. Choose a different PIN.'
            );
          }
        }
        await setDoc(doc(db, 'sharedSpaces', newShareKey), {
          ownerUid: user.uid,
          displayLabel: label,
          hasOwnerEditPin: nextHasEditPin,
          journey: cleanJourney,
          createdAt: collisionSnap.exists()
            ? collisionSnap.data().createdAt
            : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (nextHasEditPin && nextEditPinHash) {
          await setDoc(doc(db, 'sharedSpaces', newShareKey, 'private', 'ownerLock'), {
            ownerUid: user.uid,
            editPinHash: nextEditPinHash,
            updatedAt: serverTimestamp(),
          });
        }

        // Remove old share document & private lock cleanly
        try {
          await deleteDoc(doc(db, 'sharedSpaces', oldShareKey, 'private', 'ownerLock'));
        } catch {
          // Ignore if private lock didn't exist
        }
        await deleteDoc(doc(db, 'sharedSpaces', oldShareKey));
      } else {
        await updateDoc(doc(db, 'sharedSpaces', oldShareKey), {
          displayLabel: label,
          hasOwnerEditPin: nextHasEditPin,
          journey: cleanJourney,
          updatedAt: serverTimestamp(),
        });

        if (nextHasEditPin && nextEditPinHash) {
          await setDoc(doc(db, 'sharedSpaces', oldShareKey, 'private', 'ownerLock'), {
            ownerUid: user.uid,
            editPinHash: nextEditPinHash,
            updatedAt: serverTimestamp(),
          });
        } else if (!nextHasEditPin) {
          try {
            await deleteDoc(doc(db, 'sharedSpaces', oldShareKey, 'private', 'ownerLock'));
          } catch {
            // Ignore if not present
          }
        }
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('already claimed in Cloud Shared Storage')
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, newPath);
    }
  }

  if (pinChanged) {
    removeLocalPinData(oldShareKey);
  }

  const nowIso = new Date().toISOString();
  saveLocalPinData(newShareKey, cleanJourney, {
    displayLabel: label,
    hasOwnerEditPin: nextHasEditPin,
    editPinHash: nextEditPinHash,
    updatedAtIso: nowIso,
    source: currentMetadata.source,
    ownerUid: currentMetadata.ownerUid,
  });

  return {
    ...currentMetadata,
    shareKey: newShareKey,
    displayLabel: label,
    hasOwnerEditPin: nextHasEditPin,
    updatedAtIso: nowIso,
  };
}

export function subscribeToCloudSpace(
  shareKey: string,
  onUpdate: (journey: JourneyState, meta: Partial<SharedSpaceMetadata>) => void,
  onDeleted: () => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `sharedSpaces/${shareKey}`;
  return onSnapshot(
    doc(db, 'sharedSpaces', shareKey),
    (snap) => {
      if (!snap.exists()) {
        onDeleted();
        return;
      }
      const data = snap.data() as {
        ownerUid: string;
        displayLabel: string;
        hasOwnerEditPin: boolean;
        journey: JourneyState;
        updatedAt?: { toDate?: () => Date };
      };
      const cleanJourney = sanitizeJourneyForFirestore(data.journey);
      const updatedAtIso = data.updatedAt?.toDate
        ? data.updatedAt.toDate().toISOString()
        : undefined;
      onUpdate(cleanJourney, {
        displayLabel: data.displayLabel,
        ownerUid: data.ownerUid,
        hasOwnerEditPin: Boolean(data.hasOwnerEditPin),
        source: 'cloud',
        updatedAtIso,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Helper to check if the legacy un-keyed localStorage has existing user data to migrate into a newly created PIN.
 */
export function hasLegacyLocalJourneyData(): boolean {
  try {
    return localStorage.getItem('fitspin_journey_state_v1') !== null;
  } catch {
    return false;
  }
}

export function getLegacyLocalJourneyData(): JourneyState {
  return loadJourneyState();
}
