import React, { useMemo, useState } from 'react';
import {
  Apple,
  Award,
  Bike,
  Droplets,
  Dumbbell,
  FileSpreadsheet,
  Flame,
  Footprints,
  Gift,
  Heart,
  Leaf,
  Minus,
  Plus,
  Salad,
  Smile,
  Star,
  Sun,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { getTodayISO } from '../data/sampleData';
import { StickerLogEntry } from '../types/journey';

interface StickerBoardProps {
  totalStickers: number;
  justCompletedCard: boolean;
  stickerLogs: StickerLogEntry[];
  readOnly?: boolean;
  onOpenStickerModal: () => void;
  onOpenImportModal: () => void;
  onQuickAddStickers: (date: string, count: number, note: string) => void;
  onDeleteStickerLog: (id: string) => void;
}

const STICKER_ICONS = [
  Apple,
  Salad,
  Droplets,
  Flame,
  Heart,
  Dumbbell,
  Leaf,
  Sun,
  Footprints,
  Bike,
  Zap,
  Smile,
  Star,
  Award,
  Trophy,
];

function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateHeading(isoDate: string): string {
  const today = getTodayISO();
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const formatted = date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return isoDate === today ? `Today · ${formatted}` : formatted;
}

export const StickerBoard: React.FC<StickerBoardProps> = ({
  totalStickers,
  justCompletedCard,
  stickerLogs,
  readOnly = false,
  onOpenStickerModal,
  onOpenImportModal,
  onQuickAddStickers,
  onDeleteStickerLog,
}) => {
  const [quickDate, setQuickDate] = useState<string>(() => getTodayISO());
  const [quickCount, setQuickCount] = useState<number>(1);
  const [quickNote, setQuickNote] = useState('');

  // When justCompletedCard is true (briefly after hitting 15, 30, 45...), show 15/15 filled!
  const cardIndex = justCompletedCard
    ? Math.max(1, Math.floor(totalStickers / 15))
    : Math.floor(totalStickers / 15) + 1;
  const filledInCurrentCard = justCompletedCard ? 15 : totalStickers % 15;
  const remainingForSpin = 15 - filledInCurrentCard;
  const progressPct = Math.round((filledInCurrentCard / 15) * 100);

  // Expand stickerLogs chronologically by date into individual sticker tokens
  const chronologicalTokens = useMemo(() => {
    const sorted = [...stickerLogs].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt - b.createdAt;
    });
    const tokens: Array<{ date: string; note: string }> = [];
    for (const log of sorted) {
      const safeCount = Math.max(1, Math.floor(log.count));
      for (let i = 0; i < safeCount; i++) {
        tokens.push({ date: log.date, note: log.note });
      }
    }
    return tokens;
  }, [stickerLogs]);

  // Slice tokens belonging to the active 15-slot stamp card
  const currentCardTokens = useMemo(() => {
    const startIdx = (cardIndex - 1) * 15;
    return chronologicalTokens.slice(startIdx, startIdx + 15);
  }, [chronologicalTokens, cardIndex]);

  // Group stickerLogs by date (newest date first)
  const groupedLogsByDate = useMemo(() => {
    const sorted = [...stickerLogs].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt - a.createdAt;
    });

    const groups: Array<{ date: string; totalCount: number; items: StickerLogEntry[] }> = [];
    for (const entry of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.date === entry.date) {
        last.items.push(entry);
        last.totalCount += entry.count;
      } else {
        groups.push({ date: entry.date, totalCount: entry.count, items: [entry] });
      }
    }
    return groups;
  }, [stickerLogs]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenDate = quickDate || getTodayISO();
    const safeCount = Math.min(20, Math.max(1, Math.floor(quickCount) || 1));
    onQuickAddStickers(chosenDate, safeCount, quickNote.trim());
    setQuickNote('');
  };

  return (
    <section
      id="sticker-board"
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
    >
      {/* Header & Milestone Progress */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>Stamp Card #{cardIndex}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{totalStickers} lifetime stickers</span>
            <span aria-hidden="true">·</span>
            <span>Ordered by date</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            Healthy Progress Sticker Board
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {justCompletedCard ? (
              <span className="text-emerald-700 font-semibold">
                Card complete! +1 Reward Wheel Spin unlocked.
              </span>
            ) : (
              <>
                Earn{' '}
                <span className="font-mono-num font-semibold text-emerald-700">
                  {remainingForSpin}
                </span>{' '}
                more {remainingForSpin === 1 ? 'sticker' : 'stickers'} to unlock +1 wheel spin.
              </>
            )}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={onOpenStickerModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Log Stickers
            </button>
          </div>
        )}
      </div>

      {/* Slim Progress Meter */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>Current Card Progress</span>
          <span className="font-mono-num font-semibold text-slate-900">
            {filledInCurrentCard} / 15 ({progressPct}%)
          </span>
        </div>
        <div
          className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={filledInCurrentCard}
          aria-valuemin={0}
          aria-valuemax={15}
          aria-label="Sticker board progress toward next spin"
        >
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 15-Slot Sticker Grid (3 rows x 5 columns, ordered chronologically by date) */}
      <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
        {Array.from({ length: 15 }, (_, idx) => {
          const slotNumber = idx + 1;
          const isFilled = idx < filledInCurrentCard;
          const isNextSlot = idx === filledInCurrentCard;
          const isMilestoneSlot = slotNumber === 15;
          const IconComponent = STICKER_ICONS[idx % STICKER_ICONS.length];
          const slotToken = isFilled ? currentCardTokens[idx] : undefined;

          if (!isFilled) {
            return (
              <button
                key={slotNumber}
                type="button"
                disabled={readOnly}
                onClick={readOnly ? undefined : onOpenStickerModal}
                className={`relative aspect-square rounded-xl flex flex-col items-center justify-center p-1.5 transition-all duration-200 select-none ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  isNextSlot
                    ? 'bg-emerald-50/40 border border-dashed border-emerald-400 text-emerald-600 hover:bg-emerald-50'
                    : isMilestoneSlot
                      ? 'bg-amber-50/40 border border-dashed border-amber-300 text-amber-500 hover:bg-amber-50/70'
                      : 'bg-slate-50 border border-dashed border-slate-200 text-slate-300 hover:border-slate-300 hover:text-slate-400'
                }`}
                title={
                  readOnly
                    ? `Slot ${slotNumber}`
                    : isMilestoneSlot
                      ? 'Slot 15: Click to add stickers & unlock +1 Reward Wheel Spin'
                      : `Slot ${slotNumber}: Click to choose date & number of stickers`
                }
              >
                <span className="absolute top-1 left-1.5 text-[10px] font-mono-num leading-none text-slate-400">
                  {String(slotNumber).padStart(2, '0')}
                </span>

                {isMilestoneSlot ? (
                  <Gift className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500" aria-hidden="true" />
                ) : (
                  <IconComponent
                    className="w-5 h-5 sm:w-6 sm:h-6 scale-90 opacity-60"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}

                <span className="mt-1 text-[10px] font-medium leading-none truncate max-w-full">
                  {isMilestoneSlot ? '+1 Spin' : isNextSlot ? '+ Add' : ''}
                </span>
              </button>
            );
          }

          return (
            <div
              key={slotNumber}
              className={`relative aspect-square rounded-xl flex flex-col items-center justify-center p-1.5 transition-all duration-200 select-none ${
                isMilestoneSlot
                  ? 'bg-amber-50 border border-amber-300 text-amber-700 shadow-xs'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              }`}
              title={
                slotToken
                  ? `${formatDateShort(slotToken.date)}${
                      slotToken.note ? ` · ${slotToken.note}` : ''
                    }`
                  : `Sticker #${slotNumber} earned`
              }
            >
              <span
                className={`absolute top-1 left-1.5 text-[10px] font-mono-num leading-none ${
                  isMilestoneSlot ? 'text-amber-700 font-bold' : 'text-emerald-600 font-semibold'
                }`}
              >
                {String(slotNumber).padStart(2, '0')}
              </span>

              <IconComponent
                className="w-5 h-5 sm:w-6 sm:h-6 scale-100 mt-1"
                strokeWidth={2.25}
                aria-hidden="true"
              />

              <span className="mt-1 text-[10px] font-mono-num font-semibold leading-none truncate max-w-full">
                {slotToken
                  ? formatDateShort(slotToken.date)
                  : isMilestoneSlot
                    ? 'Spin!'
                    : 'Earned'}
              </span>
            </div>
          );
        })}
      </div>

      {/* Inline Add Stickers by Date & Count (Owner only) */}
      {!readOnly && (
        <form
          onSubmit={handleQuickSubmit}
          className="pt-4 border-t border-slate-100 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Add Stickers by Date
            </span>
            <span className="text-xs text-slate-500">
              Choose a date and number of stickers for that day
            </span>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            {/* Date Picker */}
            <input
              type="date"
              required
              aria-label="Sticker date"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              className="px-3 py-2 text-sm font-mono-num bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-emerald-500 focus:bg-white shrink-0"
            />

            {/* Daily Sticker Count Selector */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setQuickCount(num)}
                  className={`px-2.5 py-1 text-xs font-mono-num font-semibold rounded-lg transition-colors cursor-pointer ${
                    quickCount === num
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {num}
                </button>
              ))}
              <div className="flex items-center border-l border-slate-200 pl-1 ml-0.5">
                <button
                  type="button"
                  aria-label="Decrease sticker count"
                  onClick={() => setQuickCount((c) => Math.max(1, c - 1))}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={20}
                  aria-label="Stickers per day"
                  value={quickCount}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setQuickCount(Number.isFinite(val) ? Math.min(20, Math.max(1, val)) : 1);
                  }}
                  className="w-10 text-center text-xs font-mono-num font-bold bg-transparent text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Increase sticker count"
                  onClick={() => setQuickCount((c) => Math.min(20, c + 1))}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Note */}
            <input
              type="text"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Note (optional)..."
              className="flex-1 min-w-[140px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
            />

            {/* Submit */}
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer font-mono-num"
            >
              +{quickCount} {quickCount === 1 ? 'Sticker' : 'Stickers'}
            </button>
          </div>
        </form>
      )}

      {/* Sticker History Grouped by Date */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Stickers by Date ({groupedLogsByDate.length}{' '}
            {groupedLogsByDate.length === 1 ? 'day' : 'days'})
          </h3>
          <span className="text-xs font-mono-num text-slate-500">
            Total: {totalStickers}
          </span>
        </div>

        {groupedLogsByDate.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-sm text-slate-600 font-medium">No stickers logged yet</p>
            <p className="text-xs text-slate-500 mt-1">
              {readOnly
                ? 'The board owner has not logged any stickers yet.'
                : 'Pick a date and number of stickers above to claim your first stamp.'}
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenStickerModal}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Log First Stickers
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto space-y-3.5 pr-1">
            {groupedLogsByDate.map((group) => (
              <div key={group.date} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 pb-1 border-b border-slate-100">
                  <span className="font-mono-num text-slate-700">
                    {formatDateHeading(group.date)}
                  </span>
                  <span className="font-mono-num text-emerald-700">
                    +{group.totalCount} {group.totalCount === 1 ? 'sticker' : 'stickers'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2 flex items-center justify-between gap-3 hover:bg-slate-50/80 px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2 text-sm">
                        <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                          +{entry.count}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-900 truncate">
                          {entry.note ||
                            `Daily healthy progress (${entry.count} ${
                              entry.count === 1 ? 'sticker' : 'stickers'
                            })`}
                        </span>
                      </div>

                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => onDeleteStickerLog(entry.id)}
                          aria-label={`Delete sticker log on ${entry.date}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
