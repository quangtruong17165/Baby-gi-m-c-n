export interface StickerLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  count: number; // positive integer number of stickers earned on this entry
  note: string;
  createdAt: number;
}

export interface WeightEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weight: number; // kg
  note: string;
  createdAt: number;
}

export interface RewardItem {
  id: string;
  title: string;
  color: string;
  active: boolean;
}

export interface WonReward {
  id: string;
  rewardId: string;
  title: string;
  color: string;
  wonAt: string; // ISO date string
  claimed: boolean;
}

export type SpinTicketEventType =
  | 'sticker_milestone'
  | 'weight_milestone'
  | 'spin_used'
  | 'adjustment';

export interface SpinTicketEvent {
  id: string;
  timestamp: string; // ISO timestamp
  type: SpinTicketEventType;
  delta: number; // +N or -N
  description: string;
}

export interface JourneyState {
  startingWeight: number | null;
  goalWeight: number | null;
  lowestRecordedWeight: number | null;
  rewardedThresholds: number[];
  totalStickers: number;
  ticketsFromStickers: number;
  ticketsFromWeight: number;
  spinsUsed: number;
  availableSpins: number;
  stickerLogs: StickerLogEntry[];
  weights: WeightEntry[];
  rewards: RewardItem[];
  wonRewards: WonReward[];
  spinHistory: SpinTicketEvent[];
  soundEnabled: boolean;
}

export interface CelebrationEvent {
  id: string;
  type: 'sticker' | 'weight' | 'win';
  title: string;
  subtitle: string;
  spinsEarned?: number;
}

export type AccessMode = 'locked' | 'viewer' | 'owner';

export type StorageSyncMode = 'cloud' | 'local';

export interface SharedSpaceMetadata {
  shareKey: string;
  displayLabel: string;
  ownerUid: string | null;
  hasOwnerEditPin: boolean;
  source: StorageSyncMode;
  updatedAtIso?: string;
}

