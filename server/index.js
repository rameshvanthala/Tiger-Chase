require('dotenv').config();
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const Score = require('./models/Score');

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tiger_chase';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

app.use(cors());
app.use(express.json());

// Serve Three.js locally so offline caching works without external CDNs
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build')));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Fallback local JSON leaderboard when MongoDB is not running
const DATA_DIR = path.join(__dirname, 'data');
const FALLBACK_FILE = path.join(DATA_DIR, 'leaderboard.json');
let mongoConnected = false;

function readFallbackScores() {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) return [];
    const raw = fs.readFileSync(FALLBACK_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeFallbackScores(scores) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(scores, null, 2));
  } catch (err) {
    console.error('Failed writing fallback leaderboard:', err.message);
  }
}

async function connectDB() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 2500 });
    mongoConnected = true;
    console.log('Connected to MongoDB');
  } catch (err) {
    mongoConnected = false;
    console.log('MongoDB not available, using local JSON leaderboard fallback:', err.message);
  }
}

// REST API
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    mongoConnected,
    activeRooms: rooms.size,
  });
});

app.get('/api/leaderboard', async (req, res) => {
  try {
    if (mongoConnected) {
      const scores = await Score.find().sort({ score: -1 }).limit(25).lean();
      return res.json({ source: 'mongodb', scores });
    }
    const scores = readFallbackScores()
      .sort((a, b) => b.score - a.score)
      .slice(0, 25);
    return res.json({ source: 'local', scores });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load leaderboard' });
  }
});

app.post('/api/leaderboard', async (req, res) => {
  try {
    const { playerName, score, distance, coins, character, mode } = req.body || {};
    const cleanName = String(playerName || 'Adventurer').trim().slice(0, 24) || 'Adventurer';
    const entry = {
      playerName: cleanName,
      score: Math.max(0, Math.floor(Number(score) || 0)),
      distance: Math.max(0, Math.floor(Number(distance) || 0)),
      coins: Math.max(0, Math.floor(Number(coins) || 0)),
      character: String(character || 'aarav').slice(0, 24),
      mode: ['offline', 'online', 'friends', 'survival'].includes(mode) ? mode : 'online',
      createdAt: new Date().toISOString(),
    };

    if (mongoConnected) {
      const saved = await Score.create(entry);
      return res.status(201).json({ saved });
    }

    const list = readFallbackScores();
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    writeFallbackScores(list.slice(0, 100));
    return res.status(201).json({ saved: entry });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save score' });
  }
});

// Socket.IO Multiplayer & Friends Race
const rooms = new Map();
let quickMatchRoomId = null;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room) {
  return {
    id: room.id,
    isPrivate: room.isPrivate,
    status: room.status,
    hostId: room.hostId,
    seed: room.seed,
    players: Array.from(room.players.values()),
  };
}

function leaveCurrentRoom(socket) {
  const roomId = socket.data.roomId;
  if (!roomId || !rooms.has(roomId)) return;
  const room = rooms.get(roomId);
  room.players.delete(socket.id);
  socket.leave(roomId);
  socket.data.roomId = null;

  if (quickMatchRoomId === roomId && room.players.size === 0) {
    quickMatchRoomId = null;
  }

  if (room.players.size === 0) {
    rooms.delete(roomId);
    return;
  }

  if (room.hostId === socket.id) {
    room.hostId = room.players.keys().next().value;
  }
  io.to(roomId).emit('room_update', serializeRoom(room));
}

