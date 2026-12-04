import * as THREE from 'three';

export const CHARACTERS = [
  {
    id: 'aarav',
    name: 'Aarav',
    title: 'Tribal Runner',
    cost: 0,
    skin: 0xb97a52,
    tunic: 0x9b3b24,
    accent: 0xe3a83b,
    pants: 0x3b2d23,
  },
  {
    id: 'kavya',
    name: 'Kavya',
    title: 'Temple Scout',
    cost: 150,
    skin: 0xc2855c,
    tunic: 0x1e6b5e,
    accent: 0xf2c14e,
    pants: 0x2b2824,
  },
  {
    id: 'vikram',
    name: 'Vikram',
    title: 'Jungle Guardian',
    cost: 350,
    skin: 0x9c623e,
    tunic: 0x3f4f28,
    accent: 0xd96b27,
    pants: 0x221c18,
  },
];

function enableShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export function createPlayerModel(characterId = 'aarav') {
  const cfg = CHARACTERS.find((c) => c.id === characterId) || CHARACTERS[0];
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.65 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: cfg.tunic, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.45, metalness: 0.25 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: cfg.pants, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x181310, roughness: 0.9 });

  // Pelvis / Hips pivot (center of body, ~0.95m off ground)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.95;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.26), pantsMat);
  pelvis.add(hipMesh);

  // Waist sash
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.29), accentMat);
  sash.position.y = 0.08;
  pelvis.add(sash);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  pelvis.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.28), tunicMat);
  chest.position.y = 0.27;
  torso.add(chest);

  // Tribal necklace / chest strap
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.3), accentMat);
  strap.rotation.z = 0.38;
  strap.position.y = 0.27;
  torso.add(strap);

  // Neck & Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.58;
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 8), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), skinMat);
  head.position.y = 0.22;
  head.scale.set(0.92, 1.05, 0.95);
  headGroup.add(head);

  // Hair cap + tied back bun
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 0.23;
  hair.rotation.x = -0.15;
  headGroup.add(hair);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), hairMat);
  bun.position.set(0, 0.22, -0.18);
  headGroup.add(bun);

  // Tribal headband + feather
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.055, 14), accentMat);
  headband.position.y = 0.27;
  headGroup.add(headband);

  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 5), accentMat);
  feather.position.set(0.14, 0.36, -0.05);
  feather.rotation.z = -0.4;
  headGroup.add(feather);

  // Helper to build articulated limbs
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.48, 0);
    torso.add(shoulder);

    const armBand = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.08, 8), accentMat);
    armBand.position.y = -0.08;
    shoulder.add(armBand);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.28, 8), skinMat);
    upper.position.y = -0.14;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.26, 8), skinMat);
    lower.position.y = -0.13;
    elbow.add(lower);

    return { shoulder, elbow };
  }

  function makeLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, -0.06, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.42, 8), pantsMat);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.055, 0.42, 8), skinMat);
    shin.position.y = -0.21;
    knee.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), pantsMat);
    foot.position.set(0, -0.43, 0.05);
    knee.add(foot);

    return { hip, knee };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  enableShadows(root);

  return {
    root,
    pelvis,
    torso,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
}

export function animatePlayer(rig, state, dt, phase, bankAngle = 0) {
  const lerpRate = Math.min(1, dt * 16);

  if (state === 'slide') {
    rig.pelvis.position.y += (0.42 - rig.pelvis.position.y) * lerpRate;
    rig.pelvis.rotation.x += (-1.15 - rig.pelvis.rotation.x) * lerpRate;
    rig.torso.rotation.x += (0.25 - rig.torso.rotation.x) * lerpRate;
    rig.leftLeg.hip.rotation.x += (-0.35 - rig.leftLeg.hip.rotation.x) * lerpRate;
    rig.leftLeg.knee.rotation.x += (0.15 - rig.leftLeg.knee.rotation.x) * lerpRate;
    rig.rightLeg.hip.rotation.x += (0.45 - rig.rightLeg.hip.rotation.x) * lerpRate;
    rig.rightLeg.knee.rotation.x += (1.1 - rig.rightLeg.knee.rotation.x) * lerpRate;
    rig.leftArm.shoulder.rotation.x += (0.6 - rig.leftArm.shoulder.rotation.x) * lerpRate;
    rig.rightArm.shoulder.rotation.x += (-0.5 - rig.rightArm.shoulder.rotation.x) * lerpRate;
  } else if (state === 'jump') {
    rig.pelvis.position.y += (1.02 - rig.pelvis.position.y) * lerpRate;
    rig.pelvis.rotation.x += (0.12 - rig.pelvis.rotation.x) * lerpRate;
    rig.torso.rotation.x += (0.15 - rig.torso.rotation.x) * lerpRate;
    rig.leftLeg.hip.rotation.x += (-0.85 - rig.leftLeg.hip.rotation.x) * lerpRate;
    rig.leftLeg.knee.rotation.x += (1.25 - rig.leftLeg.knee.rotation.x) * lerpRate;
    rig.rightLeg.hip.rotation.x += (0.35 - rig.rightLeg.hip.rotation.x) * lerpRate;
    rig.rightLeg.knee.rotation.x += (0.75 - rig.rightLeg.knee.rotation.x) * lerpRate;
    rig.leftArm.shoulder.rotation.x += (-1.2 - rig.leftArm.shoulder.rotation.x) * lerpRate;
    rig.rightArm.shoulder.rotation.x += (-1.0 - rig.rightArm.shoulder.rotation.x) * lerpRate;
  } else if (state === 'idle') {
    const breath = Math.sin(phase * 0.4) * 0.03;
    rig.pelvis.position.y += (0.95 + breath - rig.pelvis.position.y) * lerpRate;
    rig.pelvis.rotation.x += (0 - rig.pelvis.rotation.x) * lerpRate;
    rig.torso.rotation.x += (0.05 - rig.torso.rotation.x) * lerpRate;
    rig.leftLeg.hip.rotation.x *= 0.85;
    rig.rightLeg.hip.rotation.x *= 0.85;
    rig.leftLeg.knee.rotation.x *= 0.85;
    rig.rightLeg.knee.rotation.x *= 0.85;
    rig.leftArm.shoulder.rotation.x *= 0.85;
    rig.rightArm.shoulder.rotation.x *= 0.85;
  } else {
    // Running cycle
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const bob = Math.abs(c) * 0.08;

    rig.pelvis.position.y += (0.93 + bob - rig.pelvis.position.y) * lerpRate;
    rig.pelvis.rotation.x += (0.08 - rig.pelvis.rotation.x) * lerpRate;
    rig.torso.rotation.x += (0.24 - rig.torso.rotation.x) * lerpRate;

    rig.leftLeg.hip.rotation.x = s * 0.95;
    rig.rightLeg.hip.rotation.x = -s * 0.95;
    rig.leftLeg.knee.rotation.x = Math.max(0.1, -c * 1.1 + 0.35);
    rig.rightLeg.knee.rotation.x = Math.max(0.1, c * 1.1 + 0.35);

    rig.leftArm.shoulder.rotation.x = -s * 0.85;
    rig.rightArm.shoulder.rotation.x = s * 0.85;
    rig.leftArm.elbow.rotation.x = -0.85;
    rig.rightArm.elbow.rotation.x = -0.85;
  }

  rig.root.rotation.z += (bankAngle - rig.root.rotation.z) * lerpRate;
}

