import { TigerChaseGame } from './game.js';
import { CHARACTERS } from './models.js';
import { sound } from './audio.js';
import {
  loadSave,
  writeSave,
  fetchOnlineLeaderboard,
  submitOnlineScore,
  MultiplayerClient,
} from './multiplayer.js';

// Register Service Worker for offline play
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const save = loadSave();
let currentMode = 'offline'; // offline | survival | online | friends
let lastSeed = Date.now();
let onlineRoomPeers = new Map();

// DOM elements
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const mainMenu = document.getElementById('main-menu');
const touchControls = document.getElementById('touch-controls');
const onlineRaceHud = document.getElementById('online-race-hud');

const hudScore = document.getElementById('hud-score');
const hudDist = document.getElementById('hud-dist');
const hudCoins = document.getElementById('hud-coins');
const tigerMeterFill = document.getElementById('tiger-meter-fill');
const powerupBadges = document.getElementById('powerup-badges');

const playerNameInput = document.getElementById('player-name');
playerNameInput.value = save.playerName || 'Adventurer';
playerNameInput.addEventListener('change', () => {
  save.playerName = playerNameInput.value.trim().slice(0, 20) || 'Adventurer';
  writeSave(save);
});

const game = new TigerChaseGame(canvas, {
  onHudUpdate: (data) => {
    hudScore.textContent = data.score;
    hudDist.textContent = `${data.distance}m`;
    hudCoins.textContent = data.coins;

    // Tiger proximity bar: 100% = safe far away, 0% = tiger right behind
    const pct = Math.max(5, Math.min(100, (data.tigerDistance / 6.4) * 100));
    tigerMeterFill.style.width = `${pct}%`;

    const badges = [];
    if (data.powerups.magnet > 0) badges.push(`<span class="pu-pill">🧲 ${Math.ceil(data.powerups.magnet)}s</span>`);
    if (data.powerups.shield) badges.push(`<span class="pu-pill">🛡 Shield</span>`);
    if (data.powerups.boost > 0) badges.push(`<span class="pu-pill">⚡ Boost ${Math.ceil(data.powerups.boost)}s</span>`);
    if (data.powerups.double > 0) badges.push(`<span class="pu-pill">✖2 Score ${Math.ceil(data.powerups.double)}s</span>`);
    powerupBadges.innerHTML = badges.join('');

    if (currentMode === 'online' || currentMode === 'friends') {
      mp.sendUpdate({
        distance: data.distance,
        score: data.score,
        lane: data.lane,
        y: data.y,
        isSliding: data.isSliding,
      });
      renderOnlineRaceHud(data.distance);
    }
  },
  onGameOver: async (result) => {
    hud.classList.add('hidden');
    document.getElementById('modal-gameover').classList.remove('hidden');
    document.getElementById('gameover-reason').textContent = result.reason;
    document.getElementById('go-score').textContent = result.score;
    document.getElementById('go-dist').textContent = `${result.distance}m`;
    document.getElementById('go-coins').textContent = result.coins;

    const isNewBest = result.score > save.bestScore;
    document.getElementById('new-best-banner').classList.toggle('hidden', !isNewBest);

    save.totalCoins += result.coins;
    if (result.score > save.bestScore) save.bestScore = result.score;
    if (result.distance > save.bestDistance) save.bestDistance = result.distance;

    save.localLeaderboard.push({
      playerName: save.playerName,
      score: result.score,
      distance: result.distance,
      coins: result.coins,
      mode: currentMode,
      createdAt: new Date().toISOString(),
    });
    save.localLeaderboard.sort((a, b) => b.score - a.score);
    save.localLeaderboard = save.localLeaderboard.slice(0, 20);
    writeSave(save);
    refreshMenuBadges();

    if (currentMode === 'online' || currentMode === 'friends') {
      mp.sendEliminated(result.distance, result.score);
    }

    if (navigator.onLine) {
      submitOnlineScore({
        playerName: save.playerName,
        score: result.score,
        distance: result.distance,
        coins: result.coins,
        character: save.selectedCharacter,
        mode: currentMode,
      });
    }
  },
});

// Apply initial settings
game.setCharacter(save.selectedCharacter);
game.setQuality(save.settings.quality);
sound.setVolumes(save.settings.sfx, save.settings.music);

