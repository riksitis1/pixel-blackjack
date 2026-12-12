export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  hidden?: boolean;
}

export type AvatarId =
  | 'gentleman'
  | 'cyber'
  | 'royal'
  | 'pirate'
  | 'cat'
  | 'wizard'
  | 'ninja'
  | 'diva';

export interface AvatarPreset {
  id: AvatarId;
  label: string;
  accent: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'gentleman', label: 'High Roller', accent: '#f5c542' },
  { id: 'diva', label: 'Velvet Ace', accent: '#f43f5e' },
  { id: 'cyber', label: 'Neon Punk', accent: '#22d3ee' },
  { id: 'royal', label: 'Crown', accent: '#a855f7' },
  { id: 'pirate', label: 'Corsair', accent: '#ef4444' },
  { id: 'cat', label: 'Lucky Cat', accent: '#fb923c' },
  { id: 'wizard', label: 'Card Mage', accent: '#3b82f6' },
  { id: 'ninja', label: 'Shadow', accent: '#10b981' }
] as const;

export type PlayerMood =
  | 'idle'
  | 'betting'
  | 'thinking'
  | 'cheer_clap'
  | 'cheer_jump'
  | 'loss_small'
  | 'loss_medium'
  | 'loss_heavy'
  | 'spectating';

export type DealerMood =
  | 'idle'
  | 'dealing'
  | 'peeking'
  | 'smug'
  | 'bust'
  | 'sweating';

export type HandOutcome =
  | 'pending'
  | 'blackjack'
  | 'win'
  | 'push'
  | 'lose'
  | 'bust'
  | 'surrender';

export interface HandState {
  cards: Card[];
  bet: number;
  isDoubled: boolean;
  isSplit: boolean;
  isStood: boolean;
  isBust: boolean;
  isBlackjack: boolean;
  isSurrendered: boolean;
  value: number;
  isSoft: boolean;
  outcome: HandOutcome;
  payout: number;
  netDelta: number;
}

export interface DealerState {
  cards: Card[];
  value: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
  mood: DealerMood;
}

export type RoomPhase =
  | 'LOBBY'
  | 'BETTING'
  | 'DEALING'
  | 'INSURANCE'
  | 'PLAYER_TURNS'
  | 'DEALER_TURN'
  | 'SETTLEMENT'
  | 'GAME_OVER';

export const EMOTE_LIST = ['😂', '🔥', '💀', '🤑', '👏', '🙏'] as const;
export type EmoteId = (typeof EMOTE_LIST)[number];

export interface EmoteEvent {
  id: string;
  userId: string;
  emote: EmoteId;
}

export interface LobbySettings {
  startingMoney: number;
  winTarget: number;
  minBet: number;
  bettingTimeoutSec: number;
  turnTimeoutSec: number;
}

/**
 * Public player view broadcast to table members.
 * Intentionally excludes `balance` so bankrolls remain strictly private unless explicitly shared.
 */
export interface PublicPlayerState {
  userId: string;
  username: string;
  avatar: AvatarId;
  seatIndex: number;
  isHost: boolean;
  isConnected: boolean;
  isSpectating: boolean;
  betLocked: boolean;
  pendingBet: number;
  hands: HandState[];
  mood: PlayerMood;
  lastNetDelta: number;
  winStreak: number;
  insuranceBet: number;
  insuranceDecided: boolean;
}

export interface FloatingEffect {
  id: string;
  targetUserId: string;
  text: string;
  kind: 'win' | 'blackjack' | 'loss' | 'push' | 'transfer_in' | 'transfer_out';
}

export interface WinnerSummary {
  userId: string;
  username: string;
  avatar: AvatarId;
  finalBalance: number;
  roundsPlayed: number;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  roundId: number;
  settings: LobbySettings;
  players: PublicPlayerState[];
  dealer: DealerState;
  activeTurn: {
    userId: string;
    handIndex: number;
    deadlineMs: number;
  } | null;
  phaseDeadlineMs: number | null;
  shoeRemainingPct: number;
  selfUserId: string;
  selfBalance: number;
  winner: WinnerSummary | null;
}

export interface LobbySummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  startingMoney: number;
  winTarget: number;
}

export interface AuthUser {
  userId: string;
  username: string;
  avatar: AvatarId;
  token: string;
}

export interface BalanceRequestPopup {
  requestId: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatar: AvatarId;
  expiresAt: number;
}

export interface RevealedBalance {
  targetUserId: string;
  targetUsername: string;
  balance: number;
  expiresAt: number;
}

export type PlayerActionType = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export interface AckResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ClientToServerEvents {
  'auth:login': (
    payload: { username: string; password: string; avatar?: AvatarId },
    ack: (res: AckResult<AuthUser>) => void
  ) => void;
  'auth:resume': (
    payload: { token: string },
    ack: (res: AckResult<AuthUser>) => void
  ) => void;
  'lobby:list': (ack: (res: AckResult<LobbySummary[]>) => void) => void;
  'lobby:create': (
    payload: { settings?: Partial<LobbySettings> },
    ack: (res: AckResult<{ code: string }>) => void
  ) => void;
  'lobby:join': (
    payload: { code: string },
    ack: (res: AckResult<{ code: string }>) => void
  ) => void;
  'lobby:leave': (ack?: (res: AckResult) => void) => void;
  'lobby:update_settings': (
    payload: Partial<LobbySettings>,
    ack?: (res: AckResult) => void
  ) => void;
  'lobby:set_avatar': (
    payload: { avatar: AvatarId },
    ack?: (res: AckResult) => void
  ) => void;
  'lobby:kick': (
    payload: { targetUserId: string },
    ack?: (res: AckResult) => void
  ) => void;
  'lobby:start': (ack?: (res: AckResult) => void) => void;
  'lobby:return_to_lobby': (ack?: (res: AckResult) => void) => void;
  'game:set_bet': (
    payload: { amount: number; roundId: number },
    ack?: (res: AckResult) => void
  ) => void;
  'game:lock_bet': (
    payload: { roundId: number },
    ack?: (res: AckResult) => void
  ) => void;
  'game:action': (
    payload: { action: PlayerActionType; roundId: number; handIndex: number },
    ack?: (res: AckResult) => void
  ) => void;
  'game:insurance': (
    payload: { take: boolean; roundId: number },
    ack?: (res: AckResult) => void
  ) => void;
  'social:emote': (
    payload: { emote: EmoteId },
    ack?: (res: AckResult) => void
  ) => void;
  'social:give_money': (
    payload: { targetUserId: string; amount: number },
    ack?: (res: AckResult) => void
  ) => void;
  'social:ask_money': (
    payload: { targetUserId: string },
    ack?: (res: AckResult) => void
  ) => void;
  'social:respond_money': (
    payload: { requestId: string; allow: boolean },
    ack?: (res: AckResult) => void
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'room:effect': (effect: FloatingEffect) => void;
  'room:emote': (emote: EmoteEvent) => void;
  'room:sfx': (payload: {
    cue:
      | 'card'
      | 'chip'
      | 'win'
      | 'blackjack'
      | 'lose'
      | 'bust'
      | 'push'
      | 'transfer'
      | 'turn'
      | 'victory'
      | 'popup';
  }) => void;
  'social:money_request': (req: BalanceRequestPopup) => void;
  'social:money_revealed': (reveal: RevealedBalance) => void;
  'social:toast': (payload: { message: string; tone?: 'info' | 'success' | 'warn' }) => void;
}
