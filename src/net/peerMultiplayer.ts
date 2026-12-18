import Peer, { type DataConnection } from 'peerjs';
import type { HeroBundle } from '../db/bundle';
import type { HeroTalentAllocation, PlayerOrder } from '../types/game';

export type NetMessage =
  | { type: 'HELLO'; username: string }
  | {
      type: 'TEAM_SUBMIT';
      heroIds: string[];
      bundle: HeroBundle;
      talents?: HeroTalentAllocation[][];
      items?: string[][];
    }
  | {
      type: 'MATCH_START';
      seed: number;
      hostHeroIds: string[];
      guestHeroIds: string[];
      hostTalents?: HeroTalentAllocation[][];
      guestTalents?: HeroTalentAllocation[][];
      hostItems?: string[][];
      guestItems?: string[][];
    }
  | { type: 'TURN_ORDERS'; turn: number; orders: PlayerOrder[] }
  | { type: 'HERO_ORDER'; order: PlayerOrder }
  | { type: 'REMATCH' }
  | { type: 'LEAVE' };

export type PeerConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'waiting_for_peer'
  | 'connected'
  | 'error';

export interface PeerSessionCallbacks {
  onStatus: (status: PeerConnectionStatus, detail?: string) => void;
  onMessage: (msg: NetMessage) => void;
}

function normalizeRoomId(code: string): string {
  const cleaned = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return `fma-arena-room-${cleaned}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'FMA-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class PeerSession {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: PeerSessionCallbacks;
  public readonly role: 'host' | 'guest';
  public readonly roomCode: string;

  constructor(role: 'host' | 'guest', roomCode: string, callbacks: PeerSessionCallbacks) {
    this.role = role;
    this.roomCode = roomCode.trim().toUpperCase();
    this.callbacks = callbacks;
  }

  public setCallbacks(next: Partial<PeerSessionCallbacks>): void {
    this.callbacks = { ...this.callbacks, ...next };
  }

  public start(): void {
    this.callbacks.onStatus('connecting', 'Connecting to PeerJS signaling...');
    const peerId = this.role === 'host' ? normalizeRoomId(this.roomCode) : undefined;
    const peer = peerId ? new Peer(peerId) : new Peer();
    this.peer = peer;

    peer.on('open', () => {
      if (this.role === 'host') {
        this.callbacks.onStatus('waiting_for_peer', `Room ${this.roomCode} open! Waiting for friend...`);
      } else {
        this.callbacks.onStatus('connecting', `Joining room ${this.roomCode}...`);
        const conn = peer.connect(normalizeRoomId(this.roomCode), { reliable: true });
        this.attachConnection(conn);
      }
    });

    peer.on('connection', (incoming) => {
      if (this.conn) {
        incoming.close();
        return;
      }
      this.attachConnection(incoming);
    });

    peer.on('error', (err) => {
      const msg = err?.message || String(err);
      this.callbacks.onStatus('error', `PeerJS error: ${msg}`);
    });
  }

  private attachConnection(conn: DataConnection): void {
    this.conn = conn;
    conn.on('open', () => {
      this.callbacks.onStatus('connected', `Connected in room ${this.roomCode}`);
    });
    conn.on('data', (data) => {
      if (data && typeof data === 'object' && 'type' in data) {
        this.callbacks.onMessage(data as NetMessage);
      }
    });
    conn.on('close', () => {
      this.callbacks.onStatus('disconnected', 'Friend disconnected.');
      this.conn = null;
    });
    conn.on('error', (err) => {
      this.callbacks.onStatus('error', `Connection error: ${err?.message || String(err)}`);
    });
  }

  public send(msg: NetMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    this.conn.send(msg);
    return true;
  }

  public close(): void {
    try {
      this.conn?.close();
      this.peer?.destroy();
    } catch {
      // ignore cleanup errors
    }
    this.conn = null;
    this.peer = null;
    this.callbacks.onStatus('disconnected');
  }
}
