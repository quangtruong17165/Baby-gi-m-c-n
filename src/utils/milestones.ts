import { JourneyState, WeightEntry } from '../types/journey';

/**
 * Computes the first downward 1.0 kg threshold from startingWeight.
 * - Whole number (e.g. 64.0, 70.0) -> startingWeight (e.g. 64, 70)
 * - Decimal (e.g. 64.5, 68.2) -> Math.floor(startingWeight) (e.g. 64, 68)
 * Uses integer tenths to avoid IEEE-754 floating-point precision drift.
 */
export function getFirstThreshold(startingWeight: number): number {
  const startTenths = Math.round(startingWeight * 10);
  return Math.floor(startTenths / 10);
}

/**
 * Returns the next unrewarded downward threshold T_k = firstThreshold - (k - 1).
 */
export function getNextThreshold(
  startingWeight: number | null,
  rewardedThresholds: number[]
): number | null {
  if (startingWeight === null) return null;
  const first = getFirstThreshold(startingWeight);
  const rewardedSet = new Set(rewardedThresholds);
  let candidate = first;
  while (rewardedSet.has(candidate) && candidate > 1) {
    candidate -= 1;
  }
  return candidate;
}

export interface WeightMilestoneAchievement {
  threshold: number;
  date: string;
  weight: number;
  createdAt: number;
}

/**
 * Derives all satisfied downward thresholds (< T_k) chronologically across valid weight entries.
 * Each threshold grants 1 spin ticket directly (NOT stickers) and is never double-counted on fluctuations.
 */
export function deriveWeightMilestones(
  startingWeight: number | null,
  weights: WeightEntry[]
): {
  lowestRecordedWeight: number | null;
  rewardedThresholds: number[];
  achievements: WeightMilestoneAchievement[];
} {
  if (startingWeight === null) {
    if (weights.length === 0) {
      return {
        lowestRecordedWeight: null,
        rewardedThresholds: [],
        achievements: [],
      };
    }
    const minOnly = Math.min(...weights.map((w) => w.weight));
    return {
      lowestRecordedWeight: minOnly,
      rewardedThresholds: [],
      achievements: [],
    };
  }

  if (weights.length === 0) {
    return {
      lowestRecordedWeight: startingWeight,
      rewardedThresholds: [],
      achievements: [],
    };
  }

  const sortedAsc = [...weights].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt - b.createdAt;
  });

  const firstThreshold = getFirstThreshold(startingWeight);
  const rewardedSet = new Set<number>();
  const rewardedThresholds: number[] = [];
  const achievements: WeightMilestoneAchievement[] = [];

  let minWeight = startingWeight;

  for (const entry of sortedAsc) {
    if (entry.weight < minWeight) {
      minWeight = entry.weight;
    }
    const weightTenths = Math.round(entry.weight * 10);

    for (let t = firstThreshold; t >= 20; t -= 1) {
      if (weightTenths < t * 10) {
        if (!rewardedSet.has(t)) {
          rewardedSet.add(t);
          rewardedThresholds.push(t);
          achievements.push({
            threshold: t,
            date: entry.date,
            weight: entry.weight,
            createdAt: entry.createdAt,
          });
        }
      } else {
        break;
      }
    }
  }

  return {
    lowestRecordedWeight: minWeight,
    rewardedThresholds,
    achievements,
  };
}

/**
 * Reconciles JourneyState from its single sources of truth:
 * - stickerLogs -> totalStickers -> ticketsFromStickers = Math.floor(totalStickers / 15)
 * - startingWeight + weights -> rewardedThresholds -> ticketsFromWeight = rewardedThresholds.length
 * - totalEarnedTickets = ticketsFromStickers + ticketsFromWeight
 * - availableSpins = Math.max(0, totalEarnedTickets - spinsUsed)
 */
export function reconcileJourneyState(state: JourneyState): JourneyState {
  const cleanLogs = state.stickerLogs.map((log) => ({
    ...log,
    count: Math.max(1, Math.floor(log.count)),
  }));

  const totalStickers = cleanLogs.reduce((sum, log) => sum + log.count, 0);
  const ticketsFromStickers = Math.floor(totalStickers / 15);

  const { lowestRecordedWeight, rewardedThresholds } = deriveWeightMilestones(
    state.startingWeight,
    state.weights
  );
  const ticketsFromWeight = rewardedThresholds.length;

  const totalEarnedTickets = ticketsFromStickers + ticketsFromWeight;
  const safeSpinsUsed = Math.max(0, Math.floor(state.spinsUsed));
  const availableSpins = Math.max(0, totalEarnedTickets - safeSpinsUsed);

  return {
    ...state,
    stickerLogs: cleanLogs,
    lowestRecordedWeight,
    rewardedThresholds,
    totalStickers,
    ticketsFromStickers,
    ticketsFromWeight,
    spinsUsed: safeSpinsUsed,
    availableSpins,
  };
}
