import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit2, Plus, Settings2, Trash2 } from 'lucide-react';
import { WeightEntry } from '../types/journey';
import { getNextThreshold } from '../utils/milestones';

interface WeightTrackerProps {
  startingWeight: number | null;
  goalWeight: number | null;
  lowestRecordedWeight: number | null;
  ticketsFromWeight: number;
  rewardedThresholds: number[];
  weights: WeightEntry[];
  readOnly?: boolean;
  onOpenWeightModal: () => void;
  onEditWeight: (entry: WeightEntry) => void;
  onUpdateTargets: (startingWeight: number, goalWeight: number | null) => void;
  onDeleteWeight: (id: string) => void;
}

function formatDateAxis(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const WeightTracker: React.FC<WeightTrackerProps> = ({
  startingWeight,
  goalWeight,
  lowestRecordedWeight,
  ticketsFromWeight,
  rewardedThresholds,
  weights,
  readOnly = false,
  onOpenWeightModal,
  onEditWeight,
  onUpdateTargets,
  onDeleteWeight,
}) => {
  const [editingTargets, setEditingTargets] = useState(false);
  const [draftStart, setDraftStart] = useState(
    startingWeight !== null ? String(startingWeight) : ''
  );
  const [draftGoal, setDraftGoal] = useState(
    goalWeight !== null ? String(goalWeight) : ''
  );

  const sortedAsc = useMemo(() => {
    return [...weights].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt - b.createdAt;
    });
  }, [weights]);

  const sortedDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  const currentWeight =
    sortedAsc.length > 0 ? sortedAsc[sortedAsc.length - 1].weight : startingWeight;
  const totalLost =
    startingWeight !== null && currentWeight !== null
      ? startingWeight - currentWeight
      : null;
  const remainingToGoal =
    goalWeight !== null && currentWeight !== null
      ? Math.max(0, currentWeight - goalWeight)
      : null;
  const goalReached =
    goalWeight !== null && currentWeight !== null ? currentWeight <= goalWeight : false;

  const nextThreshold = getNextThreshold(startingWeight, rewardedThresholds);

  const chartData = useMemo(() => {
    return sortedAsc.map((entry) => ({
      ...entry,
      label: formatDateAxis(entry.date),
      diffFromStart:
        startingWeight !== null
          ? Number((entry.weight - startingWeight).toFixed(1))
          : null,
    }));
  }, [sortedAsc, startingWeight]);

  const yDomain = useMemo(() => {
    const values = sortedAsc.map((w) => w.weight);
    if (startingWeight !== null) values.push(startingWeight);
    if (goalWeight !== null) values.push(goalWeight);
    if (values.length === 0) return [50, 80];
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    return [Math.floor(minVal - 1), Math.ceil(maxVal + 1)];
  }, [sortedAsc, startingWeight, goalWeight]);

  const handleOpenEdit = () => {
    setDraftStart(startingWeight !== null ? String(startingWeight) : '');
    setDraftGoal(goalWeight !== null ? String(goalWeight) : '');
    setEditingTargets((prev) => !prev);
  };

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStart = parseFloat(draftStart);
    if (!Number.isFinite(parsedStart) || parsedStart <= 20 || parsedStart > 300) return;
    const parsedGoal = draftGoal.trim() ? parseFloat(draftGoal) : null;
    if (
      parsedGoal !== null &&
      (!Number.isFinite(parsedGoal) || parsedGoal <= 20 || parsedGoal > 300)
    ) {
      return;
    }
    onUpdateTargets(
      Number(parsedStart.toFixed(1)),
      parsedGoal !== null ? Number(parsedGoal.toFixed(1)) : null
    );
    setEditingTargets(false);
  };

  return (
    <section
      id="weight-tracker"
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
            {startingWeight !== null && nextThreshold !== null ? (
              <>
                <span>
                  Lowest:{' '}
                  <span className="font-mono-num text-slate-700">
                    {(lowestRecordedWeight ?? startingWeight).toFixed(1)} kg
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Next spin ticket:{' '}
                  <span className="font-mono-num text-emerald-700 font-semibold">
                    weight &lt; {nextThreshold.toFixed(1)} kg
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-orange-700 font-semibold">
                  {ticketsFromWeight} {ticketsFromWeight === 1 ? 'ticket' : 'tickets'} earned
                </span>
              </>
            ) : (
              <span>Set your starting weight to activate &lt; 1.0 kg spin ticket milestones</span>
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
            Weight Progress &amp; Spin Milestones
          </h2>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              {startingWeight === null ? 'Set Targets' : 'Targets'}
            </button>
            <button
              type="button"
              onClick={onOpenWeightModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Log Weight
            </button>
          </div>
        )}
      </div>

      {/* Inline Target Editor */}
      {!readOnly && editingTargets && (
        <form
          onSubmit={handleSaveTargets}
          className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[120px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Starting Weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min="25"
              max="300"
              required
              placeholder="e.g. 68.5"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex-1 min-w-[120px]">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Goal Weight (kg, Optional)
            </label>
            <input
              type="number"
              step="0.1"
              min="25"
              max="300"
              placeholder="e.g. 60.0"
              value={draftGoal}
              onChange={(e) => setDraftGoal(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 cursor-pointer"
            >
              Save Targets
            </button>
            <button
              type="button"
              onClick={() => setEditingTargets(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/50">
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Starting</div>
          <div className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
            {startingWeight !== null ? (
              <>
                {startingWeight.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kg</span>
              </>
            ) : (
              <span className="text-slate-400">Not set</span>
            )}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Current</div>
          <div className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
            {currentWeight !== null ? (
              <>
                {currentWeight.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kg</span>
              </>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Total Lost</div>
          <div
            className={`text-lg font-bold font-mono-num mt-0.5 ${
              totalLost !== null && totalLost > 0 ? 'text-emerald-700' : 'text-slate-700'
            }`}
          >
            {totalLost !== null ? (
              <>
                {totalLost >= 0 ? `-${totalLost.toFixed(1)}` : `+${Math.abs(totalLost).toFixed(1)}`}{' '}
                <span className="text-xs font-normal text-slate-500">kg</span>
              </>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">
            {goalWeight !== null ? `To Goal (${goalWeight.toFixed(1)} kg)` : 'Goal Weight'}
          </div>
          <div
            className={`text-lg font-bold font-mono-num mt-0.5 ${
              goalReached ? 'text-emerald-700' : 'text-orange-600'
            }`}
          >
            {remainingToGoal === null ? (
              <span className="text-slate-400">Not set</span>
            ) : goalReached ? (
              'Goal Met'
            ) : (
              `${remainingToGoal.toFixed(1)} kg`
            )}
          </div>
        </div>
      </div>

      {/* Weight Progress Chart */}
      <div className="h-64 w-full">
        {chartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 text-center px-4">
            <p className="text-sm font-medium text-slate-600">No weight entries logged yet</p>
            <p className="text-xs text-slate-500 mt-1">
              {goalWeight !== null
                ? `Log your current weight to track your curve toward ${goalWeight.toFixed(1)} kg.`
                : 'Log your current weight and set your starting weight to earn spin tickets.'}
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenWeightModal}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Log First Weight
              </button>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                domain={yDomain}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                unit=" kg"
                width={56}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const item = payload[0].payload as WeightEntry & {
                    label: string;
                    diffFromStart: number | null;
                  };
                  return (
                    <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-md text-xs space-y-1">
                      <div className="font-semibold text-slate-900">{item.label}</div>
                      <div className="font-mono-num text-sm font-bold text-emerald-700">
                        {item.weight.toFixed(1)} kg
                      </div>
                      {item.diffFromStart !== null && (
                        <div className="text-slate-500 font-mono-num">
                          vs Start:{' '}
                          {item.diffFromStart > 0 ? `+${item.diffFromStart}` : item.diffFromStart} kg
                        </div>
                      )}
                      {item.note && <div className="text-slate-600 max-w-[180px]">{item.note}</div>}
                    </div>
                  );
                }}
              />
              {goalWeight !== null && (
                <ReferenceLine
                  y={goalWeight}
                  stroke="#EA580C"
                  strokeDasharray="5 5"
                  strokeWidth={1.75}
                  label={{
                    value: `Goal ${goalWeight.toFixed(1)} kg`,
                    position: 'insideTopRight',
                    fill: '#EA580C',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="weight"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#059669', strokeWidth: 2, stroke: '#FFFFFF' }}
                activeDot={{ r: 6, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Weight History Table */}
      {sortedDesc.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Weight History ({sortedDesc.length})
          </h3>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 pr-1">
            {sortedDesc.map((entry) => {
              const delta = startingWeight !== null ? entry.weight - startingWeight : null;
              return (
                <div
                  key={entry.id}
                  className="py-2 flex items-center justify-between gap-3 text-sm hover:bg-slate-50/80 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-bold text-slate-900">
                        {entry.weight.toFixed(1)} kg
                      </span>
                      {delta !== null && (
                        <span
                          className={`text-xs font-mono-num font-medium ${
                            delta <= 0 ? 'text-emerald-700' : 'text-orange-600'
                          }`}
                        >
                          {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} kg
                        </span>
                      )}
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-mono-num text-slate-500">
                        {formatDateAxis(entry.date)}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">{entry.note}</p>
                    )}
                  </div>
                  {!readOnly && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditWeight(entry)}
                        aria-label={`Edit weight entry from ${entry.date}`}
                        className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWeight(entry.id)}
                        aria-label={`Delete weight entry from ${entry.date}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
