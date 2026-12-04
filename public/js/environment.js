import * as THREE from 'three';

export const SEGMENT_LENGTH = 24;
export const LANE_WIDTH = 2.4;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH];

export class EnvironmentManager {
  constructor(scene, textures, quality = 'medium') {
    this.scene = scene;
    this.textures = textures;
    this.quality = quality;
    this.segments = [];
    this.nextZ = 0;
    this.seed = 12345;
    this.segmentCount = 0;

    // Shared materials for performance
    this.mats = {
      stone: new THREE.MeshStandardMaterial({ map: textures.stonePath, roughness: 0.88 }),
      temple: new THREE.MeshStandardMaterial({ map: textures.templeStone, roughness: 0.8 }),
      wood: new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.85 }),
      bark: new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 }),
      foliage: new THREE.MeshStandardMaterial({ map: textures.foliage, roughness: 0.85 }),
      water: new THREE.MeshStandardMaterial({
        map: textures.water,
        roughness: 0.25,
        metalness: 0.15,
        transparent: true,
        opacity: 0.88,
      }),
      waterfall: new THREE.MeshStandardMaterial({
        map: textures.water,
        color: 0xb8f2ff,
        transparent: true,
        opacity: 0.72,
        emissive: 0x226677,
        emissiveIntensity: 0.35,
      }),
      coin: new THREE.MeshStandardMaterial({
        color: 0xffd147,
        emissive: 0x8c5a00,
        emissiveIntensity: 0.35,
        metalness: 0.85,
        roughness: 0.22,
      }),
      rock: new THREE.MeshStandardMaterial({ color: 0x52524c, roughness: 0.95 }),
      fire: new THREE.MeshBasicMaterial({ color: 0xff9b26 }),
      vine: new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.9 }),
      cliff: new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.95 }),
    };

    // Shared geometries
    this.geos = {
      coin: new THREE.CylinderGeometry(0.36, 0.36, 0.09, 14),
      rock: new THREE.DodecahedronGeometry(0.72, 0),
      powerOrb: new THREE.OctahedronGeometry(0.42, 0),
    };
  }

  setSeed(seed) {
    this.seed = (seed >>> 0) || 12345;
  }

  rand() {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  reset(seed = Date.now()) {
    for (const seg of this.segments) {
      this.scene.remove(seg.group);
    }
    this.segments = [];
    this.nextZ = 0;
    this.segmentCount = 0;
    this.setSeed(seed);

    const visibleSegments = this.quality === 'low' ? 6 : 8;
    for (let i = 0; i < visibleSegments; i++) {
      this.spawnSegment(i < 2);
    }
  }

  update(playerZ, dt) {
    // Scroll water texture
    this.textures.water.offset.y -= dt * 0.9;

    // Recycle passed segments behind camera
    while (this.segments.length > 0 && this.segments[0].zEnd > playerZ + 18) {
      const old = this.segments.shift();
      this.scene.remove(old.group);
      this.spawnSegment(false);
    }

    // Animate coins, powerups, and torch flames
    const t = performance.now() * 0.003;
    for (const seg of this.segments) {
      for (const c of seg.coins) {
        if (!c.collected) {
          c.mesh.rotation.y += dt * 3.2;
          c.mesh.position.y = c.baseY + Math.sin(t + c.z) * 0.1;
        }
      }
      for (const p of seg.powerups) {
        if (!p.collected) {
          p.mesh.rotation.y += dt * 2.5;
          p.mesh.rotation.x += dt * 1.5;
        }
      }
      for (const f of seg.flames) {
        const s = 0.85 + Math.sin(t * 5 + f.phase) * 0.22;
        f.mesh.scale.set(s, s * 1.2, s);
      }
    }
  }

  spawnSegment(isSafeIntro) {
    const zStart = this.nextZ;
    const zEnd = zStart - SEGMENT_LENGTH;
    const zCenter = zStart - SEGMENT_LENGTH / 2;
    this.nextZ = zEnd;
    this.segmentCount++;

    const group = new THREE.Group();
    const obstacles = [];
    const coins = [];
    const powerups = [];
    const flames = [];

    // Decide segment theme
    const isBridge = !isSafeIntro && this.segmentCount % 5 === 0;
    const hasWaterfall = !isSafeIntro && this.segmentCount % 4 === 2;

    if (isBridge) {
      this.buildBrokenBridgeSegment(group, zStart, obstacles, coins);
    } else {
      this.buildStoneTempleSegment(group, zStart, zCenter, isSafeIntro, obstacles, coins, powerups, flames);
    }

    // Add dense jungle scenery on both sides
    this.addJungleScenery(group, zStart, hasWaterfall);

    this.scene.add(group);
    this.segments.push({
      group,
      zStart,
      zEnd,
      obstacles,
      coins,
      powerups,
      flames,
    });
  }

  buildStoneTempleSegment(group, zStart, zCenter, isSafeIntro, obstacles, coins, powerups, flames) {
    // Main carved stone pathway
    const floor = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.2, SEGMENT_LENGTH), this.mats.stone);
    floor.position.set(0, -0.6, zCenter);
    floor.receiveShadow = true;
    group.add(floor);

    // Raised stone side curbs
    [-4.55, 4.55].forEach((cx) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, SEGMENT_LENGTH), this.mats.temple);
      curb.position.set(cx, 0.25, zCenter);
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
    });

    // Ancient Indian temple pillars & occasional arch
    for (let i = 0; i < 2; i++) {
      const pz = zStart - 6 - i * 12;
      [-4.6, 4.6].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.9), this.mats.temple);
        pillar.position.set(px, 2.6, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        group.add(pillar);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 1.25), this.mats.temple);
        cap.position.set(px, 5.3, pz);
        group.add(cap);
      });

      // Torch brazier on first pillar pair
      if (i === 0 && this.quality !== 'low') {
        const side = this.segmentCount % 2 === 0 ? -4.0 : 4.0;
        const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.45, 8), this.mats.rock);
        brazier.position.set(side, 2.2, pz);
        group.add(brazier);

        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 6), this.mats.fire);
        flame.position.set(side, 2.6, pz);
        group.add(flame);
        flames.push({ mesh: flame, phase: this.rand() * 6 });
      }
    }

    // Overhead temple arch + hanging roots every 3 segments
    if (this.segmentCount % 3 === 1) {
      const az = zStart - 12;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.1, 1.2), this.mats.temple);
      lintel.position.set(0, 5.8, az);
      lintel.castShadow = true;
      group.add(lintel);

      // Stepped Gopuram spire top
      const spire1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.1, 1.0), this.mats.temple);
      spire1.position.set(0, 6.8, az);
      group.add(spire1);
      const spire2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 0.9), this.mats.temple);
      spire2.position.set(0, 7.8, az);
      group.add(spire2);

      // Hanging jungle roots/vines
      for (let v = -3; v <= 3; v += 1.5) {
        const len = 1.1 + this.rand() * 1.4;
        const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, len, 5), this.mats.vine);
        vine.position.set(v + (this.rand() - 0.5) * 0.4, 5.2 - len / 2, az + 0.4);
        group.add(vine);
      }
    }

    if (isSafeIntro) {
      this.addCoinLine(group, 0, zStart - 6, 4, 2.5, 0.7, coins);
      return;
    }

    // Obstacles & Collectibles
    const zSlots = [zStart - 7, zStart - 17];
    zSlots.forEach((oz, slotIdx) => {
      const roll = this.rand();
      const laneIdx = Math.floor(this.rand() * 3);
      const lx = LANES[laneIdx];

      if (roll < 0.28) {
        // Low rock (Jump over)
        const rock = new THREE.Mesh(this.geos.rock, this.mats.rock);
        rock.position.set(lx, 0.55, oz);
        rock.scale.set(1.2, 0.85, 0.95);
        rock.castShadow = true;
        group.add(rock);
        obstacles.push({ type: 'low', lane: laneIdx, z: oz, halfZ: 0.75, fatal: true });
        this.addCoinArc(group, laneIdx, oz, coins);
      } else if (roll < 0.54) {
        // High wooden temple barrier (Slide under)
        const barGroup = new THREE.Group();
        barGroup.position.set(lx, 0, oz);
        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 0.18), this.mats.wood);
        postL.position.set(-0.95, 1.15, 0);
        const postR = postL.clone();
        postR.position.x = 0.95;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.85, 0.35), this.mats.wood);
        beam.position.set(0, 1.65, 0);
        beam.castShadow = true;
        barGroup.add(postL, postR, beam);
        group.add(barGroup);
        obstacles.push({ type: 'high', lane: laneIdx, z: oz, halfZ: 0.5, fatal: true });
        this.addCoinLine(group, laneIdx, oz + 2, 3, 2.0, 0.45, coins);
      } else if (roll < 0.78) {
        // Tall temple pillar (Dodge left/right)
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.4, 1.35), this.mats.temple);
        pillar.position.set(lx, 1.7, oz);
        pillar.castShadow = true;
        group.add(pillar);
        obstacles.push({ type: 'tall', lane: laneIdx, z: oz, halfZ: 0.85, fatal: true });

        const altLane = (laneIdx + 1) % 3;
        this.addCoinLine(group, altLane, oz + 2.5, 3, 2.2, 0.7, coins);
      } else {
        // Minor stumble root (slows player & brings tiger closer)
        const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.0, 7), this.mats.bark);
        rootMesh.rotation.z = Math.PI / 2;
        rootMesh.position.set(lx, 0.2, oz);
        rootMesh.castShadow = true;
        group.add(rootMesh);
        obstacles.push({ type: 'low', lane: laneIdx, z: oz, halfZ: 0.55, fatal: false });
      }

      // Chance to spawn power-up in a free lane
      if (slotIdx === 1 && this.rand() < 0.28) {
        const pLane = (laneIdx + 2) % 3;
        this.addPowerUp(group, pLane, oz - 2, powerups);
      }
    });
  }

  buildBrokenBridgeSegment(group, zStart, obstacles, coins) {
    // River flowing below the bridge
    const river = new THREE.Mesh(new THREE.PlaneGeometry(42, SEGMENT_LENGTH), this.mats.water);
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -3.2, zStart - SEGMENT_LENGTH / 2);
    group.add(river);

    // Bridge first half (0 to 9m)
    const part1 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.45, 9), this.mats.wood);
    part1.position.set(0, -0.22, zStart - 4.5);
    part1.receiveShadow = true;
    group.add(part1);

    // Gap from -9 to -14.2 (5.2m gap to jump over!)
    const gapZ = zStart - 11.6;
    obstacles.push({ type: 'gap', lane: 'all', z: gapZ, halfZ: 2.1, fatal: true });

    // Bridge second half (-14.2 to -24m)
    const part2 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.45, 9.8), this.mats.wood);
    part2.position.set(0, -0.22, zStart - 19.1);
    part2.receiveShadow = true;
    group.add(part2);

    // Side ropes / wooden posts
    [-3.7, 3.7].forEach((rx) => {
      [2, 7.5, 16, 22].forEach((dz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.4, 6), this.mats.bark);
        post.position.set(rx, 0.65, zStart - dz);
        group.add(post);
      });
    });

    // Coin arc guiding the jump over the broken bridge!
    this.addCoinArc(group, 1, gapZ, coins);
  }

  addJungleScenery(group, zStart, hasWaterfall) {
    // Ground flanks
    [-16, 16].forEach((gx) => {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(23, SEGMENT_LENGTH), this.mats.foliage);
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(gx, -0.35, zStart - SEGMENT_LENGTH / 2);
      ground.receiveShadow = true;
      group.add(ground);
    });

    const treeCount = this.quality === 'low' ? 3 : 5;
    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (7.2 + this.rand() * 8.5);
      const tz = zStart - this.rand() * SEGMENT_LENGTH;
      const height = 5.5 + this.rand() * 4.5;

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.55, height, 7),
        this.mats.bark
      );
      trunk.position.set(tx, height / 2 - 0.4, tz);
      trunk.castShadow = this.quality === 'high';
      group.add(trunk);

      const canopy = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.2 + this.rand() * 1.4, 0),
        this.mats.foliage
      );
      canopy.position.set(tx, height + 0.5, tz);
      canopy.scale.y = 0.72;
      group.add(canopy);
    }

    // Cliff + Waterfall on right or left side
    if (hasWaterfall) {
      const side = this.segmentCount % 8 === 2 ? -1 : 1;
      const cx = side * 14.5;
      const cz = zStart - SEGMENT_LENGTH / 2;

      const cliff = new THREE.Mesh(new THREE.BoxGeometry(6, 14, 10), this.mats.cliff);
      cliff.position.set(cx + side * 2.5, 5, cz);
      group.add(cliff);

      const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 12), this.mats.waterfall);
      fall.position.set(cx - side * 0.6, 4.5, cz);
      fall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(fall);
    }
  }

  addCoinLine(group, laneIdx, zStart, count, spacing, y, coins) {
    const x = LANES[laneIdx];
    for (let i = 0; i < count; i++) {
      const cz = zStart - i * spacing;
      const mesh = new THREE.Mesh(this.geos.coin, this.mats.coin);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, cz);
      group.add(mesh);
      coins.push({ mesh, x, baseY: y, z: cz, collected: false });
    }
  }

  addCoinArc(group, laneIdx, centerZ, coins) {
    const x = LANES[laneIdx];
    const offsets = [-2.4, -1.2, 0, 1.2, 2.4];
    offsets.forEach((dz, i) => {
      const norm = (i - 2) / 2;
      const y = 0.8 + (1 - norm * norm) * 1.75;
      const mesh = new THREE.Mesh(this.geos.coin, this.mats.coin);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, centerZ + dz);
      group.add(mesh);
      coins.push({ mesh, x, baseY: y, z: centerZ + dz, collected: false });
    });
  }

  addPowerUp(group, laneIdx, z, powerups) {
    const types = ['magnet', 'shield', 'boost', 'double'];
    const type = types[Math.floor(this.rand() * types.length)];
    const colors = {
      magnet: 0x38bdf8,
      shield: 0x4ade80,
      boost: 0xf97316,
      double: 0xc084fc,
    };

    const mat = new THREE.MeshStandardMaterial({
      color: colors[type],
      emissive: colors[type],
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(this.geos.powerOrb, mat);
    const x = LANES[laneIdx];
    mesh.position.set(x, 1.15, z);
    group.add(mesh);
    powerups.push({ mesh, type, x, y: 1.15, z, collected: false });
  }
}
