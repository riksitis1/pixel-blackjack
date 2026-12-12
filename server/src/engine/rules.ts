import type { Card, HandOutcome, HandState, PlayerMood, Rank } from '@pixel-blackjack/shared';

export interface HandEval {
  value: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
}

export function cardNumericValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

export function evaluateHand(cards: Card[], isSplit = false): HandEval {
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    if (card.rank === 'A') {
      total += 11;
      aces += 1;
    } else {
      total += cardNumericValue(card.rank);
    }
  }

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  const isSoft = aces > 0 && total <= 21;
  const isBust = total > 21;
  const isBlackjack = !isSplit && cards.length === 2 && total === 21;

  return { value: total, isSoft, isBust, isBlackjack };
}

export function evaluateVisibleHand(cards: Card[]): HandEval {
  const visible = cards.filter((c) => !c.hidden);
  return evaluateHand(visible, false);
}

export function createHand(bet: number, cards: Card[] = [], isSplit = false): HandState {
  const ev = evaluateHand(cards, isSplit);
  return {
    cards,
    bet,
    isDoubled: false,
    isSplit,
    isStood: ev.isBlackjack,
    isBust: ev.isBust,
    isBlackjack: ev.isBlackjack,
    isSurrendered: false,
    value: ev.value,
    isSoft: ev.isSoft,
    outcome: 'pending',
    payout: 0,
    netDelta: 0
  };
}

export function syncHandEval(hand: HandState): HandState {
  const ev = evaluateHand(hand.cards, hand.isSplit);
  hand.value = ev.value;
  hand.isSoft = ev.isSoft;
  hand.isBust = ev.isBust;
  hand.isBlackjack = ev.isBlackjack;
  if (hand.isBust || hand.value === 21) {
    hand.isStood = true;
  }
  return hand;
}

export function canDoubleDown(hand: HandState, availableBalance: number): boolean {
  return (
    hand.cards.length === 2 &&
    !hand.isStood &&
    !hand.isBust &&
    !hand.isBlackjack &&
    availableBalance >= hand.bet
  );
}

export function canSplit(
  hands: HandState[],
  handIndex: number,
  availableBalance: number
): boolean {
  if (hands.length !== 1 || handIndex !== 0) return false;
  const hand = hands[0];
  if (!hand || hand.cards.length !== 2 || hand.isStood || hand.isBust) return false;
  if (availableBalance < hand.bet) return false;
  return cardNumericValue(hand.cards[0].rank) === cardNumericValue(hand.cards[1].rank);
}

export function canSurrender(hands: HandState[], handIndex: number): boolean {
  if (hands.length !== 1 || handIndex !== 0) return false;
  const hand = hands[0];
  return Boolean(
    hand &&
      hand.cards.length === 2 &&
      !hand.isSplit &&
      !hand.isDoubled &&
      !hand.isStood &&
      !hand.isBust &&
      !hand.isBlackjack &&
      !hand.isSurrendered
  );
}

export function settleHand(
  hand: HandState,
  dealerEval: HandEval
): { outcome: HandOutcome; payout: number; netDelta: number } {
  if (hand.isSurrendered) {
    const refund = Math.floor(hand.bet / 2);
    return {
      outcome: 'surrender',
      payout: refund,
      netDelta: -(hand.bet - refund)
    };
  }

  const ev = evaluateHand(hand.cards, hand.isSplit);

  if (ev.isBust) {
    return { outcome: 'bust', payout: 0, netDelta: -hand.bet };
  }

  if (ev.isBlackjack && !dealerEval.isBlackjack) {
    const winProfit = Math.floor(hand.bet * 1.5);
    return {
      outcome: 'blackjack',
      payout: hand.bet + winProfit,
      netDelta: winProfit
    };
  }

  if (ev.isBlackjack && dealerEval.isBlackjack) {
    return { outcome: 'push', payout: hand.bet, netDelta: 0 };
  }

  if (dealerEval.isBlackjack && !ev.isBlackjack) {
    return { outcome: 'lose', payout: 0, netDelta: -hand.bet };
  }

  if (dealerEval.isBust || ev.value > dealerEval.value) {
    return { outcome: 'win', payout: hand.bet * 2, netDelta: hand.bet };
  }

  if (ev.value === dealerEval.value) {
    return { outcome: 'push', payout: hand.bet, netDelta: 0 };
  }

  return { outcome: 'lose', payout: 0, netDelta: -hand.bet };
}

export function computeSettlementMood(
  totalNetDelta: number,
  bankrollBeforeRound: number,
  newBalance: number,
  hadBlackjack: boolean
): PlayerMood {
  if (totalNetDelta > 0) {
    const gainPct = totalNetDelta / Math.max(1, bankrollBeforeRound);
    return hadBlackjack || gainPct >= 0.4 ? 'cheer_jump' : 'cheer_clap';
  }
  if (totalNetDelta === 0) {
    return 'idle';
  }
  const lossPct = Math.abs(totalNetDelta) / Math.max(1, bankrollBeforeRound);
  if (newBalance <= 0 || lossPct >= 0.6) {
    return 'loss_heavy';
  }
  if (lossPct >= 0.25) {
    return 'loss_medium';
  }
  return 'loss_small';
}
