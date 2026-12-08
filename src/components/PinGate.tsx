import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { createEmptyState, createSampleState } from '../data/sampleData';
import { isFirebaseConfigured, signInOwnerWithGoogle, signOutOwner } from '../firebase';
import { JourneyState, SharedSpaceMetadata } from '../types/journey';
import {
  createPinSpace,
  getLegacyLocalJourneyData,
  hasLegacyLocalJourneyData,
  isValidFourDigitPin,
  lookupPinSpace,
  verifyOwnerAccess,
} from '../utils/pinSync';

interface PinGateProps {
  currentUser: User | null;
  onUnlockSpace: (params: {
    pin: string;
    journey: JourneyState;
    metadata: SharedSpaceMetadata;
    mode: 'viewer' | 'owner';
    offlineFallback?: boolean;
  }) => void;
}

function generateRandomFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export const PinGate: React.FC<PinGateProps> = ({ currentUser, onUnlockSpace }) => {
  const [tab, setTab] = useState<'unlock' | 'create'>('unlock');

  // Unlock tab state
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [unlockAsOwner, setUnlockAsOwner] = useState(false);
  const [ownerEditPinInput, setOwnerEditPinInput] = useState('');
  const [showOwnerEditPin, setShowOwnerEditPin] = useState(false);

  // Create tab state
  const [newPin, setNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [newEditPin, setNewEditPin] = useState('');
  const [showNewEditPin, setShowNewEditPin] = useState(false);
  const [displayLabel, setDisplayLabel] = useState('My FitSpin Journey');
  const [starterChoice, setStarterChoice] = useState<'sample' | 'empty' | 'migrate'>(() =>
    hasLegacyLocalJourneyData() ? 'migrate' : 'sample'
  );

  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFoundPin, setNotFoundPin] = useState<string | null>(null);

  const hasLegacy = hasLegacyLocalJourneyData();

  const handleGoogleSignIn = async () => {
    setError(null);
    setAuthLoading(true);
    try {
      await signInOwnerWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOutOwner();
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotFoundPin(null);

    if (!isValidFourDigitPin(pinInput)) {
      setError('Please enter a valid 4-digit numeric PIN (0000–9999).');
      return;
    }

    if (unlockAsOwner && ownerEditPinInput && !isValidFourDigitPin(ownerEditPinInput)) {
      setError('Owner Edit PIN must be 4 digits (0000–9999).');
      return;
    }

    setLoading(true);
    try {
      const result = await lookupPinSpace(pinInput);
      if (!result.found) {
        setNotFoundPin(pinInput);
        setError(
          `No dataset found for PIN ${pinInput}. Check the 4-digit PIN or create a new space with it.`
        );
        return;
      }

      if (unlockAsOwner) {
        const verify = await verifyOwnerAccess({
          metadata: result.metadata,
          enteredEditPin: ownerEditPinInput || undefined,
        });
        if (!verify.ok) {
          setError(verify.error || 'Owner verification failed.');
          return;
        }
        onUnlockSpace({
          pin: pinInput,
          journey: result.journey,
          metadata: result.metadata,
          mode: 'owner',
          offlineFallback: result.offlineFallback,
        });
      } else {
        // Default: Shared / Viewer Mode (Read-Only)
        onUnlockSpace({
          pin: pinInput,
          journey: result.journey,
          metadata: result.metadata,
          mode: 'viewer',
          offlineFallback: result.offlineFallback,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock PIN space.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidFourDigitPin(newPin)) {
      setError('Share PIN must be exactly 4 digits (0000–9999).');
      return;
    }

    if (newEditPin.trim().length > 0 && !isValidFourDigitPin(newEditPin.trim())) {
      setError('Optional Owner Edit PIN must be exactly 4 digits (0000–9999).');
      return;
    }

    setLoading(true);
    try {
      const initialJourney =
        starterChoice === 'migrate' && hasLegacy
          ? getLegacyLocalJourneyData()
          : starterChoice === 'sample'
            ? createSampleState()
            : createEmptyState();

      const created = await createPinSpace({
        pin: newPin,
        editPin: newEditPin.trim() || undefined,
        displayLabel,
        initialJourney,
      });

      onUnlockSpace({
        pin: newPin,
        journey: created.journey,
        metadata: created.metadata,
        mode: 'owner',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create shared PIN space.');
    } finally {
      setLoading(false);
    }
  };

  const switchToCreateWithPin = (pin: string) => {
    setNewPin(pin);
    setTab('create');
    setError(null);
    setNotFoundPin(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-600 text-white shadow-sm mb-1">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display">
            FitSpin
          </h1>
          <p className="text-sm text-slate-500">
            Enter a 4-digit PIN to view a shared journey, or create your own synced space.
          </p>
        </div>

        {/* Cloud / Google Auth Status Strip */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentUser ? (
              <Cloud className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <HardDrive className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser
                  ? `Cloud Sync Ready · ${currentUser.email || 'Google Account'}`
                  : isFirebaseConfigured
                    ? 'Cloud Viewer Ready · Local Fallback for Offline'
                    : 'Local-only Fallback Mode'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {currentUser
                  ? 'Creating or editing syncs across devices via Firestore'
                  : 'Viewers need no sign-in; sign in with Google to save to Cloud'}
              </div>
            </div>
          </div>

          {isFirebaseConfigured &&
            (currentUser ? (
              <button
                type="button"
                onClick={handleGoogleSignOut}
                disabled={authLoading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authLoading ? 'Signing in...' : 'Google Sign-In'}
              </button>
            ))}
        </div>

        {/* Main PIN Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab('unlock');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'unlock'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unlock with PIN
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('create');
                setError(null);
                setNotFoundPin(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                tab === 'create'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create New PIN Space
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
              {notFoundPin && (
                <button
                  type="button"
                  onClick={() => switchToCreateWithPin(notFoundPin)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Create a new space with PIN {notFoundPin}
                </button>
              )}
            </div>
          )}

          {tab === 'unlock' ? (
            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="unlock-pin-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  4-Digit Share PIN (0000–9999)
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="unlock-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    autoComplete="off"
                    placeholder="••••"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full pl-10 pr-11 py-2.5 text-lg font-bold tracking-[0.35em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPin ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Opens in <span className="font-semibold text-slate-700">Viewer Mode (Read-Only)</span> by default.
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={unlockAsOwner}
                  onChange={(e) => setUnlockAsOwner(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                />
                <span>Also unlock Owner / Editor Mode right away</span>
              </label>

              {unlockAsOwner && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label
                    htmlFor="unlock-owner-edit-pin"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Owner Edit PIN (if set for this space)
                  </label>
                  <div className="relative">
                    <ShieldCheck
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="unlock-owner-edit-pin"
                      type={showOwnerEditPin ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      autoComplete="off"
                      placeholder="•••• (optional)"
                      value={ownerEditPinInput}
                      onChange={(e) =>
                        setOwnerEditPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      className="w-full pl-9 pr-10 py-2 text-sm font-bold tracking-[0.25em] font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnerEditPin((v) => !v)}
                      aria-label={showOwnerEditPin ? 'Hide Owner Edit PIN' : 'Show Owner Edit PIN'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showOwnerEditPin ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {!currentUser && isFirebaseConfigured && (
                    <p className="text-[11px] text-slate-500">
                      For Cloud Shared spaces, sign in with your Owner Google account above first.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || pinInput.length !== 4}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? 'Unlocking...' : unlockAsOwner ? 'Unlock as Owner' : 'View Shared Journey'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="create-space-label"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Journey Name
                </label>
                <input
                  id="create-space-label"
                  type="text"
                  maxLength={80}
                  required
                  value={displayLabel}
                  onChange={(e) => setDisplayLabel(e.target.value)}
                  placeholder="e.g., Summer Cut 2026"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="create-pin-input" className="text-xs font-semibold text-slate-700">
                    4-Digit Share PIN (for viewing)
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewPin(generateRandomFourDigitPin())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="create-pin-input"
                    type={showNewPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    autoComplete="off"
                    placeholder="••••"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full pl-10 pr-11 py-2.5 text-lg font-bold tracking-[0.35em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPin((v) => !v)}
                    aria-label={showNewPin ? 'Hide Share PIN' : 'Show Share PIN'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewPin ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="create-edit-pin-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  4-Digit Owner Edit PIN (Optional)
                </label>
                <div className="relative">
                  <ShieldCheck
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="create-edit-pin-input"
                    type={showNewEditPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    placeholder="•••• (optional extra edit lock)"
                    value={newEditPin}
                    onChange={(e) => setNewEditPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full pl-10 pr-11 py-2 text-sm font-bold tracking-[0.25em] font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewEditPin((v) => !v)}
                    aria-label={showNewEditPin ? 'Hide Owner Edit PIN' : 'Show Owner Edit PIN'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewEditPin ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Initial Dataset</div>
                <div className="grid grid-cols-1 gap-1.5 text-xs">
                  {hasLegacy && (
                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="radio"
                        name="starter"
                        checked={starterChoice === 'migrate'}
                        onChange={() => setStarterChoice('migrate')}
                        className="accent-emerald-600"
                      />
                      <span className="font-medium text-slate-800">
                        Keep my existing local FitSpin data
                      </span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input
                      type="radio"
                      name="starter"
                      checked={starterChoice === 'sample'}
                      onChange={() => setStarterChoice('sample')}
                      className="accent-emerald-600"
                    />
                    <span className="font-medium text-slate-800">Start with Sample Journey</span>
                  </label>
                  <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input
                      type="radio"
                      name="starter"
                      checked={starterChoice === 'empty'}
                      onChange={() => setStarterChoice('empty')}
                      className="accent-emerald-600"
                    />
                    <span className="font-medium text-slate-800">Start with Clean Empty Slate</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || newPin.length !== 4}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {loading
                  ? 'Creating...'
                  : currentUser
                    ? 'Create & Sync to Cloud'
                    : 'Create in Local Fallback Mode'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