io.on('connection', (socket) => {
  socket.on('quick_match', ({ playerName, character }) => {
    leaveCurrentRoom(socket);

    let room = quickMatchRoomId ? rooms.get(quickMatchRoomId) : null;
    if (!room || room.status !== 'waiting' || room.players.size >= 4) {
      const id = 'QM-' + generateRoomCode();
      room = {
        id,
        isPrivate: false,
        status: 'waiting',
        hostId: socket.id,
        seed: Math.floor(Math.random() * 1000000),
        players: new Map(),
      };
      rooms.set(id, room);
      quickMatchRoomId = id;
    }

    const player = {
      id: socket.id,
      name: String(playerName || 'Runner').trim().slice(0, 18) || 'Runner',
      character: String(character || 'aarav'),
      distance: 0,
      score: 0,
      lane: 0,
      y: 0,
      alive: true,
    };

    room.players.set(socket.id, player);
    socket.join(room.id);
    socket.data.roomId = room.id;

    io.to(room.id).emit('room_update', serializeRoom(room));
  });

  socket.on('create_private_room', ({ playerName, character }) => {
    leaveCurrentRoom(socket);
    const id = generateRoomCode();
    const room = {
      id,
      isPrivate: true,
      status: 'waiting',
      hostId: socket.id,
      seed: Math.floor(Math.random() * 1000000),
      players: new Map(),
    };
    room.players.set(socket.id, {
      id: socket.id,
      name: String(playerName || 'Host').trim().slice(0, 18) || 'Host',
      character: String(character || 'aarav'),
      distance: 0,
      score: 0,
      lane: 0,
      y: 0,
      alive: true,
    });
    rooms.set(id, room);
    socket.join(id);
    socket.data.roomId = id;
    socket.emit('room_update', serializeRoom(room));
  });

  socket.on('join_private_room', ({ roomCode, playerName, character }) => {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room_error', { message: 'Room not found. Check the code and try again.' });
      return;
    }
    if (room.status !== 'waiting') {
      socket.emit('room_error', { message: 'Race already in progress in that room.' });
      return;
    }
    if (room.players.size >= 4) {
      socket.emit('room_error', { message: 'Room is full (max 4 players).' });
      return;
    }

    leaveCurrentRoom(socket);
    room.players.set(socket.id, {
      id: socket.id,
      name: String(playerName || 'Friend').trim().slice(0, 18) || 'Friend',
      character: String(character || 'aarav'),
      distance: 0,
      score: 0,
      lane: 0,
      y: 0,
      alive: true,
    });
    socket.join(code);
    socket.data.roomId = code;
    io.to(code).emit('room_update', serializeRoom(room));
  });

  socket.on('start_race', () => {
    const roomId = socket.data.roomId;
    const room = rooms.get(roomId);
    if (!room || room.hostId !== socket.id) return;

    room.status = 'racing';
    room.seed = Math.floor(Math.random() * 1000000);
    for (const p of room.players.values()) {
      p.distance = 0;
      p.score = 0;
      p.alive = true;
    }
    if (quickMatchRoomId === roomId) quickMatchRoomId = null;

    io.to(roomId).emit('race_started', serializeRoom(room));
  });

  socket.on('player_update', (state) => {
    const roomId = socket.data.roomId;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;

    player.distance = Number(state.distance) || 0;
    player.score = Number(state.score) || 0;
    player.lane = Number(state.lane) || 0;
    player.y = Number(state.y) || 0;
    player.isSliding = Boolean(state.isSliding);

    socket.to(roomId).emit('peer_state', {
      id: socket.id,
      name: player.name,
      character: player.character,
      distance: player.distance,
      score: player.score,
      lane: player.lane,
      y: player.y,
      isSliding: player.isSliding,
      alive: player.alive,
    });
  });

  socket.on('player_eliminated', ({ distance, score }) => {
    const roomId = socket.data.roomId;
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(socket.id);
    if (!player) return;

    player.alive = false;
    player.distance = Number(distance) || player.distance;
    player.score = Number(score) || player.score;

    io.to(roomId).emit('room_update', serializeRoom(room));

    const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
    if (alivePlayers.length <= 1 && room.players.size > 1) {
      room.status = 'finished';
      const standings = Array.from(room.players.values()).sort((a, b) => b.distance - a.distance);
      io.to(roomId).emit('race_finished', { standings });
    }
  });

  socket.on('leave_room', () => {
    leaveCurrentRoom(socket);
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom(socket);
  });
});

connectDB().finally(() => {
  server.listen(PORT, () => {
    console.log(`Tiger Chase 3D server running at http://localhost:${PORT}`);
  });
});
