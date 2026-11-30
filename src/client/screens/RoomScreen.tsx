import type { Intent } from '../../protocol/messages';
import type { RoomSession } from '../store';
import { PauseOverlay } from '../components/PauseOverlay';
import { Lobby } from './Lobby';
import { ReshuffleWindow } from './ReshuffleWindow';
import { Summary } from './Summary';
import { Table } from './Table';

export interface ScreenProps {
  session: RoomSession;
  send: (intent: Intent) => void;
  onExit: () => void;
}

export function RoomScreen({ session, send, onExit }: ScreenProps) {
  const snap = session.snapshot;
  if (session.status === 'closed' || snap?.closed) {
    const left = session.closedReason === 'left' || snap?.closed === 'left';
    return (
      <main className="screen">
        <h2>
          {left
            ? `${snap?.opponent.name ?? 'Your opponent'} left the room.`
            : session.closedReason === 'gone'
              ? 'That room has ended.'
            : session.closedReason === 'unreachable'
              ? "Couldn't reach the room. Check your connection, then rejoin from the home screen."
              : session.closedReason === 'connected_elsewhere'
                ? 'You opened this room somewhere else — this tab is disconnected.'
                : 'This room is closed.'}
        </h2>
        <button className="primary" onClick={onExit}>Back to home</button>
      </main>
    );
  }
  if (!snap) return <main className="screen"><p>Connecting…</p></main>;
  const inWindowFlow =
    snap.phase === 'RESHUFFLE_WINDOW' || snap.phase === 'DEALING' ||
    (snap.phase === 'ROUND_DRINKS' && snap.round === 0);
  return (
    <>
      {session.status === 'reconnecting' && <div className="banner">Reconnecting…</div>}
      <PauseOverlay snap={snap} send={send} />
      {snap.phase === 'LOBBY' ? (
        <Lobby snap={snap} send={send} onExit={onExit} />
      ) : inWindowFlow ? (
        <ReshuffleWindow snap={snap} send={send} />
      ) : snap.phase === 'GAME_SUMMARY' ? (
        <Summary snap={snap} send={send} onExit={onExit} />
      ) : (
        <Table snap={snap} send={send} />
      )}
    </>
  );
}
