import { randomBytes, randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  AVATAR_PRESETS,
  EMOTE_LIST,
  type AckResult,
  type AvatarId,
  type BalanceRequestPopup,
  type ClientToServerEvents,
  type DealerState,
  type EmoteId,
  type FloatingEffect,
  type HandState,
  type LobbySettings,
  type LobbySummary,
  type PlayerActionType,
  type PlayerMood,
  type PublicPlayerState,
  type RoomPhase,
  type RoomSnapshot,
  type ServerToClientEvents,
  type WinnerSummary
} from '@pixel-blackjack/shared';
import type { AuthStore } from '../auth.js';
import { computeRigChance, Shoe } from '../engine/deck.js';
import {
  canDoubleDown,
  canSplit,
  canSurrender,
  computeSettlementMood,
  createHand,
  evaluateHand,
  evaluateVisibleHand,
  settleHand,
  syncHandEval
} from '../engine/rules.js';
import { CooldownLimiter, SlidingWindowLimiter } from '../rateLimit.js';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const MAX_PLAYERS = 6;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_AVATARS = new Set<string>(AVATAR_PRESETS.map((a) => a.id));
const VALID_EMOTES = new Set<string>(EMOTE_LIST);

const DEFAULT_SETTINGS: LobbySettings = {
  startingMoney: 500,
  winTarget: 2000,
  minBet: 10,
  bettingTimeoutSec: 25,
  turnTimeoutSec: 25
};

interface RoomPlayer {
  userId: string;
  username: string;
  avatar: AvatarId;
  seatIndex: number;
  socketId: string | null;
  isConnected: boolean;
  balance: number;
  isSpectating: boolean;
  betLocked: boolean;
  pendingBet: number;
  hands: HandState[];
  mood: PlayerMood;
  lastNetDelta: number;
  winStreak: number;
  insuranceBet: number;
  insuranceDecided: boolean;
  bankrollBeforeRound: number;
  consecutiveLosses: number;
  roundRigChance: number;
}

interface PendingBalanceRequest {
  requestId: string;
  roomCode: string;
  fromUserId: string;
  toUserId: string;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
}

interface Room {
  code: string;
  hostUserId: string;
  phase: RoomPhase;
  roundId: number;
  settings: LobbySettings;
  shoe: Shoe;
  players: Map<string, RoomPlayer>;
  dealer: DealerState;
  activeTurn: {
    userId: string;
    handIndex: number;
    deadlineMs: number;
  } | null;
  phaseDeadlineMs: number | null;
  winner: WinnerSummary | null;
  phaseTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  pendingRequestsByTarget: Map<string, PendingBalanceRequest>;
}

function emptyDealer(): DealerState {
  return {
    cards: [],
    value: 0,
    isSoft: false,
    isBust: false,
    isBlackjack: false,
    mood: 'idle'
  };
}

export class LobbyManager {
  private readonly rooms = new Map<string, Room>();
  private readonly userRoom = new Map<string, string>(); // userId -> roomCode
  private readonly socketUser = new Map<string, string>(); // socketId -> userId
  private readonly userSocket = new Map<string, string>(); // userId -> active socketId

  private readonly cooldowns = new CooldownLimiter();
  private readonly bursts = new SlidingWindowLimiter();

  constructor(
    private readonly io: TypedIO,
    private readonly auth: AuthStore
  ) {}

