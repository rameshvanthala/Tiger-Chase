const STORAGE_KEY = 'tiger_chase_save_v1';

const DEFAULT_SAVE = {
  playerName: 'Adventurer',
  totalCoins: 0,
  bestScore: 0,
  bestDistance: 0,
  unlockedCharacters: ['aarav'],
  selectedCharacter: 'aarav',
  localLeaderboard: [],
  settings: {
    sfx: 0.75,
    music: 0.45,
    quality: 'medium',
    touchButtons: true,
  },
};

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchOnlineLeaderboard() {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } catch {
    return { source: 'offline', scores: [] };
  }
}

export async function submitOnlineScore(entry) {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export class MultiplayerClient {
  constructor(handlers) {
    this.handlers = handlers;
    this.socket = null;
    this.room = null;
    this.lastEmit = 0;
  }

  connect() {
    if (this.socket) return true;
    if (typeof window.io !== 'function') {
      this.handlers.onError('Offline mode: server connection unavailable.');
      return false;
    }

    this.socket = window.io();

    this.socket.on('connect_error', () => {
      this.handlers.onError('Unable to reach multiplayer server.');
    });

    this.socket.on('room_update', (room) => {
      this.room = room;
      this.handlers.onRoomUpdate(room, this.socket.id);
    });

    this.socket.on('room_error', ({ message }) => {
      this.handlers.onError(message);
    });

    this.socket.on('race_started', (room) => {
      this.room = room;
      this.handlers.onRaceStarted(room, this.socket.id);
    });

    this.socket.on('peer_state', (state) => {
      this.handlers.onPeerState(state);
    });

    this.socket.on('race_finished', ({ standings }) => {
      this.handlers.onRaceFinished(standings);
    });

    return true;
  }

  quickMatch(playerName, character) {
    if (!this.connect()) return;
    this.socket.emit('quick_match', { playerName, character });
  }

  createPrivateRoom(playerName, character) {
    if (!this.connect()) return;
    this.socket.emit('create_private_room', { playerName, character });
  }

  joinPrivateRoom(roomCode, playerName, character) {
    if (!this.connect()) return;
    this.socket.emit('join_private_room', { roomCode, playerName, character });
  }

  startRace() {
    if (this.socket) this.socket.emit('start_race');
  }

  sendUpdate(state) {
    if (!this.socket || !this.room) return;
    const now = performance.now();
    if (now - this.lastEmit < 75) return; // ~13 Hz network sync
    this.lastEmit = now;
    this.socket.emit('player_update', state);
  }

  sendEliminated(distance, score) {
    if (this.socket && this.room) {
      this.socket.emit('player_eliminated', { distance, score });
    }
  }

  leaveRoom() {
    if (this.socket) {
      this.socket.emit('leave_room');
      this.room = null;
    }
  }
}
