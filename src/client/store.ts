import type { Snapshot } from '../engine/view';
import type { Intent, RoomCredentials, ServerMsg } from '../protocol/messages';
import { roomExists } from './api';

export type Status = 'connecting' | 'online' | 'reconnecting' | 'closed';
export interface RoomSession {
  creds: RoomCredentials;
  snapshot: Snapshot | null;
  status: Status;
  closedReason: string | null; // 'left' | 'expired' | 'connected_elsewhere' | 'gone' | 'unreachable'
}

// WebSocket wrapper: auto-reconnect with backoff, ping keepalive (answered by the DO
// without waking it), pong watchdog. Exposes subscribe/getSnapshot for useSyncExternalStore.
export class RoomConnection {
  private session: RoomSession;
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private attempts = 0;
  private pingTimer: number | undefined;
  private retryTimer: number | undefined;
  private awaitingPong = false;
  private stopped = false;

  constructor(creds: RoomCredentials) {
    this.session = { creds, snapshot: null, status: 'connecting', closedReason: null };
    window.addEventListener('pagehide', this.suspend);
    window.addEventListener('pageshow', this.resume);
    this.connect();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = (): RoomSession => this.session;

  send(intent: Intent): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(intent));
  }

  stop(): void {
    this.stopped = true;
    window.removeEventListener('pagehide', this.suspend);
    window.removeEventListener('pageshow', this.resume);
    this.drop();
  }

  // A page parked in the back/forward cache can keep its socket open, which would leave the
  // seat looking present. Hang up on the way out and reconnect if the page is restored.
  private suspend = (): void => this.drop();
  private resume = (evt: PageTransitionEvent): void => {
    if (!evt.persisted || this.ws || this.stopped || this.session.status === 'closed') return;
    this.emit({ status: 'reconnecting' });
    this.connect();
  };

  // Let go of the current socket without waiting for its close event.
  private drop(): void {
    window.clearInterval(this.pingTimer);
    window.clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000);
  }

  private emit(patch: Partial<RoomSession>): void {
    this.session = { ...this.session, ...patch };
    for (const fn of this.listeners) fn();
  }

  private connect(): void {
    const { code, token } = this.session.creds;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/rooms/${code}/ws?token=${token}`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.emit({ status: 'online' });
      this.startPing();
    };
    ws.onmessage = (evt) => {
      if (this.ws !== ws) return;
      if (evt.data === 'pong') {
        this.awaitingPong = false;
        return;
      }
      const msg = JSON.parse(evt.data as string) as ServerMsg;
      if (msg.t === 'retired') {
        this.stop();
        this.emit({ status: 'closed', closedReason: 'connected_elsewhere' });
        return;
      }
      if (msg.t !== 'snapshot') return;
      this.attempts = 0; // a snapshot, not just an open socket, proves the room is healthy
      this.emit({ snapshot: msg.snap });
    };
    ws.onclose = (evt) => {
      if (this.ws !== ws) return; // already let go of
      this.ws = null;
      window.clearInterval(this.pingTimer);
      if (this.stopped) return;
      if (evt.code === 4000 || evt.code === 4001) {
        this.emit({ status: 'closed', closedReason: evt.reason || 'closed' });
        return;
      }
      this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleReconnect(): void {
    if (this.attempts >= 8) {
      // The network is truly gone: stop looping and give the player a way out.
      this.emit({ status: 'closed', closedReason: 'unreachable' });
      return;
    }
    this.emit({ status: 'reconnecting' });
    const delay = Math.min(8_000, 500 * 2 ** this.attempts++);
    this.retryTimer = window.setTimeout(async () => {
      if (this.stopped) return;
      // Fast-fail: if the room is simply gone (expired or left), say so now
      // instead of grinding through the remaining retries.
      const exists = await roomExists(this.session.creds.code);
      if (this.stopped || this.ws) return; // a restored page may have reconnected meanwhile
      if (exists) this.connect();
      else this.emit({ status: 'closed', closedReason: 'gone' });
    }, delay);
  }

  private startPing(): void {
    window.clearInterval(this.pingTimer);
    this.awaitingPong = false;
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      if (this.awaitingPong) {
        // Missed pong. On a dead link close() can take minutes to fire onclose, so abandon
        // this socket and reconnect now (the server lets the newest connection win).
        this.drop();
        this.scheduleReconnect();
        return;
      }
      this.awaitingPong = true;
      this.ws.send('ping');
    }, 30_000);
  }
}