export function createTigerModel(tigerFurTex) {
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({
    map: tigerFurTex,
    roughness: 0.72,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4ede2, roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x19130f, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff8800,
    emissiveIntensity: 0.9,
  });

  // Body group
  const body = new THREE.Group();
  body.position.y = 0.78;
  root.add(body);

  // Muscular torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 1.45), furMat);
  body.add(torso);

  // Chest ruff
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.58, 0.52), furMat);
  chest.position.set(0, -0.02, 0.48);
  body.add(chest);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 1.25), whiteMat);
  belly.position.set(0, -0.26, 0.02);
  body.add(belly);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.18, 0.82);
  body.add(headGroup);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), furMat);
  headGroup.add(skull);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), whiteMat);
  snout.position.set(0, -0.08, 0.28);
  headGroup.add(snout);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), darkMat);
  nose.position.set(0, -0.02, 0.4);
  headGroup.add(nose);

  // Glowing fierce amber eyes
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
    eye.position.set(side * 0.14, 0.07, 0.22);
    headGroup.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 4), furMat);
    ear.position.set(side * 0.18, 0.25, -0.04);
    ear.rotation.z = -side * 0.25;
    headGroup.add(ear);
  });

  // Articulated legs
  function makePawLeg(x, z) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.15, z);
    body.add(hip);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.36, 8), furMat);
    upper.position.y = -0.18;
    hip.add(upper);

    const knee = new THREE.Group();
    knee.position.y = -0.34;
    hip.add(knee);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.34, 8), furMat);
    lower.position.y = -0.17;
    knee.add(lower);

    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.22), whiteMat);
    paw.position.set(0, -0.34, 0.04);
    knee.add(paw);

    return { hip, knee };
  }

  const frontLeft = makePawLeg(-0.24, 0.55);
  const frontRight = makePawLeg(0.24, 0.55);
  const backLeft = makePawLeg(-0.24, -0.55);
  const backRight = makePawLeg(0.24, -0.55);

  // Articulated tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.14, -0.72);
  body.add(tailPivot);

  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.9, 7), furMat);
  tailMesh.rotation.x = -Math.PI * 0.36;
  tailMesh.position.set(0, 0.12, -0.38);
  tailPivot.add(tailMesh);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 7), darkMat);
  tailTip.position.set(0, 0.3, -0.75);
  tailPivot.add(tailTip);

  enableShadows(root);

  return {
    root,
    body,
    headGroup,
    frontLeft,
    frontRight,
    backLeft,
    backRight,
    tailPivot,
  };
}

export function animateTiger(rig, dt, phase, isLunging = false) {
  const f = Math.sin(phase);
  const b = Math.sin(phase + Math.PI * 0.85);
  const bounce = Math.abs(Math.cos(phase)) * 0.12;

  rig.body.position.y = 0.76 + bounce;
  rig.body.rotation.x = Math.cos(phase) * 0.14 + (isLunging ? -0.22 : 0);
  rig.headGroup.rotation.x = -rig.body.rotation.x * 0.6;

  rig.frontLeft.hip.rotation.x = f * 0.95;
  rig.frontRight.hip.rotation.x = Math.sin(phase + 0.35) * 0.95;
  rig.backLeft.hip.rotation.x = b * 0.95;
  rig.backRight.hip.rotation.x = Math.sin(phase + Math.PI * 0.85 + 0.35) * 0.95;

  rig.frontLeft.knee.rotation.x = Math.max(0, -f * 0.8);
  rig.frontRight.knee.rotation.x = Math.max(0, -Math.sin(phase + 0.35) * 0.8);
  rig.backLeft.knee.rotation.x = Math.max(0, b * 0.7);
  rig.backRight.knee.rotation.x = Math.max(0, Math.sin(phase + Math.PI * 0.85 + 0.35) * 0.7);

  rig.tailPivot.rotation.y = Math.sin(phase * 0.7) * 0.35;
  rig.tailPivot.rotation.x = Math.cos(phase) * 0.18;
}
