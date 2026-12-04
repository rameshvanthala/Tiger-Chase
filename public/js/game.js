import * as THREE from 'three';
import { createTextures } from './textures.js';
import { createPlayerModel, animatePlayer, createTigerModel, animateTiger } from './models.js';
import { EnvironmentManager, LANES } from './environment.js';
import { sound } from './audio.js';

export class TigerChaseGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b3322);
    this.scene.fog = new THREE.FogExp2(0x1d3624, 0.022);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 130);

    // Lighting: warm golden-hour jungle sunlight + lush hemisphere ambient
    this.hemiLight = new THREE.HemisphereLight(0xcbe8b4, 0x24301c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfb0, 1.9);
    this.sunLight.position.set(14, 24, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.textures = createTextures();
    this.quality = 'medium';
    this.env = new EnvironmentManager(this.scene, this.textures, this.quality);

    // Player & Tiger rigs
    this.characterId = 'aarav';
    this.playerRig = createPlayerModel(this.characterId);
    this.playerRig.root.rotation.y = Math.PI; // Face -Z (forward down the track)
    this.scene.add(this.playerRig.root);

    this.tigerRig = createTigerModel(this.textures.tigerFur);
    this.tigerRig.root.rotation.y = Math.PI; // Face -Z chasing the player
    this.scene.add(this.tigerRig.root);

    // Shield visual aura
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, wireframe: true, transparent: true, opacity: 0.45 })
    );
    this.shieldMesh.position.y = 1.05;
    this.shieldMesh.visible = false;
    this.playerRig.root.add(this.shieldMesh);

    // Multiplayer peer avatars
    this.peers = new Map();

    // State
    this.state = 'menu'; // menu | playing | paused | gameover
    this.resetRunState();
    this.env.reset(101);

    this.lastTime = performance.now();
    this.stepTimer = 0;

    window.addEventListener('resize', () => this.onResize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setQuality(quality) {
    this.quality = quality;
    this.env.quality = quality;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.setPixelRatio(quality === 'high' ? Math.min(window.devicePixelRatio, 2) : quality === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : 1);
  }

  setCharacter(characterId) {
    if (this.characterId === characterId) return;
    this.characterId = characterId;
    this.scene.remove(this.playerRig.root);
    this.playerRig = createPlayerModel(characterId);
    this.playerRig.root.rotation.y = Math.PI;
    this.playerRig.root.add(this.shieldMesh);
    this.scene.add(this.playerRig.root);
  }

  resetRunState() {
    this.laneIndex = 1; // 0: left, 1: center, 2: right
    this.playerX = 0;
    this.playerY = 0;
    this.playerZ = 0;
    this.velY = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.stumbleTimer = 0;

    this.baseSpeed = 14.5;
    this.speed = this.baseSpeed;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;

    // Tiger AI state
    this.tigerDistance = 4.6; // meters behind player
    this.tigerX = 0;
    this.tigerRoared = false;

    // Power-ups
    this.powerups = {
      magnet: 0,
      shield: false,
      boost: 0,
      double: 0,
    };

    this.runPhase = 0;
    this.tigerPhase = 0;
    this.cameraShake = 0;

    this.playerRig.root.position.set(0, 0, 0);
    this.tigerRig.root.position.set(0, 0, this.tigerDistance);
    this.shieldMesh.visible = false;
  }

  startGame(seed = Date.now()) {
    sound.init();
    this.clearPeers();
    this.resetRunState();
    this.env.reset(seed);
    this.state = 'playing';
    sound.playTigerRoar();
  }

  pause() {
    if (this.state === 'playing') {
      this.state = 'paused';
    }
  }

  resume() {
    if (this.state === 'paused') {
      this.state = 'playing';
      this.lastTime = performance.now();
    }
  }

  returnToMenu() {
    this.clearPeers();
    this.resetRunState();
    this.env.reset(101);
    this.state = 'menu';
  }

  moveLeft() {
    if (this.state !== 'playing') return;
    if (this.laneIndex > 0) this.laneIndex--;
  }

  moveRight() {
    if (this.state !== 'playing') return;
    if (this.laneIndex < 2) this.laneIndex++;
  }

  jump() {
    if (this.state !== 'playing') return;
    if (this.isGrounded) {
      this.velY = 12.2;
      this.isGrounded = false;
      this.slideTimer = 0;
      sound.playJump();
    }
  }

  slide() {
    if (this.state !== 'playing') return;
    if (!this.isGrounded) {
      // Fast-fall into slide
      this.velY = -18;
    }
    this.slideTimer = 0.72;
    sound.playSlide();
  }

  updatePeer(peerState) {
    if (!peerState || !peerState.id) return;
    let peer = this.peers.get(peerState.id);
    if (!peer) {
      const rig = createPlayerModel(peerState.character || 'kavya');
      rig.root.rotation.y = Math.PI;
      rig.root.traverse((c) => {
        if (c.isMesh) {
          c.material = c.material.clone();
          c.material.transparent = true;
          c.material.opacity = 0.78;
        }
      });
      this.scene.add(rig.root);
      peer = { rig, state: peerState, phase: 0 };
      this.peers.set(peerState.id, peer);
    }
    peer.state = peerState;
  }

  clearPeers() {
    for (const p of this.peers.values()) {
      this.scene.remove(p.rig.root);
    }
    this.peers.clear();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else if (this.state === 'menu') {
      this.updateMenuPreview(dt, now * 0.001);
    } else if (this.state === 'gameover') {
      this.updateGameOver(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }

  updateMenuPreview(dt, t) {
    this.runPhase += dt * 7;
    this.tigerPhase += dt * 9;
    animatePlayer(this.playerRig, 'idle', dt, this.runPhase);
    animateTiger(this.tigerRig, dt, this.tigerPhase, false);

    this.playerRig.root.position.set(0, 0, 0);
    this.tigerRig.root.position.set(0.6, 0, 4.2);

    this.camera.position.set(Math.sin(t * 0.35) * 2.2, 2.8, 7.6);
    this.camera.lookAt(0, 1.3, -4);
  }

  updateGameOver(dt) {
    this.tigerPhase += dt * 10;
    animateTiger(this.tigerRig, dt, this.tigerPhase, true);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.5);
    this.updateCamera(dt);
  }

  updatePlaying(dt) {
    // Progressive speed increase
    const targetBaseSpeed = Math.min(30, 14.5 + this.distance * 0.015);
    let activeSpeed = targetBaseSpeed;
    if (this.powerups.boost > 0) {
      activeSpeed *= 1.45;
      this.powerups.boost -= dt;
    }
    if (this.stumbleTimer > 0) {
      activeSpeed *= 0.62;
      this.stumbleTimer -= dt;
    }
    this.speed += (activeSpeed - this.speed) * Math.min(1, dt * 6);

    // Move forward (-Z)
    const dz = this.speed * dt;
    this.playerZ -= dz;
    this.distance += dz;

    const mult = this.powerups.double > 0 ? 2 : 1;
    this.score += dz * 2.5 * mult;

    if (this.powerups.magnet > 0) this.powerups.magnet -= dt;
    if (this.powerups.double > 0) this.powerups.double -= dt;

    // Lane X interpolation
    const targetX = LANES[this.laneIndex];
    const dx = targetX - this.playerX;
    this.playerX += dx * Math.min(1, dt * 14);
    const bankAngle = -dx * 0.08;

    // Vertical physics (Jump / Gravity)
    if (!this.isGrounded) {
      this.velY -= 32 * dt;
      this.playerY += this.velY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.velY = 0;
        this.isGrounded = true;
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer -= dt;
    }

    // Update player transform & animation
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    const animState = !this.isGrounded ? 'jump' : this.slideTimer > 0 ? 'slide' : 'run';
    this.runPhase += dt * (this.speed * 0.72);
    animatePlayer(this.playerRig, animState, dt, this.runPhase, bankAngle);

    this.shieldMesh.visible = this.powerups.shield;
    if (this.powerups.shield) this.shieldMesh.rotation.y += dt * 2;

    // Footstep sound
    if (this.isGrounded && this.slideTimer <= 0) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        sound.playStep();
        this.stepTimer = Math.max(0.16, 3.2 / this.speed);
      }
    }

    // Tiger AI: closes in when stumbling, falls back when running cleanly
    if (this.stumbleTimer > 0) {
      this.tigerDistance -= dt * 2.1;
    } else if (this.powerups.boost > 0) {
      this.tigerDistance = Math.min(8.5, this.tigerDistance + dt * 2.5);
    } else {
      this.tigerDistance = Math.min(6.4, this.tigerDistance + dt * 0.28);
    }

    if (this.tigerDistance < 2.2 && !this.tigerRoared) {
      sound.playTigerRoar();
      this.tigerRoared = true;
    } else if (this.tigerDistance > 3.5) {
      this.tigerRoared = false;
    }

    if (this.tigerDistance <= 0.65) {
      this.triggerGameOver('Caught by the Bengal Tiger!');
      return;
    }

    this.tigerX += (this.playerX - this.tigerX) * Math.min(1, dt * 6);
    this.tigerPhase += dt * (this.speed * 0.78);
    this.tigerRig.root.position.set(this.tigerX, 0, this.playerZ + this.tigerDistance);
    animateTiger(this.tigerRig, dt, this.tigerPhase, this.tigerDistance < 2.3);

    // Environment & Collisions
    this.env.update(this.playerZ, dt);
    this.checkCollisions(dt);

    // Update sunlight & shadow box to follow player
    this.sunLight.position.set(this.playerX + 14, 24, this.playerZ + 12);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ - 10);

    // Update multiplayer peer avatars
    for (const peer of this.peers.values()) {
      const s = peer.state;
      if (!s.alive) {
        peer.rig.root.visible = false;
        continue;
      }
      peer.rig.root.visible = true;
      const px = LANES[(s.lane ?? 0) + 1] ?? 0;
      peer.rig.root.position.set(px, s.y || 0, -s.distance);
      peer.phase += dt * 11;
      animatePlayer(peer.rig, s.isSliding ? 'slide' : s.y > 0.15 ? 'jump' : 'run', dt, peer.phase);
    }

    // Update camera
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2);
    this.updateCamera(dt);

    // Emit HUD update
    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coins: this.coins,
      tigerDistance: this.tigerDistance,
      powerups: { ...this.powerups },
      lane: this.laneIndex - 1,
      y: this.playerY,
      isSliding: this.slideTimer > 0,
    });
  }

  updateCamera(dt) {
    const shake = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.25 : 0;
    const dangerShake = this.tigerDistance < 2.4 && this.state === 'playing' ? (Math.random() - 0.5) * 0.05 : 0;

    const targetCamX = this.playerX * 0.55 + shake + dangerShake;
    const targetCamY = 3.25 + this.playerY * 0.45 + shake;
    const targetCamZ = this.playerZ + 6.4;

    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 10);
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 10);
    this.camera.position.z = targetCamZ;

    this.camera.lookAt(this.playerX * 0.45, 1.35 + this.playerY * 0.4, this.playerZ - 7.5);
  }

  checkCollisions(dt) {
    const magnetRange = this.powerups.magnet > 0 ? 5.2 : 1.05;

    for (const seg of this.env.segments) {
      if (seg.zStart < this.playerZ - 12 || seg.zEnd > this.playerZ + 8) continue;

      // Coins
      for (const c of seg.coins) {
        if (c.collected) continue;
        const dx = c.mesh.position.x - this.playerX;
        const dy = c.mesh.position.y - (this.playerY + 0.9);
        const dz = c.mesh.position.z - this.playerZ;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (this.powerups.magnet > 0 && distSq < magnetRange * magnetRange) {
          c.mesh.position.x -= dx * Math.min(1, dt * 12);
          c.mesh.position.y -= dy * Math.min(1, dt * 12);
          c.mesh.position.z -= dz * Math.min(1, dt * 12);
        }

        if (distSq < 1.1) {
          c.collected = true;
          c.mesh.visible = false;
          const gain = this.powerups.double > 0 ? 2 : 1;
          this.coins += gain;
          this.score += 15 * gain;
          sound.playCoin();
        }
      }

      // Power-ups
      for (const p of seg.powerups) {
        if (p.collected) continue;
        const dx = p.x - this.playerX;
        const dy = p.y - (this.playerY + 0.9);
        const dz = p.z - this.playerZ;
        if (dx * dx + dy * dy + dz * dz < 1.35) {
          p.collected = true;
          p.mesh.visible = false;
          this.activatePowerUp(p.type);
        }
      }

      // Obstacles
      for (const obs of seg.obstacles) {
        if (obs.hit) continue;
        if (Math.abs(this.playerZ - obs.z) > obs.halfZ) continue;

        if (obs.lane !== 'all' && Math.abs(this.playerX - LANES[obs.lane]) > 0.95) continue;

        let collided = false;
        if (obs.type === 'low' && this.playerY < 0.85) collided = true;
        if (obs.type === 'high' && this.slideTimer <= 0 && this.playerY < 1.4) collided = true;
        if (obs.type === 'tall') collided = true;
        if (obs.type === 'gap' && this.playerY < 0.35) collided = true;

        if (collided) {
          obs.hit = true;
          if (this.powerups.boost > 0) {
            // Invulnerable during speed boost
            continue;
          }
          if (this.powerups.shield) {
            this.powerups.shield = false;
            this.cameraShake = 0.7;
            sound.playStumble();
            continue;
          }
          if (!obs.fatal) {
            // Stumble: tiger closes in!
            this.stumbleTimer = 0.75;
            this.tigerDistance -= 2.0;
            this.cameraShake = 0.65;
            sound.playStumble();
            if (this.tigerDistance <= 0.65) {
              this.triggerGameOver('You stumbled and the Tiger caught you!');
              return;
            }
          } else {
            const reason =
              obs.type === 'gap'
                ? 'You fell off the broken temple bridge!'
                : 'You crashed and the Bengal Tiger caught you!';
            this.triggerGameOver(reason);
            return;
          }
        }
      }
    }
  }

  activatePowerUp(type) {
    sound.playPowerUp();
    if (type === 'magnet') this.powerups.magnet = 9;
    if (type === 'shield') this.powerups.shield = true;
    if (type === 'boost') this.powerups.boost = 5.5;
    if (type === 'double') this.powerups.double = 10;
  }

  triggerGameOver(reason) {
    this.state = 'gameover';
    this.cameraShake = 1.1;
    this.tigerDistance = 1.0;
    this.tigerRig.root.position.set(this.playerX, 0, this.playerZ + 1.0);
    sound.playTigerRoar();

    this.callbacks.onGameOver({
      reason,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coins: this.coins,
    });
  }
}