  bindSocketUser(socket: TypedSocket, userId: string): void {
    const prevSocketId = this.userSocket.get(userId);
    if (prevSocketId && prevSocketId !== socket.id) {
      this.socketUser.delete(prevSocketId);
    }
    this.socketUser.set(socket.id, userId);
    this.userSocket.set(userId, socket.id);

    // Re-attach to existing room if user refreshed on mobile
    const code = this.userRoom.get(userId);
    if (code) {
      const room = this.rooms.get(code);
      const player = room?.players.get(userId);
      if (room && player) {
        player.socketId = socket.id;
        player.isConnected = true;
        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }
        this.broadcastRoomState(room);
      }
    }
  }

  getUserId(socketId: string): string | null {
    return this.socketUser.get(socketId) ?? null;
  }

  handleDisconnect(socketId: string): void {
    const userId = this.socketUser.get(socketId);
    if (!userId) return;
    this.socketUser.delete(socketId);

    if (this.userSocket.get(userId) === socketId) {
      this.userSocket.delete(userId);
    }

    const code = this.userRoom.get(userId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) return;

    const player = room.players.get(userId);
    if (player && player.socketId === socketId) {
      player.isConnected = false;
      player.socketId = null;
      this.broadcastRoomState(room);
    }

    const anyConnected = [...room.players.values()].some((p) => p.isConnected);
    if (!anyConnected && !room.cleanupTimer) {
      // Give mobile players 90 seconds to reconnect before dissolving an idle room
      room.cleanupTimer = setTimeout(() => {
        const stillEmpty = ![...room.players.values()].some((p) => p.isConnected);
        if (stillEmpty) {
          this.destroyRoom(room);
        }
      }, 90_000);
    }
  }

  listLobbies(): LobbySummary[] {
    const summaries: LobbySummary[] = [];
    for (const room of this.rooms.values()) {
      const host = room.players.get(room.hostUserId);
      summaries.push({
        code: room.code,
        hostName: host?.username ?? 'Host',
        playerCount: room.players.size,
        maxPlayers: MAX_PLAYERS,
        phase: room.phase,
        startingMoney: room.settings.startingMoney,
        winTarget: room.settings.winTarget
      });
    }
    return summaries.sort((a, b) => (a.phase === 'LOBBY' ? -1 : 1) - (b.phase === 'LOBBY' ? -1 : 1));
  }

  createLobby(
    socket: TypedSocket,
    partial?: Partial<LobbySettings>
  ): AckResult<{ code: string }> {
    const userId = this.getUserId(socket.id);
    if (!userId) return { ok: false, error: 'Sign in first.' };

    const rate = this.bursts.consume(`create:${userId}`, 4, 60_000);
    if (!rate.allowed) {
      return { ok: false, error: `Slow down! Try again in ${Math.ceil(rate.retryAfterMs / 1000)}s.` };
    }

    this.leaveLobby(socket);

    const account = this.auth.getById(userId);
    if (!account) return { ok: false, error: 'Account missing.' };

    const settings = this.sanitizeSettings(DEFAULT_SETTINGS, partial);
    const code = this.generateCode();

    const room: Room = {
      code,
      hostUserId: userId,
      phase: 'LOBBY',
      roundId: 0,
      settings,
      shoe: new Shoe(),
      players: new Map(),
      dealer: emptyDealer(),
      activeTurn: null,
      phaseDeadlineMs: null,
      winner: null,
      phaseTimer: null,
      cleanupTimer: null,
      pendingRequestsByTarget: new Map()
    };

    room.players.set(userId, {
      userId,
      username: account.username,
      avatar: account.avatar,
      seatIndex: 0,
      socketId: socket.id,
      isConnected: true,
      balance: settings.startingMoney,
      isSpectating: false,
      betLocked: false,
      pendingBet: settings.minBet,
      hands: [],
      mood: 'idle',
      lastNetDelta: 0,
      winStreak: 0,
      insuranceBet: 0,
      insuranceDecided: true,
      bankrollBeforeRound: settings.startingMoney,
      consecutiveLosses: 0,
      roundRigChance: 0
    });

    this.rooms.set(code, room);
    this.userRoom.set(userId, code);
    this.broadcastRoomState(room);

    return { ok: true, data: { code } };
  }

  joinLobby(socket: TypedSocket, rawCode: string): AckResult<{ code: string }> {
    const userId = this.getUserId(socket.id);
    if (!userId) return { ok: false, error: 'Sign in first.' };

    const rate = this.bursts.consume(`join:${userId}`, 10, 30_000);
    if (!rate.allowed) {
      return { ok: false, error: 'Too many join attempts. Wait a moment.' };
    }

    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: `Lobby "${code}" not found.` };

    const existing = room.players.get(userId);
    if (existing) {
      existing.socketId = socket.id;
      existing.isConnected = true;
      this.broadcastRoomState(room);
      return { ok: true, data: { code } };
    }

    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: 'This table is full (6 players max).' };
    }

    this.leaveLobby(socket);

    const account = this.auth.getById(userId);
    if (!account) return { ok: false, error: 'Account missing.' };

    const usedSeats = new Set([...room.players.values()].map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex) && seatIndex < MAX_PLAYERS) seatIndex++;

    const joiningMidGame = room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER';

    room.players.set(userId, {
      userId,
      username: account.username,
      avatar: account.avatar,
      seatIndex,
      socketId: socket.id,
      isConnected: true,
      balance: room.settings.startingMoney,
      // Mid-game joiners watch the current hand and enter automatically on the next betting round
      isSpectating: joiningMidGame && room.phase !== 'BETTING',
      betLocked: joiningMidGame && room.phase !== 'BETTING',
      pendingBet: Math.min(room.settings.minBet, room.settings.startingMoney),
      hands: [],
      mood: joiningMidGame && room.phase !== 'BETTING' ? 'spectating' : 'idle',
      lastNetDelta: 0,
      winStreak: 0,
      insuranceBet: 0,
      insuranceDecided: true,
      bankrollBeforeRound: room.settings.startingMoney,
      consecutiveLosses: 0,
      roundRigChance: 0
    });

    this.userRoom.set(userId, code);
    this.emitToastToRoom(room, `${account.username} joined the table!`, 'info', userId);
    this.broadcastRoomState(room);

    return { ok: true, data: { code } };
  }

  leaveLobby(socket: TypedSocket): AckResult {
    const userId = this.getUserId(socket.id);
    if (!userId) return { ok: true };
    const code = this.userRoom.get(userId);
    if (!code) return { ok: true };
    const room = this.rooms.get(code);
    this.userRoom.delete(userId);
    if (!room) return { ok: true };

    this.removePlayerFromRoom(room, userId);
    return { ok: true };
  }

  updateSettings(socket: TypedSocket, partial: Partial<LobbySettings>): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, userId } = ctx;

    if (room.hostUserId !== userId) {
      return { ok: false, error: 'Only the host can change lobby settings.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Settings can only be changed in the lobby.' };
    }

    room.settings = this.sanitizeSettings(room.settings, partial);
    for (const p of room.players.values()) {
      p.balance = room.settings.startingMoney;
      p.pendingBet = Math.min(room.settings.minBet, p.balance);
    }
    this.broadcastRoomState(room);
    return { ok: true };
  }

  setAvatar(socket: TypedSocket, avatar: AvatarId): AckResult {
    const userId = this.getUserId(socket.id);
    if (!userId) return { ok: false, error: 'Sign in first.' };
    if (!VALID_AVATARS.has(avatar)) return { ok: false, error: 'Unknown avatar.' };

    this.auth.setAvatar(userId, avatar);

    const code = this.userRoom.get(userId);
    if (code) {
      const room = this.rooms.get(code);
      const player = room?.players.get(userId);
      if (room && player) {
        player.avatar = avatar;
        this.broadcastRoomState(room);
      }
    }
    return { ok: true };
  }

  kickPlayer(socket: TypedSocket, targetUserId: string): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, userId } = ctx;

    if (room.hostUserId !== userId) {
      return { ok: false, error: 'Only the host can kick players.' };
    }
    if (targetUserId === userId) {
      return { ok: false, error: 'You cannot kick yourself.' };
    }
    const target = room.players.get(targetUserId);
    if (!target) return { ok: false, error: 'Player not found.' };

    const targetSocketId = target.socketId;
    this.userRoom.delete(targetUserId);
    this.removePlayerFromRoom(room, targetUserId);

    if (targetSocketId) {
      this.io.to(targetSocketId).emit('room:kicked', {
        reason: 'You were kicked from the lobby by the host.'
      });
    }
    return { ok: true };
  }

  startGame(socket: TypedSocket): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, userId } = ctx;

    if (room.hostUserId !== userId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Game already in progress.' };
    }
    if (room.players.size < 1) {
      return { ok: false, error: 'Need at least 1 player to start.' };
    }

    room.shoe.reshuffle();
    room.roundId = 0;
    room.winner = null;
    for (const p of room.players.values()) {
      p.balance = room.settings.startingMoney;
      p.consecutiveLosses = 0;
      p.winStreak = 0;
      p.insuranceBet = 0;
      p.insuranceDecided = true;
      p.lastNetDelta = 0;
      p.hands = [];
      p.isSpectating = false;
      p.betLocked = false;
      p.pendingBet = Math.min(room.settings.minBet, p.balance);
      p.mood = 'idle';
    }

    this.beginBettingPhase(room);
    return { ok: true };
  }

  returnToLobby(socket: TypedSocket): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, userId } = ctx;

    if (room.hostUserId !== userId) {
      return { ok: false, error: 'Only the host can reset to the lobby.' };
    }
    this.resetToLobby(room);
    return { ok: true };
  }

  setBet(socket: TypedSocket, amount: number, roundId: number): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'BETTING' || room.roundId !== roundId) {
      return { ok: false, error: 'Betting is closed.' };
    }
    if (player.isSpectating) {
      return { ok: false, error: 'You are out of euros! Ask a friend for a bailout.' };
    }
    if (player.betLocked) {
      return { ok: false, error: 'Bet already locked in.' };
    }
    if (!Number.isInteger(amount) || amount < 0) {
      return { ok: false, error: 'Bet must be a whole euro amount.' };
    }
    if (amount > player.balance) {
      return { ok: false, error: 'Not enough euros for that bet.' };
    }

    player.pendingBet = amount;
    this.emitSfxToUser(player.userId, 'chip');
    this.broadcastRoomState(room);
    return { ok: true };
  }

  lockBet(socket: TypedSocket, roundId: number): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'BETTING' || room.roundId !== roundId) {
      return { ok: false, error: 'Betting is closed.' };
    }
    if (player.isSpectating) {
      return { ok: false, error: 'Spectating while broke.' };
    }
    if (player.betLocked) {
      return { ok: true };
    }

    const minAllowed = Math.min(room.settings.minBet, player.balance);
    if (player.pendingBet < minAllowed) {
      return { ok: false, error: `Minimum bet is €${minAllowed}.` };
    }
    if (player.pendingBet > player.balance) {
      return { ok: false, error: 'Insufficient balance.' };
    }

    this.commitPlayerBet(player, player.pendingBet);
    this.emitSfxToRoom(room, 'chip');
    this.broadcastRoomState(room);
    this.checkAllBetsLocked(room);
    return { ok: true };
  }

  playerAction(
    socket: TypedSocket,
    action: PlayerActionType,
    roundId: number,
    handIndex: number
  ): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'PLAYER_TURNS' || room.roundId !== roundId) {
      return { ok: false, error: 'Not in player turn phase.' };
    }
    if (
      !room.activeTurn ||
      room.activeTurn.userId !== player.userId ||
      room.activeTurn.handIndex !== handIndex
    ) {
      return { ok: false, error: 'Not your turn.' };
    }

    const hand = player.hands[handIndex];
    if (!hand || hand.isStood || hand.isBust) {
      return { ok: false, error: 'Hand is already finished.' };
    }

    // Prevent rapid double-tap execution within 180ms
    const tapGuard = this.cooldowns.consume(`act:${player.userId}:${roundId}`, 180);
    if (!tapGuard.allowed) {
      return { ok: false, error: 'Wait a split second.' };
    }

    if (action === 'hit') {
      const card = room.shoe.drawForPlayerHit(hand.cards, player.roundRigChance);
      hand.cards.push(card);
      syncHandEval(hand);
      this.emitSfxToRoom(room, hand.isBust ? 'bust' : 'card');
      if (hand.isBust) {
        player.mood = 'loss_small';
      }
      if (hand.isStood || hand.isBust) {
        this.advanceTurn(room);
      } else {
        this.resetTurnDeadline(room);
        this.broadcastRoomState(room);
      }
      return { ok: true };
    }

    if (action === 'stand') {
      hand.isStood = true;
      this.advanceTurn(room);
      return { ok: true };
    }

    if (action === 'double') {
      if (!canDoubleDown(hand, player.balance)) {
        return { ok: false, error: 'Cannot double down right now.' };
      }
      player.balance -= hand.bet;
      hand.bet *= 2;
      hand.isDoubled = true;

      const totalBetNow = player.hands.reduce((sum, h) => sum + h.bet, 0);
      player.roundRigChance = computeRigChance(
        totalBetNow,
        player.bankrollBeforeRound,
        player.consecutiveLosses
      );

      const card = room.shoe.drawForPlayerHit(hand.cards, player.roundRigChance);
      hand.cards.push(card);
      syncHandEval(hand);
      hand.isStood = true;
      this.emitSfxToRoom(room, hand.isBust ? 'bust' : 'chip');
      if (hand.isBust) player.mood = 'loss_small';
      this.advanceTurn(room);
      return { ok: true };
    }

    if (action === 'split') {
      if (!canSplit(player.hands, handIndex, player.balance)) {
        return { ok: false, error: 'Cannot split this hand.' };
      }
      const splitBet = hand.bet;
      player.balance -= splitBet;

      const [firstCard, secondCard] = hand.cards;
      const handA = createHand(splitBet, [firstCard, room.shoe.draw()], true);
      const handB = createHand(splitBet, [secondCard, room.shoe.draw()], true);

      // Standard casino rule: split Aces receive one card each and auto-stand
      if (firstCard.rank === 'A' && secondCard.rank === 'A') {
        handA.isStood = true;
        handB.isStood = true;
      } else {
        syncHandEval(handA);
        syncHandEval(handB);
      }

      player.hands = [handA, handB];
      const totalBetNow = handA.bet + handB.bet;
      player.roundRigChance = computeRigChance(
        totalBetNow,
        player.bankrollBeforeRound,
        player.consecutiveLosses
      );

      this.emitSfxToRoom(room, 'card');
      if (handA.isStood) {
        this.advanceTurn(room);
      } else {
        this.resetTurnDeadline(room);
        this.broadcastRoomState(room);
      }
      return { ok: true };
    }

    if (action === 'surrender') {
      if (!canSurrender(player.hands, handIndex)) {
        return { ok: false, error: 'Surrender is only allowed on your first two cards.' };
      }
      hand.isSurrendered = true;
      hand.isStood = true;
      hand.outcome = 'surrender';
      player.mood = 'loss_small';
      this.emitSfxToRoom(room, 'push');
      this.advanceTurn(room);
      return { ok: true };
    }

    return { ok: false, error: 'Unknown action.' };
  }

  decideInsurance(socket: TypedSocket, take: boolean, roundId: number): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'INSURANCE' || room.roundId !== roundId) {
      return { ok: false, error: 'Insurance window is closed.' };
    }
    if (player.insuranceDecided) {
      return { ok: true };
    }

    if (take) {
      const hand = player.hands[0];
      const cost = hand ? Math.floor(hand.bet / 2) : 0;
      if (cost < 1 || player.balance < cost) {
        return { ok: false, error: 'Not enough euros for insurance.' };
      }
      player.balance -= cost;
      player.insuranceBet = cost;
      this.emitSfxToRoom(room, 'chip');
    }

    player.insuranceDecided = true;
    this.broadcastRoomState(room);

    const allDecided = [...room.players.values()].every((p) => p.insuranceDecided);
    if (allDecided) {
      this.resolveInsurancePhase(room);
    }
    return { ok: true };
  }

  sendEmote(socket: TypedSocket, emote: EmoteId): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (!VALID_EMOTES.has(emote)) {
      return { ok: false, error: 'Unknown emote.' };
    }

    const rate = this.cooldowns.consume(`emote:${player.userId}`, 2_500);
    if (!rate.allowed) {
      return {
        ok: false,
        error: `Wait ${Math.ceil(rate.retryAfterMs / 1000)}s before emoting again.`
      };
    }

    const event = {
      id: `em_${randomBytes(4).toString('hex')}`,
      userId: player.userId,
      emote
    };
    for (const p of room.players.values()) {
      if (p.socketId) {
        this.io.to(p.socketId).emit('room:emote', event);
      }
    }
    return { ok: true };
  }

  giveMoney(socket: TypedSocket, targetUserId: string, amount: number): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
      return { ok: false, error: 'Start the game before sending money.' };
    }
    if (targetUserId === player.userId) {
      return { ok: false, error: 'You cannot send money to yourself.' };
    }
    const target = room.players.get(targetUserId);
    if (!target) {
      return { ok: false, error: 'Friend is no longer at the table.' };
    }

    const rate = this.cooldowns.consume(`give:${player.userId}`, 3_000);
    if (!rate.allowed) {
      return {
        ok: false,
        error: `Wait ${Math.ceil(rate.retryAfterMs / 1000)}s before sending more money.`
      };
    }

    if (!Number.isInteger(amount) || amount < 1) {
      return { ok: false, error: 'Amount must be at least €1.' };
    }
    if (amount > player.balance) {
      return { ok: false, error: `You only have €${player.balance} available to send.` };
    }

    player.balance -= amount;
    target.balance += amount;

    // Keep sender's unstaged pending bet within their remaining available balance
    if (!player.betLocked && player.pendingBet > player.balance) {
      player.pendingBet = player.balance;
    }

    // Revive a bankrupt friend immediately if we are in the betting window
    if (target.isSpectating && room.phase === 'BETTING' && target.balance > 0) {
      target.isSpectating = false;
      target.betLocked = false;
      target.pendingBet = Math.min(room.settings.minBet, target.balance);
      target.mood = 'cheer_clap';
    }

    this.emitEffectToRoom(room, {
      id: `fx_${randomBytes(4).toString('hex')}`,
      targetUserId: player.userId,
      text: `-€${amount}`,
      kind: 'transfer_out'
    });
    this.emitEffectToRoom(room, {
      id: `fx_${randomBytes(4).toString('hex')}`,
      targetUserId: target.userId,
      text: `+€${amount}`,
      kind: 'transfer_in'
    });
    this.emitSfxToRoom(room, 'transfer');
    this.emitToastToRoom(
      room,
      `${player.username} sent €${amount} to ${target.username}!`,
      'success'
    );
    this.broadcastRoomState(room);
    return { ok: true };
  }

  askMoney(socket: TypedSocket, targetUserId: string): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase === 'LOBBY') {
      return { ok: false, error: 'Balances only matter once the match begins.' };
    }
    if (targetUserId === player.userId) {
      return { ok: false, error: 'Your balance is already on your HUD.' };
    }
    const target = room.players.get(targetUserId);
    if (!target || !target.isConnected || !target.socketId) {
      return { ok: false, error: 'Player is offline right now.' };
    }

    // Layered rate limits so popups are never annoying
    const pairKey = `ask:${player.userId}:${targetUserId}`;
    const pairCheck = this.cooldowns.check(pairKey);
    if (!pairCheck.allowed) {
      return {
        ok: false,
        error: `Wait ${Math.ceil(pairCheck.retryAfterMs / 1000)}s before asking ${target.username} again.`
      };
    }

    const globalKey = `ask_global:${player.userId}`;
    const globalCheck = this.cooldowns.check(globalKey);
    if (!globalCheck.allowed) {
      return {
        ok: false,
        error: `Wait ${Math.ceil(globalCheck.retryAfterMs / 1000)}s before asking someone else.`
      };
    }

    if (room.pendingRequestsByTarget.has(targetUserId)) {
      return {
        ok: false,
        error: `${target.username} already has a balance request open.`
      };
    }

    this.cooldowns.consume(pairKey, 20_000);
    this.cooldowns.consume(globalKey, 8_000);

    const requestId = `req_${randomBytes(6).toString('hex')}`;
    const expiresAt = Date.now() + 12_000;

    const timer = setTimeout(() => {
      const existing = room.pendingRequestsByTarget.get(targetUserId);
      if (existing?.requestId === requestId) {
        room.pendingRequestsByTarget.delete(targetUserId);
      }
    }, 12_200);

    room.pendingRequestsByTarget.set(targetUserId, {
      requestId,
      roomCode: room.code,
      fromUserId: player.userId,
      toUserId: targetUserId,
      expiresAt,
      timer
    });

    const popup: BalanceRequestPopup = {
      requestId,
      fromUserId: player.userId,
      fromUsername: player.username,
      fromAvatar: player.avatar,
      expiresAt
    };

    this.io.to(target.socketId).emit('social:money_request', popup);
    this.emitSfxToUser(targetUserId, 'popup');
    return { ok: true };
  }

  respondMoney(socket: TypedSocket, requestId: string, allow: boolean): AckResult {
    const ctx = this.requireRoom(socket);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    const pending = room.pendingRequestsByTarget.get(player.userId);
    if (!pending || pending.requestId !== requestId) {
      return { ok: false, error: 'Request expired.' };
    }

    clearTimeout(pending.timer);
    room.pendingRequestsByTarget.delete(player.userId);

    const requester = room.players.get(pending.fromUserId);
    if (!requester || !requester.socketId) {
      return { ok: true };
    }

    if (allow) {
      this.io.to(requester.socketId).emit('social:money_revealed', {
        targetUserId: player.userId,
        targetUsername: player.username,
        balance: player.balance,
        expiresAt: Date.now() + 8_000
      });
      this.emitSfxToUser(requester.userId, 'popup');
      this.emitToastToUser(
        player.userId,
        `Showed your balance to ${requester.username}.`,
        'info'
      );
    } else {
      this.emitToastToUser(
        requester.userId,
        `${player.username} kept their balance secret.`,
        'warn'
      );
    }

    return { ok: true };
  }

  // -------------------- Internal Game Loop --------------------

  private beginBettingPhase(room: Room): void {
    this.clearPhaseTimer(room);

    if (room.shoe.needsReshuffle()) {
      room.shoe.reshuffle();
      this.emitToastToRoom(room, 'Dealer shuffled a fresh 6-deck shoe!', 'info');
    }

    room.roundId += 1;
    room.phase = 'BETTING';
    room.dealer = emptyDealer();
    room.activeTurn = null;

    let playersWithFunds = 0;
    for (const p of room.players.values()) {
      p.hands = [];
      p.lastNetDelta = 0;
      p.insuranceBet = 0;
      p.insuranceDecided = true;
      p.roundRigChance = 0;
      if (p.balance <= 0) {
        p.isSpectating = true;
        p.betLocked = true;
        p.pendingBet = 0;
        p.mood = 'spectating';
      } else {
        playersWithFunds += 1;
        p.isSpectating = false;
        p.betLocked = false;
        const defaultBet =
          p.pendingBet >= Math.min(room.settings.minBet, p.balance) && p.pendingBet <= p.balance
            ? p.pendingBet
            : Math.min(room.settings.minBet, p.balance);
        p.pendingBet = defaultBet;
        p.mood = 'idle';
      }
    }

    if (playersWithFunds === 0) {
      this.emitToastToRoom(room, 'House swept the table! Returning to lobby...', 'warn');
      this.resetToLobby(room);
      return;
    }

    const durationMs = room.settings.bettingTimeoutSec * 1000;
    room.phaseDeadlineMs = Date.now() + durationMs;
    this.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      for (const p of room.players.values()) {
        if (!p.isSpectating && !p.betLocked) {
          const fallback =
            p.pendingBet >= Math.min(room.settings.minBet, p.balance) && p.pendingBet <= p.balance
              ? p.pendingBet
              : Math.min(room.settings.minBet, p.balance);
          if (fallback > 0) {
            this.commitPlayerBet(p, fallback);
          } else {
            p.isSpectating = true;
            p.betLocked = true;
            p.mood = 'spectating';
          }
        }
      }
      this.beginDealingPhase(room);
    }, durationMs);
  }

  private commitPlayerBet(player: RoomPlayer, bet: number): void {
    player.bankrollBeforeRound = player.balance;
    player.balance -= bet;
    player.pendingBet = bet;
    player.betLocked = true;
    player.mood = 'betting';
  }

  private checkAllBetsLocked(room: Room): void {
    if (room.phase !== 'BETTING') return;
    const allReady = [...room.players.values()].every((p) => p.isSpectating || p.betLocked);
    if (allReady) {
      this.beginDealingPhase(room);
    }
  }

  private beginDealingPhase(room: Room): void {
    this.clearPhaseTimer(room);

    const activePlayers = this.orderedPlayers(room).filter(
      (p) => !p.isSpectating && p.betLocked && p.pendingBet > 0
    );

    if (activePlayers.length === 0) {
      this.emitToastToRoom(room, 'No active bets placed. Returning to lobby.', 'warn');
      this.resetToLobby(room);
      return;
    }

    room.phase = 'DEALING';
    room.phaseDeadlineMs = null;
    room.dealer = {
      cards: [],
      value: 0,
      isSoft: false,
      isBust: false,
      isBlackjack: false,
      mood: 'dealing'
    };

    // Standard deal order: 1st card to each player, dealer up-card, 2nd card to each player, dealer hole card
    for (const p of activePlayers) {
      p.roundRigChance = computeRigChance(
        p.pendingBet,
        p.bankrollBeforeRound,
        p.consecutiveLosses
      );
      p.hands = [createHand(p.pendingBet, [room.shoe.draw()], false)];
      p.mood = 'idle';
    }

    const dealerUp = room.shoe.draw();
    room.dealer.cards.push(dealerUp);

    for (const p of activePlayers) {
      p.hands[0].cards.push(room.shoe.draw());
      syncHandEval(p.hands[0]);
      if (p.hands[0].isBlackjack) {
        p.mood = 'cheer_clap';
      }
    }

    const dealerHole = room.shoe.draw();
    dealerHole.hidden = true;
    room.dealer.cards.push(dealerHole);
    this.syncDealerVisibleEval(room);

    this.emitSfxToRoom(room, 'card');
    this.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      // Offer classic Insurance when dealer shows an Ace and at least one player can afford it
      if (room.dealer.cards[0]?.rank === 'A') {
        const eligible = activePlayers.filter(
          (p) => p.hands[0] && Math.floor(p.hands[0].bet / 2) >= 1 && p.balance >= Math.floor(p.hands[0].bet / 2)
        );
        if (eligible.length > 0) {
          this.beginInsurancePhase(room, eligible);
          return;
        }
      }

      const fullDealerEval = evaluateHand(room.dealer.cards, false);
      // If dealer has natural blackjack, skip straight to dealer reveal & settlement
      if (fullDealerEval.isBlackjack) {
        this.beginDealerTurn(room);
        return;
      }
      this.beginPlayerTurns(room);
    }, 1050);
  }

  private beginInsurancePhase(room: Room, eligible: RoomPlayer[]): void {
    this.clearPhaseTimer(room);
    room.phase = 'INSURANCE';
    room.dealer.mood = 'peeking';
    const eligibleIds = new Set(eligible.map((p) => p.userId));
    for (const p of room.players.values()) {
      p.insuranceBet = 0;
      p.insuranceDecided = !eligibleIds.has(p.userId);
    }

    const durationMs = 10_000;
    room.phaseDeadlineMs = Date.now() + durationMs;
    this.emitSfxToRoom(room, 'popup');
    this.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      for (const p of room.players.values()) {
        p.insuranceDecided = true;
      }
      this.resolveInsurancePhase(room);
    }, durationMs);
  }

  private resolveInsurancePhase(room: Room): void {
    this.clearPhaseTimer(room);
    if (room.phase !== 'INSURANCE') return;

    const fullDealerEval = evaluateHand(room.dealer.cards, false);
    const insuredPlayers = [...room.players.values()].filter((p) => p.insuranceBet > 0);

    if (fullDealerEval.isBlackjack) {
      for (const p of insuredPlayers) {
        const payout = p.insuranceBet * 3; // returns stake + 2:1 win
        p.balance += payout;
        this.emitEffectToRoom(room, {
          id: `fx_${randomBytes(4).toString('hex')}`,
          targetUserId: p.userId,
          text: `INSURED +€${p.insuranceBet * 2}`,
          kind: 'win'
        });
      }
      if (insuredPlayers.length > 0) {
        this.emitToastToRoom(room, 'Dealer had Blackjack! Insurance paid 2:1.', 'success');
      }
      this.beginDealerTurn(room);
      return;
    }

    for (const p of insuredPlayers) {
      this.emitEffectToRoom(room, {
        id: `fx_${randomBytes(4).toString('hex')}`,
        targetUserId: p.userId,
        text: `NO BJ -€${p.insuranceBet}`,
        kind: 'loss'
      });
    }
    if (insuredPlayers.length > 0) {
      this.emitToastToRoom(room, 'Dealer checked — no Blackjack!', 'info');
    }
    this.beginPlayerTurns(room);
  }

  private beginPlayerTurns(room: Room): void {
    this.clearPhaseTimer(room);
    room.phase = 'PLAYER_TURNS';
    room.dealer.mood = 'idle';
    room.activeTurn = null;
    this.advanceTurn(room);
  }

  private advanceTurn(room: Room): void {
    this.clearPhaseTimer(room);
    if (room.phase !== 'PLAYER_TURNS') return;

    // Clear previous thinker mood
    if (room.activeTurn) {
      const prev = room.players.get(room.activeTurn.userId);
      if (prev && prev.mood === 'thinking') {
        prev.mood = 'idle';
      }
    }

    const next = this.findNextPlayableHand(room);
    if (!next) {
      room.activeTurn = null;
      this.beginDealerTurn(room);
      return;
    }

    const deadlineMs = Date.now() + room.settings.turnTimeoutSec * 1000;
    room.activeTurn = {
      userId: next.player.userId,
      handIndex: next.handIndex,
      deadlineMs
    };
    room.phaseDeadlineMs = deadlineMs;
    next.player.mood = 'thinking';
    this.emitSfxToUser(next.player.userId, 'turn');
    this.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      if (
        room.phase === 'PLAYER_TURNS' &&
        room.activeTurn?.userId === next.player.userId &&
        room.activeTurn?.handIndex === next.handIndex
      ) {
        const hand = next.player.hands[next.handIndex];
        if (hand) hand.isStood = true;
        this.advanceTurn(room);
      }
    }, room.settings.turnTimeoutSec * 1000);
  }

  private resetTurnDeadline(room: Room): void {
    if (!room.activeTurn) return;
    this.clearPhaseTimer(room);
    const { userId, handIndex } = room.activeTurn;
    const deadlineMs = Date.now() + room.settings.turnTimeoutSec * 1000;
    room.activeTurn.deadlineMs = deadlineMs;
    room.phaseDeadlineMs = deadlineMs;

    room.phaseTimer = setTimeout(() => {
      const p = room.players.get(userId);
      if (
        room.phase === 'PLAYER_TURNS' &&
        room.activeTurn?.userId === userId &&
        room.activeTurn?.handIndex === handIndex &&
        p
      ) {
        const h = p.hands[handIndex];
        if (h) h.isStood = true;
        this.advanceTurn(room);
      }
    }, room.settings.turnTimeoutSec * 1000);
  }

  private findNextPlayableHand(room: Room): { player: RoomPlayer; handIndex: number } | null {
    for (const p of this.orderedPlayers(room)) {
      if (p.isSpectating) continue;
      for (let i = 0; i < p.hands.length; i++) {
        const h = p.hands[i];
        if (!h.isStood && !h.isBust && !h.isBlackjack) {
          return { player: p, handIndex: i };
        }
      }
    }
    return null;
  }

  private beginDealerTurn(room: Room): void {
    this.clearPhaseTimer(room);
    room.phase = 'DEALER_TURN';
    room.activeTurn = null;
    room.phaseDeadlineMs = null;

    // Reveal hole card
    for (const c of room.dealer.cards) c.hidden = false;
    const ev = evaluateHand(room.dealer.cards, false);
    room.dealer.value = ev.value;
    room.dealer.isSoft = ev.isSoft;
    room.dealer.isBust = ev.isBust;
    room.dealer.isBlackjack = ev.isBlackjack;
    room.dealer.mood = ev.isBlackjack ? 'smug' : 'peeking';

    this.emitSfxToRoom(room, 'card');
    this.broadcastRoomState(room);

    const anyLiveHand = [...room.players.values()].some((p) =>
      p.hands.some((h) => !h.isBust && !h.isBlackjack && !h.isSurrendered)
    );

    if (!anyLiveHand || ev.isBlackjack || ev.value >= 17) {
      room.phaseTimer = setTimeout(() => this.beginSettlement(room), 850);
      return;
    }

    // Average rig chance across active hands for bounded dealer draw
    const activePlayers = [...room.players.values()].filter((p) => p.hands.length > 0);
    const avgRig =
      activePlayers.length > 0
        ? activePlayers.reduce((s, p) => s + p.roundRigChance, 0) / activePlayers.length
        : 0;

    const stepDealerDraw = () => {
      const nextCard = room.shoe.drawForDealer(room.dealer.cards, avgRig);
      room.dealer.cards.push(nextCard);
      const nextEv = evaluateHand(room.dealer.cards, false);
      room.dealer.value = nextEv.value;
      room.dealer.isSoft = nextEv.isSoft;
      room.dealer.isBust = nextEv.isBust;
      room.dealer.isBlackjack = nextEv.isBlackjack;
      room.dealer.mood = nextEv.isBust
        ? 'bust'
        : nextEv.value >= 18
          ? 'smug'
          : nextEv.value >= 14
            ? 'sweating'
            : 'dealing';

      this.emitSfxToRoom(room, nextEv.isBust ? 'bust' : 'card');
      this.broadcastRoomState(room);

      if (nextEv.value < 17) {
        room.phaseTimer = setTimeout(stepDealerDraw, 780);
      } else {
        room.phaseTimer = setTimeout(() => this.beginSettlement(room), 850);
      }
    };

    room.phaseTimer = setTimeout(stepDealerDraw, 780);
  }

  private beginSettlement(room: Room): void {
    this.clearPhaseTimer(room);
    room.phase = 'SETTLEMENT';
    room.phaseDeadlineMs = Date.now() + 3_500;

    const dealerEval = evaluateHand(room.dealer.cards, false);
    let dealerBeatCount = 0;
    let dealerLostCount = 0;

    for (const p of this.orderedPlayers(room)) {
      if (p.hands.length === 0) continue;

      let totalPayout = 0;
      let totalNet = 0;
      let hadBlackjack = false;

      for (const h of p.hands) {
        const res = settleHand(h, dealerEval);
        h.outcome = res.outcome;
        h.payout = res.payout;
        h.netDelta = res.netDelta;
        totalPayout += res.payout;
        totalNet += res.netDelta;
        if (res.outcome === 'blackjack') hadBlackjack = true;
        if (res.netDelta > 0) dealerLostCount++;
        if (res.netDelta < 0) dealerBeatCount++;
      }

      p.balance += totalPayout;
      p.lastNetDelta = totalNet;
      p.consecutiveLosses = totalNet < 0 ? p.consecutiveLosses + 1 : 0;
      p.winStreak = totalNet > 0 ? p.winStreak + 1 : totalNet < 0 ? 0 : p.winStreak;
      p.mood = computeSettlementMood(totalNet, p.bankrollBeforeRound, p.balance, hadBlackjack);

      // Floating payout text above each character
      if (totalNet > 0) {
        this.emitEffectToRoom(room, {
          id: `fx_${randomBytes(4).toString('hex')}`,
          targetUserId: p.userId,
          text: hadBlackjack ? `BLACKJACK! +€${totalNet}` : `+€${totalNet}`,
          kind: hadBlackjack ? 'blackjack' : 'win'
        });
        this.emitSfxToUser(p.userId, hadBlackjack ? 'blackjack' : 'win');
      } else if (totalNet < 0) {
        this.emitEffectToRoom(room, {
          id: `fx_${randomBytes(4).toString('hex')}`,
          targetUserId: p.userId,
          text: `-€${Math.abs(totalNet)}`,
          kind: 'loss'
        });
        this.emitSfxToUser(p.userId, 'lose');
      } else {
        this.emitEffectToRoom(room, {
          id: `fx_${randomBytes(4).toString('hex')}`,
          targetUserId: p.userId,
          text: 'PUSH €0',
          kind: 'push'
        });
        this.emitSfxToUser(p.userId, 'push');
      }
    }

    if (dealerEval.isBust) {
      room.dealer.mood = 'bust';
    } else if (dealerBeatCount > dealerLostCount) {
      room.dealer.mood = 'smug';
    } else if (dealerLostCount > dealerBeatCount) {
      room.dealer.mood = 'sweating';
    } else {
      room.dealer.mood = 'idle';
    }

    this.broadcastRoomState(room);

    room.phaseTimer = setTimeout(() => {
      // Check if anyone reached the win target
      const winners = [...room.players.values()]
        .filter((p) => p.balance >= room.settings.winTarget)
        .sort((a, b) => b.balance - a.balance);

      if (winners.length > 0) {
        const champ = winners[0];
        room.phase = 'GAME_OVER';
        room.phaseDeadlineMs = null;
        room.winner = {
          userId: champ.userId,
          username: champ.username,
          avatar: champ.avatar,
          finalBalance: champ.balance,
          roundsPlayed: room.roundId
        };
        for (const p of room.players.values()) {
          p.mood = p.userId === champ.userId ? 'cheer_jump' : 'idle';
        }
        this.emitSfxToRoom(room, 'victory');
        this.broadcastRoomState(room);
        return;
      }

      this.beginBettingPhase(room);
    }, 3_500);
  }

  private resetToLobby(room: Room): void {
    this.clearPhaseTimer(room);
    room.phase = 'LOBBY';
    room.roundId = 0;
    room.dealer = emptyDealer();
    room.activeTurn = null;
    room.phaseDeadlineMs = null;
    room.winner = null;
    for (const p of room.players.values()) {
      p.balance = room.settings.startingMoney;
      p.isSpectating = false;
      p.betLocked = false;
      p.pendingBet = Math.min(room.settings.minBet, p.balance);
      p.hands = [];
      p.mood = 'idle';
      p.lastNetDelta = 0;
      p.winStreak = 0;
      p.insuranceBet = 0;
      p.insuranceDecided = true;
      p.consecutiveLosses = 0;
    }
    this.broadcastRoomState(room);
  }

  private removePlayerFromRoom(room: Room, userId: string): void {
    const removed = room.players.get(userId);
    if (!removed) return;

    const pendingToRemoved = room.pendingRequestsByTarget.get(userId);
    if (pendingToRemoved) {
      clearTimeout(pendingToRemoved.timer);
      room.pendingRequestsByTarget.delete(userId);
    }

    room.players.delete(userId);

    if (room.players.size === 0) {
      this.destroyRoom(room);
      return;
    }

    if (room.hostUserId === userId) {
      const nextHost =
        [...room.players.values()].find((p) => p.isConnected) ?? [...room.players.values()][0];
      room.hostUserId = nextHost.userId;
      this.emitToastToRoom(room, `${nextHost.username} is now the host.`, 'info');
    }

    if (room.phase === 'PLAYER_TURNS' && room.activeTurn?.userId === userId) {
      this.advanceTurn(room);
      return;
    }

    if (room.phase === 'BETTING') {
      this.checkAllBetsLocked(room);
    }

    if (room.phase === 'INSURANCE') {
      const allDecided = [...room.players.values()].every((p) => p.insuranceDecided);
      if (allDecided) {
        this.resolveInsurancePhase(room);
        return;
      }
    }

    this.broadcastRoomState(room);
  }

  private destroyRoom(room: Room): void {
    this.clearPhaseTimer(room);
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    for (const req of room.pendingRequestsByTarget.values()) {
      clearTimeout(req.timer);
    }
    room.pendingRequestsByTarget.clear();
    for (const userId of room.players.keys()) {
      if (this.userRoom.get(userId) === room.code) {
        this.userRoom.delete(userId);
      }
    }
    this.rooms.delete(room.code);
  }

  private clearPhaseTimer(room: Room): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
  }

  private syncDealerVisibleEval(room: Room): void {
    const ev = evaluateVisibleHand(room.dealer.cards);
    room.dealer.value = ev.value;
    room.dealer.isSoft = ev.isSoft;
    room.dealer.isBust = ev.isBust;
    room.dealer.isBlackjack = false;
  }

  private orderedPlayers(room: Room): RoomPlayer[] {
    return [...room.players.values()].sort((a, b) => a.seatIndex - b.seatIndex);
  }

  private toPublicPlayers(room: Room): PublicPlayerState[] {
    return this.orderedPlayers(room).map((p) => ({
      userId: p.userId,
      username: p.username,
      avatar: p.avatar,
      seatIndex: p.seatIndex,
      isHost: p.userId === room.hostUserId,
      isConnected: p.isConnected,
      isSpectating: p.isSpectating,
      betLocked: p.betLocked,
      pendingBet: p.pendingBet,
      hands: p.hands,
      mood: p.mood,
      lastNetDelta: p.lastNetDelta,
      winStreak: p.winStreak,
      insuranceBet: p.insuranceBet,
      insuranceDecided: p.insuranceDecided
    }));
  }

  private broadcastRoomState(room: Room): void {
    const publicPlayers = this.toPublicPlayers(room);
    // Strip hidden dealer card identity on wire so nobody can peek at hole card in DevTools!
    const safeDealer: DealerState = {
      ...room.dealer,
      cards: room.dealer.cards.map((c) =>
        c.hidden ? { id: 'hidden_hole', suit: 'spades', rank: 'A', hidden: true } : c
      )
    };

    for (const player of room.players.values()) {
      if (!player.socketId) continue;
      const snapshot: RoomSnapshot = {
        code: room.code,
        phase: room.phase,
        roundId: room.roundId,
        settings: room.settings,
        players: publicPlayers,
        dealer: safeDealer,
        activeTurn: room.activeTurn,
        phaseDeadlineMs: room.phaseDeadlineMs,
        shoeRemainingPct: room.shoe.remainingPct,
        selfUserId: player.userId,
        selfBalance: player.balance,
        winner: room.winner
      };
      this.io.to(player.socketId).emit('room:state', snapshot);
    }
  }

  private emitEffectToRoom(room: Room, effect: FloatingEffect): void {
    for (const p of room.players.values()) {
      if (p.socketId) {
        this.io.to(p.socketId).emit('room:effect', effect);
      }
    }
  }

  private emitSfxToRoom(
    room: Room,
    cue: Parameters<ServerToClientEvents['room:sfx']>[0]['cue']
  ): void {
    for (const p of room.players.values()) {
      if (p.socketId) {
        this.io.to(p.socketId).emit('room:sfx', { cue });
      }
    }
  }

  private emitSfxToUser(
    userId: string,
    cue: Parameters<ServerToClientEvents['room:sfx']>[0]['cue']
  ): void {
    const sid = this.userSocket.get(userId);
    if (sid) this.io.to(sid).emit('room:sfx', { cue });
  }

  private emitToastToRoom(
    room: Room,
    message: string,
    tone: 'info' | 'success' | 'warn' = 'info',
    excludeUserId?: string
  ): void {
    for (const p of room.players.values()) {
      if (p.socketId && p.userId !== excludeUserId) {
        this.io.to(p.socketId).emit('social:toast', { message, tone });
      }
    }
  }

  private emitToastToUser(
    userId: string,
    message: string,
    tone: 'info' | 'success' | 'warn' = 'info'
  ): void {
    const sid = this.userSocket.get(userId);
    if (sid) this.io.to(sid).emit('social:toast', { message, tone });
  }

  private requireRoom(
    socket: TypedSocket
  ):
    | { ok: true; room: Room; userId: string; player: RoomPlayer }
    | { ok: false; error: string } {
    const userId = this.getUserId(socket.id);
    if (!userId) return { ok: false, error: 'Sign in first.' };
    const code = this.userRoom.get(userId);
    if (!code) return { ok: false, error: 'Not in a lobby.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Lobby no longer exists.' };
    const player = room.players.get(userId);
    if (!player) return { ok: false, error: 'You are not seated at this table.' };
    return { ok: true, room, userId, player };
  }

  private sanitizeSettings(
    base: LobbySettings,
    partial?: Partial<LobbySettings>
  ): LobbySettings {
    const startingMoney = this.clampInt(
      partial?.startingMoney ?? base.startingMoney,
      100,
      10_000
    );
    const minWinTarget = startingMoney + 100;
    const winTarget = this.clampInt(
      partial?.winTarget ?? Math.max(base.winTarget, minWinTarget),
      minWinTarget,
      100_000
    );
    const minBet = this.clampInt(
      partial?.minBet ?? base.minBet,
      5,
      Math.max(5, Math.floor(startingMoney / 2))
    );
    const bettingTimeoutSec = this.clampInt(
      partial?.bettingTimeoutSec ?? base.bettingTimeoutSec,
      10,
      60
    );
    const turnTimeoutSec = this.clampInt(
      partial?.turnTimeoutSec ?? base.turnTimeoutSec,
      10,
      60
    );
    return { startingMoney, winTarget, minBet, bettingTimeoutSec, turnTimeoutSec };
  }

  private clampInt(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, Math.round(val)));
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 40; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CHARS[randomInt(0, ROOM_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return randomBytes(3).toString('hex').toUpperCase();
  }
}