function refreshMenuBadges() {
  document.getElementById('menu-coins').textContent = save.totalCoins;
  document.getElementById('menu-best').textContent = save.bestScore;
  document.getElementById('char-coins').textContent = save.totalCoins;
}
refreshMenuBadges();

// Check server connection status
fetch('/api/health')
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    const el = document.getElementById('connection-status');
    if (d && d.ok) {
      el.textContent = 'Online Connected';
      el.classList.add('online');
    }
  })
  .catch(() => {});

// Multiplayer client
const mp = new MultiplayerClient({
  onRoomUpdate: (room, myId) => {
    document.getElementById('lobby-error').textContent = '';
    document.getElementById('lobby-room-info').classList.remove('hidden');
    document.getElementById('lobby-room-code').textContent = room.id;

    const listEl = document.getElementById('lobby-players');
    listEl.innerHTML = room.players
      .map((p) => `<div class="lb-row"><span>${p.name} ${p.id === room.hostId ? '👑' : ''}</span><span>${p.character}</span></div>`)
      .join('');

    const isHost = room.hostId === myId;
    document.getElementById('btn-start-race').classList.toggle('hidden', !isHost);
    document.getElementById('lobby-wait-msg').classList.toggle('hidden', isHost);

    onlineRoomPeers.clear();
    room.players.forEach((p) => {
      if (p.id !== myId) onlineRoomPeers.set(p.id, p);
    });
  },
  onRaceStarted: (room, myId) => {
    onlineRoomPeers.clear();
    room.players.forEach((p) => {
      if (p.id !== myId) onlineRoomPeers.set(p.id, p);
    });
    document.getElementById('modal-lobby').classList.add('hidden');
    document.getElementById('go-standings').classList.add('hidden');
    startRun(currentMode, room.seed);
  },
  onPeerState: (state) => {
    onlineRoomPeers.set(state.id, state);
    game.updatePeer(state);
  },
  onRaceFinished: (standings) => {
    const el = document.getElementById('go-standings');
    el.classList.remove('hidden');
    el.innerHTML =
      '<strong>Race Standings</strong>' +
      standings
        .map((p, idx) => `<div class="lb-row"><span>#${idx + 1} ${p.name}</span><span>${Math.floor(p.distance)}m</span></div>`)
        .join('');
  },
  onError: (msg) => {
    document.getElementById('lobby-error').textContent = msg;
  },
});

function renderOnlineRaceHud(myDist) {
  const rows = [`<div class="lb-row"><span>You</span><span>${myDist}m</span></div>`];
  for (const p of onlineRoomPeers.values()) {
    rows.push(`<div class="lb-row"><span>${p.name}${p.alive === false ? ' 💀' : ''}</span><span>${Math.floor(p.distance || 0)}m</span></div>`);
  }
  onlineRaceHud.innerHTML = rows.join('');
}

function startRun(mode, seed = Date.now()) {
  currentMode = mode;
  lastSeed = seed;
  mainMenu.classList.add('hidden');
  document.getElementById('modal-gameover').classList.add('hidden');
  document.getElementById('modal-pause').classList.add('hidden');
  hud.classList.remove('hidden');
  touchControls.classList.toggle('hidden', !save.settings.touchButtons);
  onlineRaceHud.classList.toggle('hidden', mode !== 'online' && mode !== 'friends');
  game.startGame(seed);
}

// Menu Mode Buttons
document.getElementById('btn-play-offline').addEventListener('click', () => startRun('offline'));
document.getElementById('btn-play-survival').addEventListener('click', () => startRun('survival'));

document.getElementById('btn-play-online').addEventListener('click', () => {
  currentMode = 'online';
  mainMenu.classList.add('hidden');
  document.getElementById('modal-lobby').classList.remove('hidden');
  document.getElementById('lobby-title').textContent = 'Online Quick Match';
  document.getElementById('friends-join-box').classList.add('hidden');
  document.getElementById('lobby-room-info').classList.add('hidden');
  document.getElementById('lobby-error').textContent = '';
  mp.quickMatch(save.playerName, save.selectedCharacter);
});

document.getElementById('btn-friends-race').addEventListener('click', () => {
  currentMode = 'friends';
  mainMenu.classList.add('hidden');
  document.getElementById('modal-lobby').classList.remove('hidden');
  document.getElementById('lobby-title').textContent = 'Friends Race';
  document.getElementById('friends-join-box').classList.remove('hidden');
  document.getElementById('lobby-room-info').classList.add('hidden');
  document.getElementById('lobby-error').textContent = '';
});

