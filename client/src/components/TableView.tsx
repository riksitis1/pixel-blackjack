import { useEffect, useMemo, useState } from 'react';
import {
  EMOTE_LIST,
  type EmoteEvent,
  type EmoteId,
  type FloatingEffect,
  type HandState,
  type PlayerActionType,
  type RevealedBalance,
  type RoomSnapshot
} from '@pixel-blackjack/shared';
import { soundEngine } from '../audio/soundEngine';
import { DealerSprite, PlayerSprite } from './PixelSprite';
import { PlayerPopover } from './PlayerPopover';
import { PlayingCard } from './PlayingCard';

interface TableViewProps {
  room: RoomSnapshot;
  effects: FloatingEffect[];
  emotes: Record<string, EmoteEvent>;
  revealedBalances: Record<string, RevealedBalance>;
  musicOn: boolean;
  sfxOn: boolean;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onLeave: () => void;
  onSetBet: (amount: number, roundId: number) => void;
  onLockBet: (roundId: number) => void;
  onAction: (action: PlayerActionType, roundId: number, handIndex: number) => void;
  onInsurance: (take: boolean, roundId: number) => void;
  onSendEmote: (emote: EmoteId) => void;
  onGiveMoney: (targetUserId: string, amount: number) => Promise<string | null>;
  onAskMoney: (targetUserId: string) => Promise<string | null>;
  onKick: (targetUserId: string) => void;
  onReturnToLobby: () => void;
}

