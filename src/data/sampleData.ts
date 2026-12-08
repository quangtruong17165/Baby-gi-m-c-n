import { JourneyState, RewardItem, SpinTicketEvent, StickerLogEntry } from '../types/journey';
import { reconcileJourneyState } from '../utils/milestones';

export const STORAGE_KEY = 'fitspin_journey_state_v1';

export const WHEEL_PALETTE = [
  '#059669', // Emerald 600
  '#EA580C', // Orange 600
  '#0D9488', // Teal 600
  '#D97706', // Amber 600
  '#0284C7', // Sky 600
  '#E11D48', // Rose 600
  '#65A30D', // Lime 600
  '#4F46E5', // Indigo 600
];

export const DEFAULT_REWARDS: RewardItem[] = [
  { id: 'r1', title: '1 Cheat Meal (Trà sữa / Pizza)', color: '#EA580C', active: true },
  { id: 'r2', title: 'Mua 1 món đồ tập mới', color: '#059669', active: true },
  { id: 'r3', title: '1 buổi xem phim rạp', color: '#0284C7', active: true },
  { id: 'r4', title: 'Ngủ nướng cuối tuần', color: '#D97706', active: true },
  { id: 'r5', title: '1 ly Matcha Latte ít đường', color: '#0D9488', active: true },
  { id: 'r6', title: 'Massage thư giãn 60 phút', color: '#E11D48', active: true },
];

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createEmptyState(): JourneyState {
  return {
    startingWeight: null,
    goalWeight: null,
    lowestRecordedWeight: null,
    rewardedThresholds: [],
    totalStickers: 0,
    ticketsFromStickers: 0,
    ticketsFromWeight: 0,
    spinsUsed: 0,
    availableSpins: 0,
    stickerLogs: [],
    weights: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    wonRewards: [],
    spinHistory: [],
    soundEnabled: true,
  };
}

export function createSampleState(): JourneyState {
  // 14 stickers (14/15 on Card #1 -> 1 sticker away from earning +1 sticker spin ticket!)
  // 3 weight milestones (<72.0, <71.0, <70.0) -> 3 weight spin tickets
  // 1 spin used -> 2 available spins!
  const sampleStickerLogs: StickerLogEntry[] = [
    { id: 'sl6', date: daysAgoISO(0), count: 2, note: 'Ăn sạch & uống đủ 2.5L nước', createdAt: Date.now() - 1000 * 60 * 60 },
    { id: 'sl5', date: daysAgoISO(1), count: 3, note: 'Đủ 3 bữa healthy trong ngày', createdAt: Date.now() - 1000 * 60 * 60 * 20 },
    { id: 'sl4', date: daysAgoISO(2), count: 2, note: 'Cắt tinh bột xấu & đồ ngọt', createdAt: Date.now() - 1000 * 60 * 60 * 44 },
    { id: 'sl3', date: daysAgoISO(3), count: 3, note: 'Eat clean cả ngày + 30p cardio', createdAt: Date.now() - 1000 * 60 * 60 * 68 },
    { id: 'sl2', date: daysAgoISO(4), count: 2, note: 'Salad ức gà & bữa tối nhẹ', createdAt: Date.now() - 1000 * 60 * 60 * 92 },
    { id: 'sl1', date: daysAgoISO(5), count: 2, note: 'Khởi động tuần mới lành mạnh', createdAt: Date.now() - 1000 * 60 * 60 * 116 },
  ];

  const sampleWeights = [
    { id: 'w1', date: daysAgoISO(21), weight: 72.0, note: 'Ngày bắt đầu hành trình!', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 21 },
    { id: 'w2', date: daysAgoISO(17), weight: 71.4, note: 'Xuống dưới 72.0 kg (+1 vé quay)', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 17 },
    { id: 'w3', date: daysAgoISO(14), weight: 70.8, note: 'Xuống dưới 71.0 kg (+1 vé quay)', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 14 },
    { id: 'w4', date: daysAgoISO(10), weight: 71.0, note: 'Hơi giữ nước sau buổi tập chân', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 10 },
    { id: 'w5', date: daysAgoISO(6), weight: 70.1, note: 'Ngủ đủ giấc và uống 2.5L nước', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 6 },
    { id: 'w6', date: daysAgoISO(2), weight: 69.4, note: 'Xuống dưới 70.0 kg (+1 vé quay)', createdAt: Date.now() - 1000 * 60 * 60 * 24 * 2 },
  ];

  const sampleSpinHistory: SpinTicketEvent[] = [
    {
      id: 'sh4',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
      type: 'weight_milestone',
      delta: 1,
      description: 'Weight 69.4 kg dropped < 70.0 kg',
    },
    {
      id: 'sh3',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
      type: 'spin_used',
      delta: -1,
      description: 'Spun Reward Wheel (Won: 1 ly Matcha Latte ít đường)',
    },
    {
      id: 'sh2',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString(),
      type: 'weight_milestone',
      delta: 1,
      description: 'Weight 70.8 kg dropped < 71.0 kg',
    },
    {
      id: 'sh1',
      timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 17).toISOString(),
      type: 'weight_milestone',
      delta: 1,
      description: 'Weight 71.4 kg dropped < 72.0 kg',
    },
  ];

  const raw: JourneyState = {
    startingWeight: 72.0,
    goalWeight: 64.0,
    lowestRecordedWeight: 69.4,
    rewardedThresholds: [72, 71, 70],
    totalStickers: 14,
    ticketsFromStickers: 0,
    ticketsFromWeight: 3,
    spinsUsed: 1,
    availableSpins: 2,
    stickerLogs: sampleStickerLogs,
    weights: sampleWeights,
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    wonRewards: [
      {
        id: 'wr1',
        rewardId: 'r5',
        title: '1 ly Matcha Latte ít đường',
        color: '#0D9488',
        wonAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
        claimed: true,
      },
    ],
    spinHistory: sampleSpinHistory,
    soundEnabled: true,
  };

  return reconcileJourneyState(raw);
}