document.getElementById('btn-create-room').addEventListener('click', () => {
  mp.createPrivateRoom(save.playerName, save.selectedCharacter);
});

document.getElementById('btn-join-room').addEventListener('click', () => {
  const code = document.getElementById('input-room-code').value.trim().toUpperCase();
  if (!code) return;
  mp.joinPrivateRoom(code, save.playerName, save.selectedCharacter);
});

document.getElementById('btn-start-race').addEventListener('click', () => {
  mp.startRace();
});

document.getElementById('btn-leave-lobby').addEventListener('click', () => {
  mp.leaveRoom();
  document.getElementById('modal-lobby').classList.add('hidden');
  mainMenu.classList.remove('hidden');
});

// Character Selection Modal
function renderCharacterList() {
  const container = document.getElementById('character-list');
  container.innerHTML = '';
  CHARACTERS.forEach((char) => {
    const unlocked = save.unlockedCharacters.includes(char.id);
    const selected = save.selectedCharacter === char.id;
    const card = document.createElement('div');
    card.className = `char-card ${selected ? 'selected' : ''}`;
    const hexColor = '#' + char.tunic.toString(16).padStart(6, '0');
    card.innerHTML = `
      <div class="char-swatch" style="background:${hexColor}"></div>
      <strong>${char.name}</strong>
      <small class="muted">${char.title}</small>
      <button class="btn ${selected ? 'btn-gold' : unlocked ? 'btn-emerald' : 'btn-amber'}">
        ${selected ? 'Selected' : unlocked ? 'Select' : `Unlock (${char.cost} 🪙)`}
      </button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      if (unlocked) {
        save.selectedCharacter = char.id;
        game.setCharacter(char.id);
        writeSave(save);
        renderCharacterList();
      } else if (save.totalCoins >= char.cost) {
        save.totalCoins -= char.cost;
        save.unlockedCharacters.push(char.id);
        save.selectedCharacter = char.id;
        game.setCharacter(char.id);
        writeSave(save);
        refreshMenuBadges();
        renderCharacterList();
      } else {
        alert(`Need ${char.cost - save.totalCoins} more coins to unlock ${char.name}!`);
      }
    });
    container.appendChild(card);
  });
}

document.getElementById('btn-characters').addEventListener('click', () => {
  renderCharacterList();
  document.getElementById('modal-characters').classList.remove('hidden');
});

// Settings Modal
const setSfx = document.getElementById('set-sfx');
const setMusic = document.getElementById('set-music');
const setQuality = document.getElementById('set-quality');
const setTouch = document.getElementById('set-touch');

document.getElementById('btn-settings').addEventListener('click', () => {
  setSfx.value = save.settings.sfx;
  setMusic.value = save.settings.music;
  setQuality.value = save.settings.quality;
  setTouch.checked = save.settings.touchButtons;
  document.getElementById('modal-settings').classList.remove('hidden');
});

[setSfx, setMusic, setQuality, setTouch].forEach((el) => {
  el.addEventListener('change', () => {
    save.settings.sfx = parseFloat(setSfx.value);
    save.settings.music = parseFloat(setMusic.value);
    save.settings.quality = setQuality.value;
    save.settings.touchButtons = setTouch.checked;
    sound.setVolumes(save.settings.sfx, save.settings.music);
    game.setQuality(save.settings.quality);
    writeSave(save);
  });
});

// Leaderboard Modal
async function showLeaderboard(type) {
  document.getElementById('tab-global').classList.toggle('active', type === 'global');
  document.getElementById('tab-local').classList.toggle('active', type === 'local');
  const listEl = document.getElementById('leaderboard-list');
  listEl.innerHTML = '<p class="muted">Loading...</p>';

  let rows = [];
  if (type === 'global') {
    const data = await fetchOnlineLeaderboard();
    rows = data.scores || [];
  } else {
    rows = save.localLeaderboard || [];
  }

  if (rows.length === 0) {
    listEl.innerHTML = '<p class="muted">No scores recorded yet. Start running!</p>';
    return;
  }

  listEl.innerHTML = rows
    .map(
      (r, idx) =>
        `<div class="lb-row"><span>#${idx + 1} ${r.playerName} (${r.mode || 'offline'})</span><strong>${r.score} pts · ${r.distance}m</strong></div>`
    )
    .join('');
}

document.getElementById('btn-leaderboard').addEventListener('click', () => {
  document.getElementById('modal-leaderboard').classList.remove('hidden');
  showLeaderboard('global');
});
document.getElementById('tab-global').addEventListener('click', () => showLeaderboard('global'));
document.getElementById('tab-local').addEventListener('click', () => showLeaderboard('local'));

// Close modal buttons
document.querySelectorAll('.close-modal').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close).classList.add('hidden');
  });
});