const CHIP_DENOMS = [
  { val: 10, cls: 'bg-gradient-to-b from-sky-500 to-sky-700 text-white' },
  { val: 25, cls: 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white' },
  { val: 50, cls: 'bg-gradient-to-b from-rose-500 to-rose-700 text-white' },
  { val: 100, cls: 'bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950' }
];

function cardRankNumeric(rank: string): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

function canLocalDouble(hand: HandState | undefined, balance: number): boolean {
  return Boolean(
    hand &&
      hand.cards.length === 2 &&
      !hand.isStood &&
      !hand.isBust &&
      !hand.isBlackjack &&
      balance >= hand.bet
  );
}

function canLocalSplit(hands: HandState[], handIndex: number, balance: number): boolean {
  if (hands.length !== 1 || handIndex !== 0) return false;
  const h = hands[0];
  if (!h || h.cards.length !== 2 || h.isStood || h.isBust) return false;
  if (balance < h.bet) return false;
  return cardRankNumeric(h.cards[0].rank) === cardRankNumeric(h.cards[1].rank);
}

function canLocalSurrender(hands: HandState[], handIndex: number): boolean {
  if (hands.length !== 1 || handIndex !== 0) return false;
  const h = hands[0];
  return Boolean(
    h &&
      h.cards.length === 2 &&
      !h.isSplit &&
      !h.isDoubled &&
      !h.isStood &&
      !h.isBust &&
      !h.isBlackjack &&
      !h.isSurrendered
  );
}

function FloatingBanner({ items }: { items: FloatingEffect[] }) {
  if (items.length === 0) return null;
  return (
    <div className="pointer-events-none absolute -top-2 left-1/2 z-30 w-max">
      {items.map((fx) => {
        const color =
          fx.kind === 'blackjack'
            ? 'text-yellow-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]'
            : fx.kind === 'win' || fx.kind === 'transfer_in'
              ? 'text-emerald-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]'
              : fx.kind === 'loss' || fx.kind === 'transfer_out'
                ? 'text-red-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]'
                : 'text-slate-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]';
        return (
          <div
            key={fx.id}
            className={`anim-float-text absolute left-0 whitespace-nowrap font-extrabold text-sm sm:text-base tracking-wide ${color}`}
          >
            {fx.text}
          </div>
        );
      })}
    </div>
  );
}

function outcomeBadge(hand: HandState): { label: string; cls: string } | null {
  if (hand.outcome === 'blackjack') {
    return { label: 'BLACKJACK!', cls: 'bg-amber-400 text-slate-950' };
  }
  if (hand.outcome === 'win') {
    return { label: `WIN +€${hand.netDelta}`, cls: 'bg-emerald-500 text-slate-950' };
  }
  if (hand.outcome === 'bust' || hand.isBust) {
    return { label: 'BUST', cls: 'bg-red-600 text-white' };
  }
  if (hand.outcome === 'lose') {
    return { label: 'LOSE', cls: 'bg-red-700 text-white' };
  }
  if (hand.outcome === 'surrender' || hand.isSurrendered) {
    return { label: 'SURRENDER', cls: 'bg-orange-600 text-white' };
  }
  if (hand.outcome === 'push') {
    return { label: 'PUSH', cls: 'bg-slate-600 text-white' };
  }
  return null;
}

function EmoteBubble({ emote }: { emote?: EmoteEvent }) {
  if (!emote) return null;
  return (
    <div
      key={emote.id}
      className="anim-emote-pop pointer-events-none absolute -top-5 -right-2 z-30 px-2.5 py-0.5 bg-white text-slate-950 border border-slate-300 rounded-full shadow-lg text-lg leading-none"
    >
      {emote.emote}
    </div>
  );
}

export function TableView({
  room,
  effects,
  emotes,
  revealedBalances,
  musicOn,
  sfxOn,
  onToggleMusic,
  onToggleSfx,
  onLeave,
  onSetBet,
  onLockBet,
  onAction,
  onInsurance,
  onSendEmote,
  onGiveMoney,
  onAskMoney,
  onKick,
  onReturnToLobby
}: TableViewProps) {
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [emoteTrayOpen, setEmoteTrayOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [tableShakeKey, setTableShakeKey] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  const self = useMemo(
    () => room.players.find((p) => p.userId === room.selfUserId),
    [room.players, room.selfUserId]
  );

  useEffect(() => {
    if (!self) return;
    if (self.mood === 'loss_heavy') {
      setTableShakeKey((k) => k + 1);
    } else if (self.mood === 'cheer_jump') {
      setConfettiKey((k) => k + 1);
    }
  }, [self?.mood, room.roundId]);

  // Rotate other players relative to your seat so YOU are always centered at the bottom.
  const friends = useMemo(() => {
    const sorted = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = sorted.findIndex((p) => p.userId === room.selfUserId);
    if (myIdx === -1) return sorted;
    return [...sorted.slice(myIdx + 1), ...sorted.slice(0, myIdx)];
  }, [room.players, room.selfUserId]);

  const selectedFriend = useMemo(
    () => room.players.find((p) => p.userId === selectedFriendId) ?? null,
    [room.players, selectedFriendId]
  );

  const isMyTurn =
    room.phase === 'PLAYER_TURNS' && room.activeTurn?.userId === room.selfUserId;
  const activeHandIndex = room.activeTurn?.handIndex ?? 0;
  const myActiveHand = isMyTurn ? self?.hands[activeHandIndex] : undefined;

  const timerSec = room.phaseDeadlineMs
    ? Math.max(0, Math.ceil((room.phaseDeadlineMs - nowMs) / 1000))
    : null;
  const phaseDurationSec =
    room.phase === 'BETTING'
      ? room.settings.bettingTimeoutSec
      : room.phase === 'INSURANCE'
        ? 10
        : room.settings.turnTimeoutSec;
  const timerPct =
    room.phaseDeadlineMs && phaseDurationSec > 0
      ? Math.min(100, Math.max(0, ((room.phaseDeadlineMs - nowMs) / (phaseDurationSec * 1000)) * 100))
      : 0;

  const effectsByUser = useMemo(() => {
    const map: Record<string, FloatingEffect[]> = {};
    for (const fx of effects) {
      if (!map[fx.targetUserId]) map[fx.targetUserId] = [];
      map[fx.targetUserId].push(fx);
    }
    return map;
  }, [effects]);

  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((room.selfBalance / Math.max(1, room.settings.winTarget)) * 100))
  );

  const activeTurnPlayer = room.activeTurn
    ? room.players.find((p) => p.userId === room.activeTurn?.userId)
    : null;

  const adjustBet = (delta: number) => {
    if (!self || room.phase !== 'BETTING' || self.betLocked || self.isSpectating) return;
    const next = Math.min(room.selfBalance, Math.max(0, self.pendingBet + delta));
    onSetBet(next, room.roundId);
  };

  return (
    <div className="h-[100dvh] w-full casino-bg flex justify-center overflow-hidden">
      <div className="h-full w-full max-w-[520px] flex flex-col justify-between relative">
        {/* Top Compact Casino HUD */}
        <header className="shrink-0 px-3 pt-2 pb-1.5 flex items-center justify-between gap-2 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-400/50 font-bold text-xs tracking-widest text-amber-300">
              {room.code}
            </span>
            <div className="leading-tight truncate">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Round {room.roundId} • Goal
              </div>
              <div className="text-xs font-extrabold text-amber-300">
                €{room.settings.winTarget}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setEmoteTrayOpen((v) => !v);
              }}
              className={`pixel-btn px-2.5 py-1 text-sm ${
                emoteTrayOpen ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-white'
              }`}
              title="Send Quick Emote"
            >
              😊
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              className={`pixel-btn px-2.5 py-1 text-xs font-bold ${
                musicOn ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle Background Music"
            >
              {musicOn ? '♪' : '♪×'}
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`pixel-btn px-2.5 py-1 text-xs font-bold ${
                sfxOn ? 'bg-teal-600 text-white' : 'bg-slate-800 text-slate-400'
              }`}
              title="Toggle SFX"
            >
              {sfxOn ? '🔊' : '🔇'}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onLeave();
              }}
              className="pixel-btn px-2.5 py-1 bg-slate-800 text-red-300 text-xs font-bold"
            >
              Exit
            </button>
          </div>
        </header>

        {/* Quick Rate-Limited Emote Tray */}
        {emoteTrayOpen && (
          <div className="absolute top-12 right-2.5 z-40 pixel-panel-gold p-1.5 flex items-center gap-1.5 shadow-2xl">
            {EMOTE_LIST.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  onSendEmote(em);
                  setEmoteTrayOpen(false);
                }}
                className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-amber-500/20 border border-slate-700 hover:border-amber-400 flex items-center justify-center text-lg active:scale-90 transition-transform"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Realistic Casino Felt Table Arena */}
        <main
          key={tableShakeKey > 0 ? `shake-${tableShakeKey}` : 'table'}
          className={`flex-1 min-h-0 mx-2 my-1.5 relative casino-felt wood-rail rounded-t-[26px] rounded-b-[52px] flex flex-col justify-between p-2.5 overflow-hidden ${
            tableShakeKey > 0 && self?.mood === 'loss_heavy' ? 'anim-table-shake' : ''
          }`}
        >
          {/* Celebratory Confetti on Big Wins / Blackjack */}
          {confettiKey > 0 && self?.mood === 'cheer_jump' && (
            <div key={confettiKey} className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
              {[8, 18, 28, 38, 48, 58, 68, 78, 88].map((leftPct, idx) => (
                <div
                  key={idx}
                  className="anim-confetti absolute top-0 w-2.5 h-2.5 rounded-sm"
                  style={{
                    left: `${leftPct}%`,
                    animationDelay: `${(idx % 4) * 90}ms`,
                    backgroundColor: ['#facc15', '#4ade80', '#38bdf8', '#f43f5e'][idx % 4]
                  }}
                />
              ))}
            </div>
          )}

          {/* Classic Casino Felt Table Arc Markings */}
          <div className="pointer-events-none absolute inset-x-5 top-[42%] -translate-y-1/2 flex flex-col items-center opacity-25">
            <div className="w-[84%] h-16 border-b border-amber-200/70 rounded-b-[100%]" />
            <span className="font-display font-bold text-[9px] text-amber-100 tracking-[0.22em] mt-1.5 text-center">
              BLACKJACK PAYS 3 TO 2 • DEALER STANDS ON ALL 17s
            </span>
          </div>

          {/* 1. DEALER ZONE (Top Center) */}
          <section className="relative z-10 flex flex-col items-center">
            <div className="flex items-center gap-3">
              <div className="relative">
                <DealerSprite mood={room.dealer.mood} size={62} />
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-[1px] rounded-full bg-slate-950/90 border border-emerald-400/50 font-bold text-[9px] uppercase tracking-wider text-emerald-300 whitespace-nowrap">
                  Dealer
                </span>
              </div>

              <div className="flex flex-col items-start gap-1">
                <div className="flex items-center">
                  {room.dealer.cards.length === 0 ? (
                    <div className="px-3 py-2 rounded-lg border border-dashed border-emerald-200/30 text-emerald-100/60 text-xs font-semibold">
                      6-Deck Shoe • {room.shoeRemainingPct}%
                    </div>
                  ) : (
                    room.dealer.cards.map((card, i) => (
                      <PlayingCard key={card.id + i} card={card} index={i} />
                    ))
                  )}
                </div>

                {room.dealer.cards.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shadow ${
                        room.dealer.isBust
                          ? 'bg-red-600 text-white'
                          : room.dealer.isBlackjack
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-950/90 text-white border border-slate-700'
                      }`}
                    >
                      {room.dealer.isBust
                        ? `BUST (${room.dealer.value})`
                        : room.dealer.isBlackjack
                          ? 'BLACKJACK!'
                          : room.dealer.value}
                    </span>
                    <span className="text-[11px] font-medium text-emerald-100/75">
                      Shoe {room.shoeRemainingPct}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. FRIENDS ARC (Middle — Tap any friend to Give € or Ask Balance) */}
          <section className="relative z-10 flex-1 flex items-center justify-center my-1">
            {friends.length === 0 ? (
              <div className="px-3.5 py-1.5 rounded-full bg-black/30 backdrop-blur-sm border border-emerald-200/20 text-xs text-emerald-100/80 text-center">
                Solo table — share code <span className="font-bold text-amber-300">{room.code}</span> for friends
              </div>
            ) : (
              <div
                className={`w-full grid gap-2 items-center justify-items-center ${
                  friends.length === 1
                    ? 'grid-cols-1'
                    : friends.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-3'
                }`}
              >
                {friends.map((friend) => {
                  const isTurn =
                    room.phase === 'PLAYER_TURNS' && room.activeTurn?.userId === friend.userId;
                  const revealed = revealedBalances[friend.userId];
                  const activeReveal = revealed && revealed.expiresAt > nowMs ? revealed : null;
                  const totalBet =
                    friend.hands.length > 0
                      ? friend.hands.reduce((s, h) => s + h.bet, 0)
                      : friend.betLocked
                        ? friend.pendingBet
                        : 0;

                  return (
                    <button
                      key={friend.userId}
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setSelectedFriendId(friend.userId);
                      }}
                      className={`relative flex flex-col items-center p-2 rounded-2xl transition-transform active:scale-95 bg-slate-950/45 hover:bg-slate-950/60 backdrop-blur-sm border min-w-[96px] max-w-[144px] w-full shadow-md ${
                        isTurn
                          ? 'border-amber-400 anim-turn-ring'
                          : friend.isSpectating
                            ? 'border-red-500/60'
                            : 'border-white/15'
                      }`}
                    >
                      <FloatingBanner items={effectsByUser[friend.userId] ?? []} />
                      <EmoteBubble emote={emotes[friend.userId]} />

                      {/* Hot Win-Streak Flame Badge (3+ wins in a row) */}
                      {friend.winStreak >= 3 && (
                        <span
                          className="anim-flame absolute -top-2.5 -left-1.5 z-20 px-1.5 py-[1px] rounded-full bg-gradient-to-r from-orange-500 to-amber-500 border border-yellow-200 font-extrabold text-[10px] text-white shadow"
                          title={`${friend.winStreak} wins in a row!`}
                        >
                          🔥{friend.winStreak}
                        </span>
                      )}

                      {/* Temporary Private Revealed Balance Pill */}
                      {activeReveal && (
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-full bg-indigo-600 border border-amber-300 font-bold text-[10px] text-white whitespace-nowrap shadow">
                          👁 €{activeReveal.balance}
                        </div>
                      )}

                      {/* Subtle tap-to-interact affordance */}
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/50 flex items-center justify-center text-[9px] font-bold text-amber-300/90">
                        €
                      </span>

                      <div className="flex items-center gap-1">
                        <PlayerSprite avatar={friend.avatar} mood={friend.mood} size={46} />
                        {friend.hands.length > 0 && (
                          <div className="flex flex-col gap-0.5">
                            {friend.hands.map((hand, hi) => (
                              <div key={hi} className="flex items-center">
                                {hand.cards.map((c, ci) => (
                                  <PlayingCard key={c.id + ci} card={c} compact index={ci} />
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-1 w-full flex items-center justify-between gap-1 px-2 py-0.5 bg-slate-950/85 border border-slate-700/70 rounded-full">
                        <span className="font-bold text-[10px] text-white truncate">
                          {friend.username}
                        </span>
                        {friend.isSpectating ? (
                          <span className="font-bold text-[10px] text-red-400 shrink-0">€0</span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                            €???
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
                        {totalBet > 0 && (
                          <span className="px-1.5 py-[1px] rounded-full bg-amber-400 text-slate-950 font-extrabold text-[10px]">
                            €{totalBet}
                          </span>
                        )}
                        {friend.hands.map((h, hi) => {
                          const badge = outcomeBadge(h);
                          return (
                            <span
                              key={hi}
                              className={`px-1.5 py-[1px] rounded-full font-extrabold text-[10px] ${
                                badge ? badge.cls : 'bg-slate-900/90 text-emerald-200'
                              }`}
                            >
                              {badge ? badge.label : h.value}
                            </span>
                          );
                        })}
                        {room.phase === 'BETTING' && !friend.isSpectating && (
                          <span
                            className={`text-[10px] font-bold uppercase ${
                              friend.betLocked ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {friend.betLocked ? 'Ready' : 'Betting...'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. YOUR SEAT (ALWAYS BOTTOM CENTER!) */}
          {self && (
            <section className="relative z-10 flex flex-col items-center pt-1">
              <FloatingBanner items={effectsByUser[self.userId] ?? []} />

              {/* Your Cards (supports Split side-by-side cleanly) */}
              {self.hands.length > 0 && (
                <div className="flex items-end justify-center gap-3 mb-2">
                  {self.hands.map((hand, hi) => {
                    const activeSplit = isMyTurn && room.activeTurn?.handIndex === hi;
                    const badge = outcomeBadge(hand);
                    return (
                      <div
                        key={hi}
                        className={`flex flex-col items-center p-1.5 rounded-xl transition-all ${
                          activeSplit
                            ? 'bg-amber-400/15 ring-2 ring-amber-400'
                            : 'bg-black/20'
                        }`}
                      >
                        <div className="flex items-center">
                          {hand.cards.map((card, ci) => (
                            <PlayingCard key={card.id + ci} card={card} index={ci} />
                          ))}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-600 font-extrabold text-[11px] text-white">
                            {hand.value}
                            {hand.isSoft && !hand.isBust && hand.value < 21 ? ' soft' : ''}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-extrabold text-[11px]">
                            €{hand.bet}
                          </span>
                          {badge && (
                            <span
                              className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Your Character + Private Wallet HUD */}
              <div
                className={`relative flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/85 backdrop-blur-md border shadow-xl ${
                  isMyTurn ? 'border-amber-400 anim-turn-ring' : 'border-emerald-400/50'
                }`}
              >
                <EmoteBubble emote={emotes[self.userId]} />
                {self.winStreak >= 3 && (
                  <span
                    className="anim-flame absolute -top-2.5 -left-2 z-20 px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 border border-yellow-200 font-extrabold text-[10px] text-white shadow"
                    title={`${self.winStreak} wins in a row!`}
                  >
                    🔥{self.winStreak}
                  </span>
                )}
                <PlayerSprite avatar={self.avatar} mood={self.mood} size={52} />
                <div className="min-w-[152px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-white truncate max-w-[105px]">
                      {self.username} <span className="text-emerald-400">(You)</span>
                    </span>
                    {self.betLocked && room.phase === 'BETTING' && (
                      <span className="text-[11px] font-bold text-amber-300">
                        Bet €{self.pendingBet}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="font-extrabold text-lg text-emerald-400 leading-none">
                      €{room.selfBalance}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      / €{room.settings.winTarget}
                    </span>
                  </div>
                  {/* Goal Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-slate-800 mt-1.5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>

        {/* Bottom Thumb Control Dock */}
        <footer className="shrink-0 bg-slate-950/90 backdrop-blur-md border-t border-slate-800/90 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
          {/* BETTING CONTROLS WITH REALISTIC CASINO CHIPS */}
          {room.phase === 'BETTING' && self && !self.isSpectating && !self.betLocked ? (
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Place Your Bet {timerSec !== null ? `(${timerSec}s)` : ''}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Tap friends to gift € or ask balance
                  </span>
                </div>
                {timerSec !== null && (
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        timerSec <= 5 ? 'bg-red-500' : timerSec <= 10 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5">
                {CHIP_DENOMS.map((chip) => (
                  <button
                    key={chip.val}
                    type="button"
                    disabled={self.pendingBet + chip.val > room.selfBalance}
                    onClick={() => adjustBet(chip.val)}
                    className={`casino-chip w-11 h-11 shrink-0 flex items-center justify-center font-extrabold text-[11px] ${chip.cls}`}
                  >
                    +{chip.val}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={room.selfBalance < 2}
                  onClick={() =>
                    onSetBet(Math.max(1, Math.floor(room.selfBalance / 2)), room.roundId)
                  }
                  className="pixel-btn flex-1 py-2.5 bg-purple-700 font-bold text-xs text-white"
                >
                  1/2
                </button>
                <button
                  type="button"
                  disabled={room.selfBalance < 1}
                  onClick={() => onSetBet(room.selfBalance, room.roundId)}
                  className="pixel-btn flex-1 py-2.5 bg-red-600 font-bold text-xs text-white"
                >
                  MAX
                </button>
                <button
                  type="button"
                  onClick={() => onSetBet(0, room.roundId)}
                  className="pixel-btn px-2.5 py-2.5 bg-slate-800 font-bold text-xs text-slate-300"
                >
                  Clr
                </button>
              </div>

              <button
                type="button"
                disabled={
                  self.pendingBet < Math.min(room.settings.minBet, room.selfBalance) ||
                  self.pendingBet > room.selfBalance
                }
                onClick={() => {
                  soundEngine.play('chip');
                  onLockBet(room.roundId);
                }}
                className="pixel-btn w-full py-3 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-sm uppercase tracking-wider text-white"
              >
                Deal • Lock Bet €{self.pendingBet}
              </button>
            </div>
          ) : room.phase === 'INSURANCE' && self && !self.insuranceDecided && self.hands[0] ? (
            /* CLASSIC INSURANCE PROMPT (Dealer shows Ace) */
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Dealer Shows Ace • Insurance? (Pays 2:1)
                  </span>
                  {timerSec !== null && (
                    <span className="text-xs font-extrabold text-amber-300">{timerSec}s</span>
                  )}
                </div>
                <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('chip');
                    onInsurance(true, room.roundId);
                  }}
                  className="pixel-btn py-3 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-xs uppercase text-white"
                >
                  Insure (€{Math.floor(self.hands[0].bet / 2)})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onInsurance(false, room.roundId);
                  }}
                  className="pixel-btn py-3 bg-slate-700 hover:bg-slate-600 font-bold text-xs uppercase text-slate-200"
                >
                  No Thanks
                </button>
              </div>
            </div>
          ) : isMyTurn && myActiveHand ? (
            /* PLAYER TURN ACTION CONTROLS */
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Your Turn {self && self.hands.length > 1 ? `(Hand ${activeHandIndex + 1})` : ''}
                  </span>
                  {timerSec !== null && (
                    <span
                      className={`text-xs font-extrabold ${
                        timerSec <= 6 ? 'text-red-400' : 'text-amber-300'
                      }`}
                    >
                      {timerSec}s
                    </span>
                  )}
                </div>
                {timerSec !== null && (
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        timerSec <= 6 ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onAction('hit', room.roundId, activeHandIndex);
                  }}
                  className="pixel-btn py-3 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-xs uppercase text-white"
                >
                  Hit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onAction('stand', room.roundId, activeHandIndex);
                  }}
                  className="pixel-btn py-3 bg-gradient-to-b from-amber-400 to-amber-600 font-extrabold text-xs uppercase text-slate-950"
                >
                  Stand
                </button>
                <button
                  type="button"
                  disabled={!canLocalDouble(myActiveHand, room.selfBalance)}
                  onClick={() => {
                    soundEngine.play('chip');
                    onAction('double', room.roundId, activeHandIndex);
                  }}
                  className="pixel-btn py-3 bg-gradient-to-b from-cyan-500 to-cyan-700 font-extrabold text-xs uppercase text-white"
                >
                  2× Dbl
                </button>
                <button
                  type="button"
                  disabled={!self || !canLocalSplit(self.hands, activeHandIndex, room.selfBalance)}
                  onClick={() => {
                    soundEngine.play('card');
                    onAction('split', room.roundId, activeHandIndex);
                  }}
                  className="pixel-btn py-3 bg-gradient-to-b from-purple-500 to-purple-700 font-extrabold text-xs uppercase text-white"
                >
                  Split
                </button>
              </div>

              {self && canLocalSurrender(self.hands, activeHandIndex) && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onAction('surrender', room.roundId, activeHandIndex);
                  }}
                  className="w-full py-1.5 rounded-xl bg-slate-900 hover:bg-orange-950 border border-orange-500/40 text-xs font-bold text-orange-300"
                >
                  🏳 Surrender (Recover €{Math.floor(myActiveHand.bet / 2)})
                </button>
              )}
            </div>
          ) : (
            /* STATUS BAR WHEN WAITING / SPECTATING / DEALING */
            <div className="py-3 px-3 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
              {self?.isSpectating ? (
                <div className="text-xs font-semibold text-red-300">
                  You&apos;re out of chips (€0)! Ask a friend to tap your character &amp; send you money to rejoin.
                </div>
              ) : room.phase === 'BETTING' && self?.betLocked ? (
                <div className="text-xs font-bold text-emerald-300">
                  Bet Locked (€{self.pendingBet}) — Waiting for friends{' '}
                  {timerSec !== null ? `(${timerSec}s)` : ''}
                </div>
              ) : room.phase === 'DEALING' ? (
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Dealing cards...
                </div>
              ) : room.phase === 'INSURANCE' ? (
                <div className="text-xs font-bold text-amber-300">
                  Insurance check {timerSec !== null ? `(${timerSec}s)` : ''}...
                </div>
              ) : room.phase === 'PLAYER_TURNS' && activeTurnPlayer ? (
                <div className="text-xs font-bold text-amber-300">
                  {activeTurnPlayer.username}&apos;s turn{' '}
                  {timerSec !== null ? `(${timerSec}s)` : ''}
                </div>
              ) : room.phase === 'DEALER_TURN' ? (
                <div className="text-xs font-bold text-cyan-300">Dealer&apos;s turn...</div>
              ) : room.phase === 'SETTLEMENT' ? (
                <div className="text-xs font-bold text-emerald-300">
                  Round complete — next hand starting soon!
                </div>
              ) : (
                <div className="text-xs text-slate-400">
                  Tap any friend&apos;s character to Send Money or Ask to Show Balance.
                </div>
              )}
            </div>
          )}
        </footer>

        {/* Friend Interaction Popover */}
        {selectedFriend && (
          <PlayerPopover
            target={selectedFriend}
            selfBalance={room.selfBalance}
            selfIsHost={Boolean(self?.isHost)}
            revealedBalance={
              revealedBalances[selectedFriend.userId] &&
              revealedBalances[selectedFriend.userId].expiresAt > nowMs
                ? revealedBalances[selectedFriend.userId].balance
                : undefined
            }
            onClose={() => setSelectedFriendId(null)}
            onGiveMoney={onGiveMoney}
            onAskMoney={onAskMoney}
            onKick={onKick}
          />
        )}

        {/* Winner Celebration Overlay */}
        {room.phase === 'GAME_OVER' && room.winner && (
          <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-[380px] pixel-panel-gold p-6 text-center space-y-4">
              <div className="font-display font-bold text-sm text-amber-300 tracking-[0.2em] uppercase">
                ★ Table Champion ★
              </div>
              <div className="flex justify-center">
                <div className="w-24 h-24 rounded-full bg-slate-900 border-2 border-amber-400 flex items-center justify-center shadow-[0_0_30px_rgba(234,179,8,0.25)]">
                  <PlayerSprite avatar={room.winner.avatar} mood="cheer_jump" size={80} />
                </div>
              </div>
              <div>
                <div className="font-display font-extrabold text-2xl text-amber-200">
                  {room.winner.username}
                </div>
                <div className="font-extrabold text-xl text-emerald-400 mt-1">
                  €{room.winner.finalBalance}
                </div>
                <div className="text-sm text-slate-300 mt-1">
                  Reached €{room.settings.winTarget} in {room.winner.roundsPlayed} rounds!
                </div>
              </div>

              {self?.isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    onReturnToLobby();
                  }}
                  className="pixel-btn w-full py-3.5 bg-gradient-to-b from-emerald-500 to-emerald-700 font-extrabold text-sm uppercase tracking-wider text-white"
                >
                  Back to Lobby / Play Again
                </button>
              ) : (
                <div className="text-sm text-amber-200">
                  Waiting for the host to start a new game...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
