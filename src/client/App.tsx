import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { clearCreds, type StoredCreds } from './api';
import { RoomConnection } from './store';
import { Home } from './screens/Home';
import { Join } from './screens/Join';
import { RoomScreen } from './screens/RoomScreen';

export function App() {
  const [conn, setConn] = useState<RoomConnection | null>(null);
  const enterRoom = useCallback((creds: StoredCreds) => setConn(new RoomConnection(creds)), []);
  const exitRoom = useCallback(() => {
    if (!conn) return;
    const { creds, status, closedReason } = conn.getSnapshot();
    conn.stop();
    // Another tab holds this seat, or the network is down: the seat is still ours to rejoin.
    const seatSurvives = status === 'closed' && (closedReason === 'connected_elsewhere' || closedReason === 'unreachable');
    if (!seatSurvives) clearCreds(creds.token);
    window.history.replaceState(null, '', '/'); // don't fall back onto /join/<dead room>
    setConn(null);
  }, [conn]);
  if (conn) return <ConnectedRoom conn={conn} onExit={exitRoom} />;
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home onEnter={enterRoom} />} />
        <Route path="/join/:code" element={<Join onEnter={enterRoom} />} />
        <Route path="*" element={<Home onEnter={enterRoom} />} />
      </Routes>
    </BrowserRouter>
  );
}

function ConnectedRoom({ conn, onExit }: { conn: RoomConnection; onExit: () => void }) {
  const session = useSyncExternalStore(conn.subscribe, conn.getSnapshot);
  const send = useMemo(() => conn.send.bind(conn), [conn]);
  return <RoomScreen session={session} send={send} onExit={onExit} />;
}
