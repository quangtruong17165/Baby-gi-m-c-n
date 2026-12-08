import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isFirebaseConfigured, signInOwnerWithGoogle } from '../firebase';
import { JourneyState, SharedSpaceMetadata } from '../types/journey';
import {
  isValidFourDigitPin,
  promoteLocalSpaceToCloud,
  updateSpacePinAndSettings,
  verifyOwnerAccess,
} from '../utils/pinSync';

interface OwnerUnlockModalProps {
  open: boolean;
  metadata: SharedSpaceMetadata | null;
  currentUser: User | null;
  onClose: () => void;
  onUnlocked: () => void;
}

export const OwnerUnlockModal: React.FC<OwnerUnlockModalProps> = ({
  open,
  metadata,
  currentUser,
  onClose,
  onUnlocked,
}) => {
  const [editPin, setEditPin] = useState('');
  const [showEditPin, setShowEditPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEditPin('');
      setShowEditPin(false);
      setError(null);
    }
  }, [open]);

  if (!open || !metadata) return null;

  const needsGoogleSignIn =
    metadata.source === 'cloud' && (!currentUser || currentUser.uid !== metadata.ownerUid);

  const handleGoogleSignIn = async () => {
    setError(null);
    setAuthLoading(true);
    try {
      const user = await signInOwnerWithGoogle();
      if (metadata.ownerUid && user.uid !== metadata.ownerUid) {
        setError('This Google account is not the owner of this shared PIN space.');
        return;
      }
      if (!metadata.hasOwnerEditPin) {
        onUnlocked();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await verifyOwnerAccess({
        metadata,
        enteredEditPin: editPin.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.error || 'Owner verification failed.');
        return;
      }
      onUnlocked();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-unlock-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="owner-unlock-title" className="text-lg font-bold text-slate-900">
                Unlock Owner / Editor Mode
              </h3>
              <p className="text-xs text-slate-500">
                Switch from Read-Only Viewer to full edit access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {metadata.source === 'cloud' && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">Cloud Owner Session</span>
              <span
                className={`font-semibold ${
                  !needsGoogleSignIn ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {!needsGoogleSignIn
                  ? 'Owner verified'
                  : currentUser
                    ? 'Different account'
                    : 'Not signed in'}
              </span>
            </div>
            {needsGoogleSignIn && isFirebaseConfigured && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {authLoading ? 'Signing in...' : 'Sign in with Owner Google Account'}
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleVerifySubmit} className="space-y-4">
          {metadata.hasOwnerEditPin ? (
            <div>
              <label
                htmlFor="modal-owner-edit-pin"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                4-Digit Owner Edit PIN
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="modal-owner-edit-pin"
                  type={showEditPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  autoComplete="off"
                  placeholder="••••"
                  value={editPin}
                  onChange={(e) => setEditPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full pl-10 pr-11 py-2.5 text-lg font-bold tracking-[0.35em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowEditPin((v) => !v)}
                  aria-label={showEditPin ? 'Hide Owner Edit PIN' : 'Show Owner Edit PIN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showEditPin ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              {metadata.source === 'cloud'
                ? 'No extra Owner Edit PIN is set. Once signed in with the Owner Google account above, click Unlock Owner.'
                : 'This local space has no separate Owner Edit PIN set. Click below to enable editing.'}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Stay in Viewer Mode
            </button>
            <button
              type="submit"
              disabled={loading || needsGoogleSignIn}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {loading ? 'Verifying...' : 'Unlock Owner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PinSettingsModalProps {
  open: boolean;
  currentPin: string;
  metadata: SharedSpaceMetadata | null;
  journey: JourneyState;
  currentUser: User | null;
  onClose: () => void;
  onUpdated: (nextPin: string, nextMetadata: SharedSpaceMetadata) => void;
}

export const PinSettingsModal: React.FC<PinSettingsModalProps> = ({
  open,
  currentPin,
  metadata,
  journey,
  currentUser,
  onClose,
  onUpdated,
}) => {
  const [showSharePin, setShowSharePin] = useState(false);
  const [newPin, setNewPin] = useState(currentPin);
  const [displayLabel, setDisplayLabel] = useState(metadata?.displayLabel || 'My FitSpin Journey');
  const [editPinAction, setEditPinAction] = useState<'keep' | 'set' | 'clear'>('keep');
  const [newEditPin, setNewEditPin] = useState('');
  const [showNewEditPin, setShowNewEditPin] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && metadata) {
      setNewPin(currentPin);
      setDisplayLabel(metadata.displayLabel);
      setEditPinAction('keep');
      setNewEditPin('');
      setShowSharePin(false);
      setShowNewEditPin(false);
      setCopied(false);
      setError(null);
    }
  }, [open, currentPin, metadata]);

  if (!open || !metadata) return null;

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(currentPin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handlePromoteToCloud = async () => {
    setError(null);
    setSyncingCloud(true);
    try {
      if (!currentUser) {
        await signInOwnerWithGoogle();
      }
      const nextMeta = await promoteLocalSpaceToCloud({ metadata, journey });
      onUpdated(currentPin, nextMeta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync to Cloud Shared Storage.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidFourDigitPin(newPin)) {
      setError('Share PIN must be exactly 4 digits (0000–9999).');
      return;
    }
    if (editPinAction === 'set' && !isValidFourDigitPin(newEditPin)) {
      setError('Owner Edit PIN must be exactly 4 digits (0000–9999).');
      return;
    }

    setSaving(true);
    try {
      const nextMeta = await updateSpacePinAndSettings({
        currentMetadata: metadata,
        currentPin,
        newPin,
        newDisplayLabel: displayLabel,
        newEditPin:
          editPinAction === 'set' ? newEditPin : editPinAction === 'clear' ? '' : undefined,
        journey,
      });
      onUpdated(newPin, nextMeta);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update PIN settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-settings-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pin-settings-title" className="text-lg font-bold text-slate-900">
                4-Digit PIN &amp; Cloud Sync
              </h3>
              <p className="text-xs text-slate-500">
                Share your 4-digit PIN so others can view your board in read-only mode
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Storage Sync Card */}
        <div
          className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
            metadata.source === 'cloud'
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-amber-50/70 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {metadata.source === 'cloud' ? (
              <Cloud className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <HardDrive className="w-5 h-5 text-amber-700 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">
                {metadata.source === 'cloud'
                  ? 'Synced with Cloud Shared Storage'
                  : 'Running in Local-only Fallback Mode'}
              </div>
              <div className="text-[11px] text-slate-600 truncate">
                {metadata.source === 'cloud'
                  ? `Owner: ${currentUser?.email || 'Verified Google Account'}`
                  : 'Connect Google to share this PIN across devices'}
              </div>
            </div>
          </div>

          {metadata.source === 'local' && isFirebaseConfigured && (
            <button
              type="button"
              onClick={handlePromoteToCloud}
              disabled={syncingCloud}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              {syncingCloud ? 'Syncing...' : 'Sync to Cloud'}
            </button>
          )}
        </div>

        {/* Active Share PIN Quick View & Copy */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Current Share PIN</div>
            <div className="text-xl font-extrabold font-mono-num tracking-[0.25em] text-slate-900 mt-0.5">
              {showSharePin ? currentPin : '••••'}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSharePin((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              {showSharePin ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Show
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyPin}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy PIN
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="settings-display-label"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Shared Journey Label
            </label>
            <input
              id="settings-display-label"
              type="text"
              maxLength={80}
              required
              value={displayLabel}
              onChange={(e) => setDisplayLabel(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="settings-new-pin"
                className="text-xs font-semibold text-slate-700"
              >
                Change 4-Digit Share PIN
              </label>
              <button
                type="button"
                onClick={() =>
                  setNewPin(String(Math.floor(1000 + Math.random() * 9000)))
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                Random
              </button>
            </div>
            <input
              id="settings-new-pin"
              type="text"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full px-3.5 py-2 text-base font-bold tracking-[0.3em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Owner Edit PIN Protection ({metadata.hasOwnerEditPin ? 'Enabled' : 'Not set'})
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setEditPinAction('keep')}
                className={`py-2 px-2 rounded-lg border font-medium cursor-pointer ${
                  editPinAction === 'keep'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Keep Current
              </button>
              <button
                type="button"
                onClick={() => setEditPinAction('set')}
                className={`py-2 px-2 rounded-lg border font-medium cursor-pointer ${
                  editPinAction === 'set'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Set / Change
              </button>
              <button
                type="button"
                onClick={() => setEditPinAction('clear')}
                className={`py-2 px-2 rounded-lg border font-medium cursor-pointer ${
                  editPinAction === 'clear'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Remove PIN
              </button>
            </div>

            {editPinAction === 'set' && (
              <div className="relative pt-1">
                <input
                  type={showNewEditPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="New 4-digit Owner Edit PIN"
                  value={newEditPin}
                  onChange={(e) => setNewEditPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full px-3.5 pr-10 py-2 text-sm font-bold tracking-[0.25em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewEditPin((v) => !v)}
                  aria-label={showNewEditPin ? 'Hide new Owner Edit PIN' : 'Show new Owner Edit PIN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showNewEditPin ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:bg-slate-300 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save PIN Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
