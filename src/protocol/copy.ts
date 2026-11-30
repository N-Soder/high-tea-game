import type { Seat } from '../engine/cards';
import type { Tally } from '../engine/engine';
import type { Snapshot } from '../engine/view';

export function outcomeText(snap: Snapshot): string | null {
  const r = snap.reveal;
  if (!r) return null;
  const isYou = (seat: Seat) => seat === snap.seat;
  switch (r.outcome.kind) {
    case 'tie':
      return 'Same card, both take a shot.';
    case 'joker_played':
      return 'A joker was played, both take a shot.';
    case 'house_joker':
      return 'The house flipped a joker, both take a shot.';
    case 'comparison': {
      const who = isYou(r.outcome.loser) ? 'You' : snap.opponent.name ?? 'Opponent';
      const verb = isYou(r.outcome.loser) ? 'take' : 'takes';
      const where = r.outcome.drink === 'sip' ? 'at or above' : 'under';
      return `${who} played lower and it's ${where} the house card. ${who} ${verb} a ${r.outcome.drink}.`;
    }
  }
}

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// SPEC §5: "2 shots, 1 sip".
export function formatTally(t: Tally): string {
  return `${plural(t.shots, 'shot')}, ${plural(t.sips, 'sip')}`;
}

export function drinkPromptText(drink: 'sip' | 'shot'): string {
  return drink === 'shot' ? 'Take a shot' : 'Take a sip';
}