export function loadJourneyState(): JourneyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSampleState();
    }
    const parsed = JSON.parse(raw) as Omit<Partial<JourneyState>, 'stickerLogs'> & {
      stickerLogs?: Array<StickerLogEntry & { source?: string }>;
    };

    const startingWeight =
      typeof parsed.startingWeight === 'number'
        ? parsed.startingWeight
        : parsed.startingWeight === null
          ? null
          : 70.0;

    const goalWeight =
      typeof parsed.goalWeight === 'number'
        ? parsed.goalWeight
        : parsed.goalWeight === null
          ? null
          : null;

    const stickerLogs: StickerLogEntry[] = Array.isArray(parsed.stickerLogs)
      ? parsed.stickerLogs
          .filter((s) => s.source !== 'weight')
          .map((s) => ({
            id: s.id,
            date: s.date,
            count: Math.max(1, Math.floor(s.count || 1)),
            note: s.note || '',
            createdAt: s.createdAt || Date.now(),
          }))
      : [];

    const wonRewards = Array.isArray(parsed.wonRewards) ? parsed.wonRewards : [];
    const spinsUsed =
      typeof parsed.spinsUsed === 'number'
        ? Math.max(0, parsed.spinsUsed)
        : wonRewards.length;

    const spinHistory = Array.isArray(parsed.spinHistory) ? parsed.spinHistory : [];

    const baseState: JourneyState = {
      startingWeight,
      goalWeight,
      lowestRecordedWeight: startingWeight,
      rewardedThresholds: [],
      totalStickers: 0,
      ticketsFromStickers: 0,
      ticketsFromWeight: 0,
      spinsUsed,
      availableSpins: 0,
      stickerLogs,
      weights: Array.isArray(parsed.weights) ? parsed.weights : [],
      rewards:
        Array.isArray(parsed.rewards) && parsed.rewards.length > 0
          ? parsed.rewards
          : DEFAULT_REWARDS,
      wonRewards,
      spinHistory,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };

    return reconcileJourneyState(baseState);
  } catch {
    return createSampleState();
  }
}

export function saveJourneyState(state: JourneyState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearAllJourneyStorage(): void {
  try {
    // Remove any legacy fitspin keys if present, and persist empty state so refresh stays cleared
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('fitspin_') && k !== STORAGE_KEY) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(createEmptyState()));
  } catch {
    // Ignore storage errors
  }
}
