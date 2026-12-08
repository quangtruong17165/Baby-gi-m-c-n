import React, { useState } from 'react';
import { Check, Edit2, History, Plus, Trash2, Trophy, X } from 'lucide-react';
import { WHEEL_PALETTE } from '../data/sampleData';
import { RewardItem, SpinTicketEvent, SpinTicketEventType, WonReward } from '../types/journey';

interface RewardManagerProps {
  rewards: RewardItem[];
  wonRewards: WonReward[];
  spinHistory: SpinTicketEvent[];
  readOnly?: boolean;
  onAddReward: (title: string, color: string) => void;
  onUpdateReward: (id: string, updates: Partial<Pick<RewardItem, 'title' | 'color' | 'active'>>) => void;
  onDeleteReward: (id: string) => void;
  onToggleWonClaimed: (id: string) => void;
  onDeleteWonReward: (id: string) => void;
}

function formatWonDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatHistoryTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSpinEventLabel(type: SpinTicketEventType): string {
  switch (type) {
    case 'weight_milestone':
      return 'Weight Milestone';
    case 'sticker_milestone':
      return 'Sticker Milestone';
    case 'spin_used':
      return 'Wheel Spin';
    case 'adjustment':
      return 'Adjustment';
  }
}

export const RewardManager: React.FC<RewardManagerProps> = ({
  rewards,
  wonRewards,
  spinHistory,
  readOnly = false,
  onAddReward,
  onUpdateReward,
  onDeleteReward,
  onToggleWonClaimed,
  onDeleteWonReward,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState(WHEEL_PALETTE[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editColor, setEditColor] = useState(WHEEL_PALETTE[0]);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'unclaimed'>('all');
  const [ticketFilter, setTicketFilter] = useState<'all' | 'earned' | 'used'>('all');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddReward(trimmed, newColor);
    setNewTitle('');
    // Rotate default color for next entry
    const nextIdx = (WHEEL_PALETTE.indexOf(newColor) + 1) % WHEEL_PALETTE.length;
    setNewColor(WHEEL_PALETTE[nextIdx]);
  };

  const startEdit = (item: RewardItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditColor(item.color);
  };

  const saveEdit = (id: string) => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    onUpdateReward(id, { title: trimmed, color: editColor });
    setEditingId(null);
  };

  const filteredWon = wonRewards.filter((w) =>
    historyFilter === 'unclaimed' ? !w.claimed : true
  );
  const unclaimedCount = wonRewards.filter((w) => !w.claimed).length;

  const filteredTickets = spinHistory.filter((ev) => {
    if (ticketFilter === 'earned') return ev.delta > 0;
    if (ticketFilter === 'used') return ev.type === 'spin_used';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Customizable Reward List Table */}
      <section
        id="prize-table"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>{rewards.filter((r) => r.active).length} active on wheel</span>
            <span aria-hidden="true">·</span>
            <span>{rewards.length} total rewards</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            Customizable Reward List
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Add, edit, or toggle prizes to update the wheel segments in real time.
          </p>
        </div>

        {/* Add New Reward Form (Owner only) */}
        {!readOnly && (
          <form onSubmit={handleAdd} className="space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Add custom prize (e.g., 1 ly trà sữa ít đường)..."
                maxLength={60}
                className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
              <button
                type="submit"
                disabled={!newTitle.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Color:</span>
              <div className="flex items-center gap-1.5">
                {WHEEL_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewColor(hex)}
                    aria-label={`Select color ${hex}`}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                      newColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </form>
        )}

        {/* Reward Table */}
        {rewards.length === 0 ? (
          <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-sm font-medium text-slate-600">Your reward list is empty</p>
            <p className="text-xs text-slate-500 mt-1">
              Add motivating treats or self-care rewards above to populate the wheel.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2 pr-2 w-10">Active</th>
                  <th className="py-2 px-2">Reward Name</th>
                  {!readOnly && <th className="py-2 pl-2 text-right w-20">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rewards.map((item) => {
                  const isEditing = !readOnly && editingId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 pr-2 align-middle">
                        <input
                          type="checkbox"
                          checked={item.active}
                          disabled={readOnly}
                          onChange={(e) => onUpdateReward(item.id, { active: e.target.checked })}
                          aria-label={`Toggle ${item.title} on wheel`}
                          className="w-4 h-4 rounded accent-emerald-600 cursor-pointer disabled:cursor-default"
                        />
                      </td>
                      <td className="py-2.5 px-2 align-middle">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              maxLength={60}
                              className="w-full px-2.5 py-1 text-sm bg-white border border-emerald-400 rounded-lg focus:outline-none"
                              autoFocus
                            />
                            <div className="flex items-center gap-1.5">
                              {WHEEL_PALETTE.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setEditColor(hex)}
                                  className={`w-4 h-4 rounded-full cursor-pointer ${
                                    editColor === hex ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                                  }`}
                                  style={{ backgroundColor: hex }}
                                  aria-label={`Edit color ${hex}`}
                                />
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: item.color }}
                              aria-hidden="true"
                            />
                            <span
                              className={`truncate font-medium ${
                                item.active ? 'text-slate-900' : 'text-slate-400 line-through'
                              }`}
                            >
                              {item.title}
                            </span>
                          </div>
                        )}
                      </td>
                      {!readOnly && (
                        <td className="py-2.5 pl-2 text-right align-middle whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEdit(item.id)}
                                aria-label="Save reward edit"
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              >
                                <Check className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                aria-label="Cancel reward edit"
                                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                <X className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                aria-label={`Edit ${item.title}`}
                                className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteReward(item.id)}
                                aria-label={`Delete ${item.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Won Rewards History */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span className="font-mono-num">{wonRewards.length} won</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-orange-600 font-semibold">
                {unclaimedCount} unclaimed
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
              Won Rewards History
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setHistoryFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                historyFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setHistoryFilter('unclaimed')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                historyFilter === 'unclaimed'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unclaimed
            </button>
          </div>
        </div>

        {filteredWon.length === 0 ? (
          <div className="py-7 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <Trophy className="w-6 h-6 text-slate-300 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-600">
              {historyFilter === 'unclaimed' ? 'All rewards claimed' : 'No rewards won yet'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {historyFilter === 'unclaimed'
                ? 'Spin the wheel to unlock your next treat.'
                : 'Earn a spin and test your luck on the wheel above.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
            {filteredWon.map((won) => (
              <div
                key={won.id}
                className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 px-2 -mx-2 rounded-lg transition-colors"
              >
                <label
                  className={`flex items-center gap-3 min-w-0 flex-1 ${
                    readOnly ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={won.claimed}
                    disabled={readOnly}
                    onChange={() => onToggleWonClaimed(won.id)}
                    className="w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer disabled:cursor-default"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: won.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium truncate ${
                        won.claimed ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {won.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-num">{formatWonDate(won.wonAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={won.claimed ? 'text-emerald-700 font-medium' : 'text-orange-600 font-medium'}>
                        {won.claimed ? 'Claimed' : 'Ready to redeem'}
                      </span>
                    </div>
                  </div>
                </label>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onDeleteWonReward(won.id)}
                    aria-label={`Remove ${won.title} from history`}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Spin Ticket History */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span className="font-mono-num">{spinHistory.length} events</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {spinHistory.filter((ev) => ev.delta > 0).length} earned
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
              Spin Ticket History
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTicketFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                ticketFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setTicketFilter('earned')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                ticketFilter === 'earned'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Earned
            </button>
            <button
              type="button"
              onClick={() => setTicketFilter('used')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                ticketFilter === 'used'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Used
            </button>
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="py-7 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <History className="w-6 h-6 text-slate-300 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-600">No spin ticket history</p>
            <p className="text-xs text-slate-500 mt-1">
              Tickets earned from 15 stickers, weight thresholds, or wheel spins appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
            {filteredTickets.map((ev) => {
              const isPositive = ev.delta > 0;
              const isUsed = ev.type === 'spin_used';
              return (
                <div
                  key={ev.id}
                  className="py-2.5 flex items-center justify-between gap-3 px-2 -mx-2 rounded-lg hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {ev.description}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span className="font-mono-num">{formatHistoryTimestamp(ev.timestamp)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getSpinEventLabel(ev.type)}</span>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-bold shrink-0 ${
                      isPositive
                        ? 'text-emerald-700'
                        : isUsed
                          ? 'text-orange-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {ev.delta > 0 ? `+${ev.delta}` : ev.delta}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
