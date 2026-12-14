import Peer, { type DataConnection } from 'peerjs';
import type {
  ClassCustomisation,
  ClassId,
  DifficultyId,
  GameModeId,
  LobbyMember,
  MapId,
  MutatorId,
  NetMessage,
  NetRole,
  PreRunDishSelection,
} from '../types';

const ROOM_PREFIX = 'ghandek-ewro-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_COOP_PLAYERS = 8;

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export interface MultiplayerCallbacks {
  onLobbyUpdated: () => void;
  onMessage: (fromPeerId: string, msg: NetMessage) => void;
  onPeerDisconnected: (peerId: string) => void;
  onHostDisconnected: (reason: string) => void;
}

export class MultiplayerManager {
  role: NetRole = 'solo';
  roomCode = '';
  localPeerId = 'host';
  statusText = '';
  isConnecting = false;
  members: LobbyMember[] = [];
  hostDifficulty: DifficultyId = 'rush_hour';
  hostSeed = '';
  hostMapId: MapId = 'valletta';
  hostGameMode: GameModeId = 'standard_10m';
  hostNightMode = false;
  hostMutators: MutatorId[] = [];

  private peer: Peer | null = null;
  private hostConnections = new Map<string, DataConnection>();
  private hostFastConnections = new Map<string, DataConnection>();
  private clientConn: DataConnection | null = null;
  private clientFastConn: DataConnection | null = null;
  private connectTimeoutId: number | null = null;