// Pause & Game Over Buttons
document.getElementById('btn-pause').addEventListener('click', () => {
  game.pause();
  document.getElementById('modal-pause').classList.remove('hidden');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  document.getElementById('modal-pause').classList.add('hidden');
  game.resume();
});
document.getElementById('btn-pause-restart').addEventListener('click', () => {
  startRun(currentMode);
});
document.getElementById('btn-pause-menu').addEventListener('click', () => {
  mp.leaveRoom();
  document.getElementById('modal-pause').classList.add('hidden');
  hud.classList.add('hidden');
  mainMenu.classList.remove('hidden');
  game.returnToMenu();
});

document.getElementById('btn-restart').addEventListener('click', () => {
  if (currentMode === 'online' || currentMode === 'friends') {
    document.getElementById('modal-gameover').classList.add('hidden');
    mainMenu.classList.remove('hidden');
    mp.leaveRoom();
    game.returnToMenu();
  } else {
    startRun(currentMode, Date.now());
  }
});
document.getElementById('btn-go-menu').addEventListener('click', () => {
  mp.leaveRoom();
  document.getElementById('modal-gameover').classList.add('hidden');
  mainMenu.classList.remove('hidden');
  game.returnToMenu();
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') game.moveLeft();
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') game.moveRight();
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
    if (game.state === 'playing') e.preventDefault();
    game.jump();
  } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') game.slide();
  else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (game.state === 'playing') {
      game.pause();
      document.getElementById('modal-pause').classList.remove('hidden');
    } else if (game.state === 'paused') {
      document.getElementById('modal-pause').classList.add('hidden');
      game.resume();
    }
  }
});

// Mobile Swipe Controls
let touchStartX = 0;
let touchStartY = 0;
canvas.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: true });

canvas.addEventListener('touchend', (e) => {
  if (game.state !== 'playing') return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  if (Math.abs(dx) < 25 && Math.abs(dy) < 25) return;

  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0) game.moveRight();
    else game.moveLeft();
  } else {
    if (dy < 0) game.jump();
    else game.slide();
  }
}, { passive: true });

// On-screen Touch Buttons
document.getElementById('touch-left').addEventListener('click', () => game.moveLeft());
document.getElementById('touch-right').addEventListener('click', () => game.moveRight());
document.getElementById('touch-jump').addEventListener('click', () => game.jump());
document.getElementById('touch-slide').addEventListener('click', () => game.slide());

// Mouse Controls (Drag/Swipe + Click)
let mouseDown = false;
let mouseHandled = false;
let mouseStartX = 0;
let mouseStartY = 0;

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  mouseDown = true;
  mouseHandled = false;
  mouseStartX = e.clientX;
  mouseStartY = e.clientY;
});

window.addEventListener('mousemove', (e) => {
  if (!mouseDown || mouseHandled || game.state !== 'playing') return;
  const dx = e.clientX - mouseStartX;
  const dy = e.clientY - mouseStartY;
  if (Math.abs(dx) < 26 && Math.abs(dy) < 26) return;

  mouseHandled = true;
  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 0) game.moveRight();
    else game.moveLeft();
  } else {
    if (dy < 0) game.jump();
    else game.slide();
  }
});

window.addEventListener('mouseup', (e) => {
  if (!mouseDown) return;
  mouseDown = false;
  if (!mouseHandled && e.button === 0 && game.state === 'playing') {
    const ratio = e.clientX / window.innerWidth;
    if (ratio < 0.33) game.moveLeft();
    else if (ratio > 0.67) game.moveRight();
    else game.jump();
  }
});

canvas.addEventListener('contextmenu', (e) => {
  if (game.state === 'playing') {
    e.preventDefault();
    game.slide();
  }
});
