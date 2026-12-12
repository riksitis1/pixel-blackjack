import { randomInt } from 'node:crypto';
import type { Card, Rank, Suit } from '@pixel-blackjack/shared';
import { evaluateHand } from './rules.js';

const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K'
];

export const DEFAULT_DECK_COUNT = 6;
export const RESHUFFLE_THRESHOLD_PCT = 0.25;
/** Hard ceiling on dynamic house-edge trigger probability so gameplay stays fun and beatable. */
export const MAX_RIG_CHANCE = 0.22;
/** After this many consecutive losing rounds, rigging drops to 0% to prevent frustrating cold streaks. */
export const LOSS_STREAK_SHIELD = 3;

/**
 * Scales subtle house-edge probability from 0% on small bets up to MAX_RIG_CHANCE (22%) on all-in bets.
 */
export function computeRigChance(
  bet: number,
  bankrollBeforeBet: number,
  consecutiveLosses: number
): number {
  if (consecutiveLosses >= LOSS_STREAK_SHIELD) return 0;
  if (bet <= 0 || bankrollBeforeBet <= 0) return 0;

  const ratio = Math.min(1, Math.max(0, bet / bankrollBeforeBet));
  // Small bets (<= 12% of bankroll) receive zero nudge.
  if (ratio <= 0.12) return 0;

  const normalized = (ratio - 0.12) / 0.88;
  const chance = MAX_RIG_CHANCE * Math.pow(normalized, 1.35);
  return Math.min(MAX_RIG_CHANCE, Math.max(0, chance));
}

export class Shoe {
  private cards: Card[] = [];
  private readonly deckCount: number;
  private cardSeq = 0;

  constructor(deckCount = DEFAULT_DECK_COUNT) {
    this.deckCount = deckCount;
    this.reshuffle();
  }

  get totalSize(): number {
    return this.deckCount * 52;
  }

  get remaining(): number {
    return this.cards.length;
  }

  get remainingPct(): number {
    return Math.round((this.cards.length / this.totalSize) * 100);
  }

  needsReshuffle(): boolean {
    return this.cards.length < Math.floor(this.totalSize * RESHUFFLE_THRESHOLD_PCT);
  }

  reshuffle(): void {
    const fresh: Card[] = [];
    for (let d = 0; d < this.deckCount; d++) {
      for (const suit of SUITS) {
        for (const rank of RANKS) {
          this.cardSeq += 1;
          fresh.push({
            id: `c_${this.cardSeq}_${d}_${suit[0]}${rank}`,
            suit,
            rank
          });
        }
      }
    }
    // Fisher-Yates shuffle using CSPRNG
    for (let i = fresh.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      const tmp = fresh[i];
      fresh[i] = fresh[j];
      fresh[j] = tmp;
    }
    this.cards = fresh;
  }

  draw(): Card {
    if (this.cards.length === 0) {
      this.reshuffle();
    }
    const card = this.cards.pop()!;
    return { ...card, hidden: false };
  }

  /**
   * Draws a card for a player's hit using the real remaining shoe.
   * When the bounded rig roll succeeds, peeks at the top 3 real cards and picks the least favorable one
   * without duplicating or inventing cards.
   */
  drawForPlayerHit(
    currentCards: Card[],
    rigChance: number,
    rng: () => number = () => randomInt(0, 10000) / 10000
  ): Card {
    if (this.cards.length < 3 || rigChance <= 0) {
      return this.draw();
    }
    const capped = Math.min(MAX_RIG_CHANCE, Math.max(0, rigChance));
    if (rng() >= capped) {
      return this.draw();
    }

    const lookahead = Math.min(3, this.cards.length);
    let worstIdx = this.cards.length - 1;
    let worstScore = Number.POSITIVE_INFINITY;

    for (let offset = 0; offset < lookahead; offset++) {
      const idx = this.cards.length - 1 - offset;
      const candidate = this.cards[idx];
      const evalNext = evaluateHand([...currentCards, candidate], false);
      // Lower score = worse for player: bust (-100) < stiff 13-16 < low < strong 19-21
      let desirability: number;
      if (evalNext.isBust) {
        desirability = -100;
      } else if (evalNext.value >= 13 && evalNext.value <= 16 && !evalNext.isSoft) {
        desirability = -20 + (evalNext.value - 16);
      } else if (evalNext.value === 21) {
        desirability = 100;
      } else if (evalNext.value >= 19) {
        desirability = 60 + evalNext.value;
      } else {
        desirability = evalNext.value;
      }

      if (desirability < worstScore) {
        worstScore = desirability;
        worstIdx = idx;
      }
    }

    const [picked] = this.cards.splice(worstIdx, 1);
    return { ...picked, hidden: false };
  }

  /**
   * Draws a card for the dealer with a gentle bounded preference against busting on high-stakes rounds.
   * Strictly removes a real card from the top 2 cards of the shoe.
   */
  drawForDealer(
    dealerCards: Card[],
    tableRigChance: number,
    rng: () => number = () => randomInt(0, 10000) / 10000
  ): Card {
    if (this.cards.length < 2 || tableRigChance <= 0) {
      return this.draw();
    }
    const capped = Math.min(MAX_RIG_CHANCE * 0.8, Math.max(0, tableRigChance * 0.8));
    if (rng() >= capped) {
      return this.draw();
    }

    let bestIdx = this.cards.length - 1;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let offset = 0; offset < 2; offset++) {
      const idx = this.cards.length - 1 - offset;
      const candidate = this.cards[idx];
      const evalNext = evaluateHand([...dealerCards, candidate], false);
      let dealerQuality: number;
      if (evalNext.isBust) {
        dealerQuality = -100;
      } else if (evalNext.value >= 18 && evalNext.value <= 21) {
        dealerQuality = 50 + evalNext.value;
      } else if (evalNext.value === 17) {
        dealerQuality = 30;
      } else {
        dealerQuality = evalNext.value;
      }

      if (dealerQuality > bestScore) {
        bestScore = dealerQuality;
        bestIdx = idx;
      }
    }

    const [picked] = this.cards.splice(bestIdx, 1);
    return { ...picked, hidden: false };
  }
}