  private localName = 'Student';
  private localClassId: ClassId = 'ict';
  private localCustomisation?: ClassCustomisation;
  private localSelectedDish: PreRunDishSelection | null = null;
  private readonly callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  private generateCode(): string {
    let out = '';
    for (let i = 0; i < 5; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  getConnectedPeerIds(): string[] {
    return Array.from(this.hostConnections.keys());
  }

  getInviteUrl(): string {
    if (!this.roomCode || typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.roomCode);
    return url.toString();
  }

  hostRoom(
    playerName: string,
    classId: ClassId,
    difficulty: DifficultyId,
    seed: string,
    mapId: MapId = 'valletta',
    nightMode = false,
    customisation?: ClassCustomisation,
    mutators: MutatorId[] = [],
    gameMode: GameModeId = 'standard_10m'
  ): void {
    this.leaveRoom(false);

    this.localName = playerName.trim() || 'MCAST Host';
    this.localClassId = classId;
    this.localCustomisation = customisation;
    this.hostDifficulty = difficulty;
    this.hostSeed = seed;
    this.hostMapId = mapId;
    this.hostGameMode = gameMode;
    this.hostNightMode = nightMode;
    this.hostMutators = [...mutators];
    this.role = 'host';
    this.isConnecting = true;
    this.roomCode = this.generateCode();
    this.statusText = `Opening room ${this.roomCode}...`;
    this.callbacks.onLobbyUpdated();

    const fullId = `${ROOM_PREFIX}${this.roomCode}`;
    const peer = new Peer(fullId, { config: ICE_CONFIG });
    this.peer = peer;

    peer.on('open', (id) => {
      if (this.peer !== peer) return;
      this.isConnecting = false;
      this.localPeerId = id;
      this.members = [{ id, name: this.localName, classId: this.localClassId, isHost: true, customisation: this.localCustomisation }];
      this.statusText = `Room ${this.roomCode} ready — Share code with friends!`;
      this.callbacks.onLobbyUpdated();
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer) return;
      // Unreliable fast DataChannel for 30Hz snapshots/inputs
      if (!conn.reliable) {
        conn.on('open', () => {
          this.hostFastConnections.set(conn.peer, conn);
        });
        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (msg && typeof msg === 'object') {
            this.callbacks.onMessage(conn.peer, msg);
          }
        });
        const dropFast = () => this.hostFastConnections.delete(conn.peer);
        conn.on('close', dropFast);
        conn.on('error', dropFast);
        return;
      }

      if (this.hostConnections.size >= MAX_COOP_PLAYERS - 1) {
        conn.on('open', () => {
          conn.close();
        });
        return;
      }

      conn.on('open', () => {
        this.hostConnections.set(conn.peer, conn);
        this.broadcastLobbyState();
      });

      conn.on('data', (raw) => {
        const msg = raw as NetMessage;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello' || msg.type === 'update_profile') {
          const cleanName = (msg.name || 'Student').slice(0, 18);
          const existing = this.members.find((m) => m.id === conn.peer);
          if (existing) {
            existing.name = cleanName;
            existing.classId = msg.classId;
            if (msg.customisation) existing.customisation = msg.customisation;
            if (msg.selectedDish !== undefined) existing.selectedDish = msg.selectedDish;
          } else {
            this.members.push({
              id: conn.peer,
              name: cleanName,
              classId: msg.classId,
              isHost: false,
              customisation: msg.customisation,
              selectedDish: msg.selectedDish ?? null,
            });
          }
          this.broadcastLobbyState();
          this.callbacks.onLobbyUpdated();
        } else if (msg.type === 'select_dish') {
          const existing = this.members.find((m) => m.id === conn.peer);
          if (existing) {
            existing.selectedDish = msg.dish ?? null;
            this.broadcastLobbyState();
            this.callbacks.onLobbyUpdated();
          }
          this.callbacks.onMessage(conn.peer, msg);
        } else {
          this.callbacks.onMessage(conn.peer, msg);
        }
      });

      const handleDrop = () => {
        if (!this.hostConnections.has(conn.peer)) return;
        this.hostConnections.delete(conn.peer);
        this.hostFastConnections.delete(conn.peer);
        this.members = this.members.filter((m) => m.id !== conn.peer);
        this.broadcastLobbyState();
        this.callbacks.onPeerDisconnected(conn.peer);
        this.callbacks.onLobbyUpdated();
      };

      conn.on('close', handleDrop);
      conn.on('error', handleDrop);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      this.isConnecting = false;
      this.statusText = `P2P Error: ${err.type || err.message}`;
      this.callbacks.onLobbyUpdated();
    });
  }

  joinRoom(code: string, playerName: string, classId: ClassId, customisation?: ClassCustomisation): void {
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      this.statusText = 'Enter a valid 5-character room code.';
      this.callbacks.onLobbyUpdated();
      return;
    }

    this.leaveRoom(false);
    this.localName = playerName.trim() || 'MCAST Friend';
    this.localClassId = classId;
    this.localCustomisation = customisation;
    this.role = 'client';
    this.roomCode = cleanCode;
    this.isConnecting = true;
    this.statusText = `Connecting to room ${cleanCode}...`;
    this.callbacks.onLobbyUpdated();

    const peer = new Peer({ config: ICE_CONFIG });
    this.peer = peer;

    this.connectTimeoutId = window.setTimeout(() => {
      if (this.isConnecting && this.peer === peer) {
        this.leaveRoom(false);
        this.statusText = `Could not reach room ${cleanCode} (check code or NAT).`;
        this.callbacks.onLobbyUpdated();
      }
    }, 12000);

    peer.on('open', (id) => {
      if (this.peer !== peer) return;
      this.localPeerId = id;
      const conn = peer.connect(`${ROOM_PREFIX}${cleanCode}`, { reliable: true });
      this.clientConn = conn;
      const fastConn = peer.connect(`${ROOM_PREFIX}${cleanCode}`, { reliable: false });
      this.clientFastConn = fastConn;
      fastConn.on('data', (raw) => {
        const msg = raw as NetMessage;
        if (msg && typeof msg === 'object' && msg.type === 'world_snapshot') {
          this.callbacks.onMessage('host', msg);
        }
      });

      conn.on('open', () => {
        if (this.connectTimeoutId !== null) {
          clearTimeout(this.connectTimeoutId);
          this.connectTimeoutId = null;
        }
        this.isConnecting = false;
        this.statusText = `Connected to ${cleanCode}!`;
        this.sendToHost({
          type: 'hello',
          name: this.localName,
          classId: this.localClassId,
          customisation: this.localCustomisation,
          selectedDish: this.localSelectedDish,
        });
        this.callbacks.onLobbyUpdated();
      });

      conn.on('data', (raw) => {
        const msg = raw as NetMessage;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'lobby_state') {
          this.members = msg.members;
          this.hostDifficulty = msg.difficulty;
          this.hostSeed = msg.seed;
          this.hostMapId = msg.mapId ?? 'valletta';
          this.hostGameMode = msg.gameMode ?? 'standard_10m';
          this.hostNightMode = Boolean(msg.nightMode);
          this.hostMutators = Array.isArray(msg.mutators) ? [...msg.mutators] : [];
          this.callbacks.onLobbyUpdated();
        } else {
          this.callbacks.onMessage('host', msg);
        }
      });

      const handleDisconnect = () => {
        if (this.peer !== peer) return;
        this.leaveRoom(false);
        this.statusText = 'Disconnected from host.';
        this.callbacks.onHostDisconnected('Host closed the room.');
        this.callbacks.onLobbyUpdated();
      };

      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (this.connectTimeoutId !== null) {
        clearTimeout(this.connectTimeoutId);
        this.connectTimeoutId = null;
      }
      this.leaveRoom(false);
      this.statusText = `Join failed: ${err.type === 'peer-unavailable' ? 'Room not found' : err.message}`;
      this.callbacks.onLobbyUpdated();
    });
  }

  updateHostSettings(
    difficulty: DifficultyId,
    seed: string,
    mapId?: MapId,
    nightMode?: boolean,
    silentLobbyCb = false,
    mutators?: MutatorId[],
    gameMode?: GameModeId
  ): void {
    if (this.role !== 'host') return;
    this.hostDifficulty = difficulty;
    this.hostSeed = seed;
    if (mapId !== undefined) this.hostMapId = mapId;
    if (nightMode !== undefined) this.hostNightMode = nightMode;
    if (mutators !== undefined) this.hostMutators = [...mutators];
    if (gameMode !== undefined) this.hostGameMode = gameMode;
    this.broadcastLobbyState();
    if (!silentLobbyCb) this.callbacks.onLobbyUpdated();
  }

  updateLocalDish(dish: PreRunDishSelection | null): void {
    this.localSelectedDish = dish;
    if (this.role === 'host') {
      const me = this.members.find((m) => m.id === this.localPeerId);
      if (me) me.selectedDish = dish;
      this.broadcastLobbyState();
      this.callbacks.onLobbyUpdated();
    } else if (this.role === 'client' && this.clientConn?.open) {
      this.sendToHost({ type: 'select_dish', dish });
    }
  }

  clearAllMemberDishes(): void {
    this.localSelectedDish = null;
    for (const m of this.members) {
      m.selectedDish = null;
    }
    if (this.role === 'host') {
      this.broadcastLobbyState();
    }
  }

  updateLocalProfile(
    name: string,
    classId: ClassId,
    customisation?: ClassCustomisation,
    silentLobbyCb = false
  ): void {
    this.localName = name.trim() || 'Student';
    this.localClassId = classId;
    if (customisation !== undefined) this.localCustomisation = customisation;
    if (this.role === 'host') {
      const me = this.members.find((m) => m.id === this.localPeerId);
      if (me) {
        me.name = this.localName;
        me.classId = classId;
        if (customisation !== undefined) me.customisation = customisation;
      }
      this.broadcastLobbyState();
      if (!silentLobbyCb) this.callbacks.onLobbyUpdated();
    } else if (this.role === 'client' && this.clientConn?.open) {
      this.sendToHost({
        type: 'update_profile',
        name: this.localName,
        classId,
        customisation: this.localCustomisation,
        selectedDish: this.localSelectedDish,
      });
    }
  }

  broadcastLobbyState(): void {
    if (this.role !== 'host') return;
    this.broadcast({
      type: 'lobby_state',
      roomCode: this.roomCode,
      difficulty: this.hostDifficulty,
      seed: this.hostSeed,
      mapId: this.hostMapId,
      gameMode: this.hostGameMode,
      nightMode: this.hostNightMode,
      mutators: this.hostMutators,
      members: this.members,
    });
  }

  broadcast(msg: NetMessage): void {
    for (const conn of this.hostConnections.values()) {
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  broadcastFast(msg: NetMessage): void {
    for (const [peerId, relConn] of this.hostConnections.entries()) {
      const fast = this.hostFastConnections.get(peerId);
      if (fast?.open) {
        fast.send(msg);
      } else if (relConn.open) {
        relConn.send(msg);
      }
    }
  }

  sendTo(peerId: string, msg: NetMessage): void {
    const conn = this.hostConnections.get(peerId);
    if (conn?.open) {
      conn.send(msg);
    }
  }

  sendToHost(msg: NetMessage): void {
    if (this.clientConn?.open) {
      this.clientConn.send(msg);
    }
  }

  sendFastToHost(msg: NetMessage): void {
    if (this.clientFastConn?.open) {
      this.clientFastConn.send(msg);
    } else if (this.clientConn?.open) {
      this.clientConn.send(msg);
    }
  }

  leaveRoom(notify = true): void {
    if (this.connectTimeoutId !== null) {
      clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
    for (const conn of this.hostConnections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.hostConnections.clear();

    for (const conn of this.hostFastConnections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.hostFastConnections.clear();

    if (this.clientConn) {
      try {
        this.clientConn.close();
      } catch {
        // ignore
      }
      this.clientConn = null;
    }

    if (this.clientFastConn) {
      try {
        this.clientFastConn.close();
      } catch {
        // ignore
      }
      this.clientFastConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.role = 'solo';
    this.roomCode = '';
    this.isConnecting = false;
    this.members = [];
    this.statusText = '';
    if (notify) {
      this.callbacks.onLobbyUpdated();
    }
  }
}
