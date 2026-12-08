import React, { useEffect, useState } from 'react';
import { Award, Minus, Plus, RotateCcw, Scale, Ticket, X } from 'lucide-react';
import { getTodayISO } from '../data/sampleData';
import { CelebrationEvent, WeightEntry } from '../types/journey';

interface StickerModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (date: string, count: number, note: string) => void;
}

export const StickerModal: React.FC<StickerModalProps> = ({ open, onClose, onSubmit }) => {
  const [date, setDate] = useState(getTodayISO());
  const [count, setCount] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setDate(getTodayISO());
      setCount(1);
      setNote('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeDate = date || getTodayISO();
    const safeCount = Math.min(20, Math.max(1, Math.floor(count) || 1));
    onSubmit(safeDate, safeCount, note.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sticker-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Ticket className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="sticker-modal-title" className="text-lg font-bold text-slate-900">
                Log Daily Stickers
              </h3>
              <p className="text-xs text-slate-500">
                Choose a date and how many stickers you earned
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="sticker-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Date
            </label>
            <input
              id="sticker-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label htmlFor="sticker-count" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Number of Stickers for this Day
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCount(num)}
                    className={`w-10 h-10 text-sm font-mono-num font-bold rounded-xl border transition-colors cursor-pointer ${
                      count === num
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>

              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 px-1 h-10 ml-auto">
                <button
                  type="button"
                  aria-label="Decrease stickers"
                  onClick={() => setCount((c) => Math.max(1, c - 1))}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Minus className="w-4 h-4" aria-hidden="true" />
                </button>
                <input
                  id="sticker-count"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={count}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setCount(Number.isFinite(val) ? Math.min(20, Math.max(1, val)) : 1);
                  }}
                  className="w-12 text-center text-sm font-mono-num font-bold bg-transparent text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Increase stickers"
                  onClick={() => setCount((c) => Math.min(20, c + 1))}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="sticker-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              id="sticker-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Ăn uống lành mạnh cả ngày & uống đủ 2.5L nước..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 cursor-pointer font-mono-num"
            >
              Save +{count} {count === 1 ? 'Sticker' : 'Stickers'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface WeightModalProps {
  open: boolean;
  defaultWeight: number | null;
  nextThreshold: number | null;
  editingEntry?: WeightEntry | null;
  onClose: () => void;
  onSubmit: (weight: number, date: string, note: string, editId?: string) => void;
}

export const WeightModal: React.FC<WeightModalProps> = ({
  open,
  defaultWeight,
  nextThreshold,
  editingEntry,
  onClose,
  onSubmit,
}) => {
  const [weightStr, setWeightStr] = useState(
    defaultWeight !== null ? String(defaultWeight) : ''
  );
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      if (editingEntry) {
        setWeightStr(String(editingEntry.weight));
        setDate(editingEntry.date);
        setNote(editingEntry.note);
      } else {
        setWeightStr(defaultWeight !== null ? String(defaultWeight) : '');
        setDate(getTodayISO());
        setNote('');
      }
    }
  }, [open, defaultWeight, editingEntry]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(weightStr);
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 300) return;
    onSubmit(Number(parsed.toFixed(1)), date, note.trim(), editingEntry?.id);
    onClose();
  };

  const isEditing = Boolean(editingEntry);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weight-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800">
              <Scale className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="weight-modal-title" className="text-lg font-bold text-slate-900">
                {isEditing ? 'Edit Weight Entry' : 'Log Weight Entry'}
              </h3>
              <p className="text-xs text-slate-500">
                {nextThreshold !== null ? (
                  <>
                    Next spin ticket: weight &lt;{' '}
                    <span className="font-mono-num font-semibold text-orange-600">
                      {nextThreshold.toFixed(1)} kg
                    </span>{' '}
                    (+1 spin ticket)
                  </>
                ) : (
                  'Set your starting weight in Targets to unlock < 1.0 kg spin tickets'
                )}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="weight-kg" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Weight (kg)
              </label>
              <input
                id="weight-kg"
                type="number"
                step="0.1"
                min="20"
                max="300"
                required
                placeholder="e.g., 64.5"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                className="w-full px-3.5 py-2 text-base font-bold font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="weight-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Date
              </label>
              <input
                id="weight-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono-num bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="weight-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Notes (Optional)
            </label>
            <input
              id="weight-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Morning weigh-in before breakfast"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer"
            >
              {isEditing ? 'Update Weight' : 'Save Weight'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ResetModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ResetModal: React.FC<ResetModalProps> = ({ open, onClose, onConfirm }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
    >
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </div>
          <h3 id="reset-modal-title" className="text-lg font-bold text-slate-900">
            Clear All Data?
          </h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          This permanently clears your starting weight, goal weight, weight logs, sticker logs,
          available spins, used spins, won prizes, and all spin ticket history.
        </p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 cursor-pointer"
          >
            Yes, Clear All Data
          </button>
        </div>
      </div>
    </div>
  );
};

interface CelebrationModalProps {
  event: CelebrationEvent | null;
  onClose: () => void;
}

export const CelebrationModal: React.FC<CelebrationModalProps> = ({ event, onClose }) => {
  if (!event) return null;

  const isWin = event.type === 'win';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-7 shadow-2xl text-center space-y-5">
        <div
          className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
            isWin
              ? 'bg-orange-50 border border-orange-200 text-orange-600'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
          }`}
        >
          <Award className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {isWin
              ? 'Reward Wheel Winner'
              : event.type === 'sticker'
                ? '15-Sticker Milestone'
                : 'Weight Loss Milestone'}
          </div>
          <h3 id="celebration-modal-title" className="text-2xl font-extrabold text-slate-900">
            {event.title}
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{event.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {typeof event.spinsEarned === 'number' && event.spinsEarned > 0 && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 font-bold text-sm font-mono-num">
              +{event.spinsEarned} Spin {event.spinsEarned === 1 ? 'Ticket' : 'Tickets'} Added
            </div>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={onClose}
            className={`w-full py-3 px-6 text-sm font-bold text-white rounded-xl transition-colors cursor-pointer ${
              isWin ? 'bg-orange-600 hover:bg-orange-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {isWin ? 'Awesome, Claim Later' : 'Keep Going!'}
          </button>
        </div>
      </div>
    </div>
  );
};
