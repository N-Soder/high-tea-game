import type { Snapshot } from '../../engine/view';
import { formatTally as fmt } from '../../protocol/copy';

export function TallyBar({ snap }: { snap: Snapshot }) {
  return (
    <div className="tallybar">
      <span><b>{snap.you.name}</b> {fmt(snap.you.tally)}</span>
      <span><b>{snap.opponent.name ?? '…'}</b> {snap.opponent.present ? fmt(snap.opponent.tally) : 'waiting'}</span>
    </div>
  );
}
