import { describe, expect, it } from 'vitest';
import type { Card } from '@pixel-blackjack/shared';
import {
  computeRigChance,
  LOSS_STREAK_SHIELD,
  MAX_RIG_CHANCE,
  Shoe
} from './deck.js';
import {
  canDoubleDown,
  canSplit,
  canSurrender,
  computeSettlementMood,
  createHand,
  evaluateHand,
  settleHand
} from './rules.js';

const c = (rank: Card['rank'], suit: Card['suit'] = 'spades'): Card => ({
  id: `${suit}_${rank}`,
  suit,
  rank
});

describe('Blackjack hand evaluation', () => {
  it('scores natural blackjack and distinguishes split 21', () => {
    const natural = evaluateHand([c('A'), c('K')], false);
    expect(natural).toEqual({
      value: 21,
      isSoft: true,
      isBust: false,
      isBlackjack: true
    });

    const split21 = evaluateHand([c('A'), c('K')], true);
    expect(split21.value).toBe(21);
    expect(split21.isBlackjack).toBe(false);
  });

  it('demotes multiple aces cleanly without false bust', () => {
    const ev = evaluateHand([c('A'), c('A'), c('9')]);
    expect(ev.value).toBe(21);
    expect(ev.isSoft).toBe(true);
    expect(ev.isBust).toBe(false);

    const hard = evaluateHand([c('A'), c('A'), c('9'), c('K')]);
    expect(hard.value).toBe(21);
    expect(hard.isSoft).toBe(false);
    expect(hard.isBust).toBe(false);
  });

  it('pays 3:2 on natural blackjack and handles pushes/busts', () => {
    const bjHand = createHand(100, [c('A'), c('Q')]);
    const dealer20 = evaluateHand([c('K'), c('10')]);
    expect(settleHand(bjHand, dealer20)).toEqual({
      outcome: 'blackjack',
      payout: 250,
      netDelta: 150
    });

    const dealerBj = evaluateHand([c('A', 'hearts'), c('J', 'hearts')]);
    expect(settleHand(bjHand, dealerBj)).toEqual({
      outcome: 'push',
      payout: 100,
      netDelta: 0
    });

    const bustHand = createHand(50, [c('K'), c('9'), c('5')]);
    expect(settleHand(bustHand, dealer20)).toEqual({
      outcome: 'bust',
      payout: 0,
      netDelta: -50
    });
  });

  it('validates double down and split rules', () => {
    const pair = createHand(100, [c('8', 'spades'), c('8', 'hearts')]);
    expect(canSplit([pair], 0, 100)).toBe(true);
    expect(canSplit([pair], 0, 99)).toBe(false);
    expect(canDoubleDown(pair, 100)).toBe(true);
    expect(canDoubleDown(pair, 50)).toBe(false);

    const tenPair = createHand(100, [c('K', 'spades'), c('Q', 'hearts')]);
    expect(canSplit([tenPair], 0, 100)).toBe(true);
  });

  it('validates surrender and refunds half the bet on settlement', () => {
    const toughHand = createHand(100, [c('10'), c('6')]);
    expect(canSurrender([toughHand], 0)).toBe(true);
    toughHand.isSurrendered = true;
    toughHand.isStood = true;
    expect(canSurrender([toughHand], 0)).toBe(false);

    const dealer20 = evaluateHand([c('K'), c('Q')]);
    expect(settleHand(toughHand, dealer20)).toEqual({
      outcome: 'surrender',
      payout: 50,
      netDelta: -50
    });
  });

  it('selects tiered celebration and loss animations', () => {
    expect(computeSettlementMood(250, 500, 750, false)).toBe('cheer_jump');
    expect(computeSettlementMood(50, 500, 550, false)).toBe('cheer_clap');
    expect(computeSettlementMood(-50, 500, 450, false)).toBe('loss_small');
    expect(computeSettlementMood(-200, 500, 300, false)).toBe('loss_medium');
    expect(computeSettlementMood(-350, 500, 150, false)).toBe('loss_heavy');
    expect(computeSettlementMood(-50, 50, 0, false)).toBe('loss_heavy');
  });
});

describe('6-deck shoe & bounded dynamic house edge', () => {
  it('enforces 0% on small bets, caps at MAX_RIG_CHANCE, and disables after loss streak', () => {
    expect(computeRigChance(50, 500, 0)).toBe(0);
    const medium = computeRigChance(250, 500, 0);
    const allIn = computeRigChance(500, 500, 0);
    expect(medium).toBeGreaterThan(0);
    expect(allIn).toBeLessThanOrEqual(MAX_RIG_CHANCE);
    expect(allIn).toBeCloseTo(MAX_RIG_CHANCE, 5);
    expect(computeRigChance(500, 500, LOSS_STREAK_SHIELD)).toBe(0);
  });

  it('conserves exact 312 unique cards even when biased draws occur', () => {
    const shoe = new Shoe(6);
    const seenIds = new Set<string>();
    const total = shoe.totalSize;
    expect(total).toBe(312);

    while (shoe.remaining > 0) {
      const card = shoe.drawForPlayerHit([c('10'), c('5')], MAX_RIG_CHANCE, () => 0);
      expect(seenIds.has(card.id)).toBe(false);
      seenIds.add(card.id);
    }
    expect(seenIds.size).toBe(312);
  });
});
