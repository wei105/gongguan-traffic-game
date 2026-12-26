import * as THREE from 'three';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new THREE.SphereGeometry(0.5, 10, 8);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const WHEEL_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
WHEEL_CYL.rotateZ(Math.PI / 2);

const CAR_COLORS = [0xf8fafc, 0xfacc15, 0xdc2626, 0x2563eb, 0x0d9488, 0x64748b, 0xea580c, 0x1e293b];
const SCOOTER_COLORS = [0x38bdf8, 0xe2e8f0, 0xe11d48, 0x7c3aed, 0x475569, 0xfacc15];
const SHIRT_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0xdb2777, 0x7c3aed, 0xf8fafc, 0x0f766e];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x3f3f46, 0x1e3a5f, 0x57534e];
const HAIR_COLORS = [0x18181b, 0x27272a, 0x451a03, 0x3f2e21];
const MASK_COLORS = [0xf8fafc, 0xbae6fd, 0x1e293b];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makePart(geo, mat, sx, sy, sz, x = 0, y = 0, z = 0, castShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

/**
 * Reusable Detailed Stylized Low-Poly Humanoid Builder (Pedestrians & Scooter/Bike Riders)
 * Proportions: ~1.72m tall when standing; articulated shoulders, elbows, hips, knees!
 */
function buildStylizedHuman({
  isSeated = false,
  helmetType = 'none', // 'none' | 'half' | 'full'
  helmetColor = 0xf8fafc,
  shirtColor = null,
  isDelivery = false,
  brandColor = 0xff2e93
} = {}) {
  const human = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6c39c, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor ?? (isDelivery ? brandColor : pick(SHIRT_COLORS)),
    roughness: 0.78
  });
  const jacketTrimMat = new THREE.MeshStandardMaterial({
    color: isDelivery ? 0xffffff : 0x1e293b,
    roughness: 0.7
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pick(PANTS_COLORS), roughness: 0.84 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  const hipY = isSeated ? 0.80 : 0.86;

  // --- Torso (tapered waisted upper chest + lower waist + collar/vest detail) ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, hipY, 0);
  if (isSeated) torsoGroup.rotation.x = 0.14; // Slight natural riding lean forward
  human.add(torsoGroup);

  // Pelvis / Waist
  torsoGroup.add(makePart(UNIT_CYL, pantsMat, 0.30, 0.14, 0.21, 0, 0.04, 0));
  // Lower torso (tapered waist)
  torsoGroup.add(makePart(UNIT_CYL, shirtMat, 0.31, 0.24, 0.21, 0, 0.22, 0));
  // Upper chest / shoulders (slightly broader)
  torsoGroup.add(makePart(UNIT_BOX, shirtMat, 0.39, 0.28, 0.23, 0, 0.43, 0));
  // Delivery reflective vest stripe or jacket lapel
  if (isDelivery) {
    torsoGroup.add(makePart(UNIT_BOX, jacketTrimMat, 0.41, 0.06, 0.25, 0, 0.38, 0, false));
    torsoGroup.add(makePart(UNIT_BOX, jacketTrimMat, 0.08, 0.28, 0.24, 0, 0.43, 0, false));
  } else if (Math.random() < 0.5) {
    torsoGroup.add(makePart(UNIT_BOX, jacketTrimMat, 0.12, 0.26, 0.24, 0, 0.42, 0.01, false));
  }

  // --- Neck & Rounded Head + Facial Details (Eyes / Medical Mask) + Hair / Helmet ---
  torsoGroup.add(makePart(UNIT_CYL, skinMat, 0.10, 0.10, 0.10, 0, 0.60, 0));

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.75, 0.01);
  torsoGroup.add(headGroup);

  headGroup.add(makePart(UNIT_SPHERE, skinMat, 0.25, 0.27, 0.25, 0, 0, 0));

  // Eyes (+Z is face forward)
  headGroup.add(makePart(UNIT_SPHERE, eyeMat, 0.032, 0.032, 0.025, -0.052, 0.02, 0.115, false));
  headGroup.add(makePart(UNIT_SPHERE, eyeMat, 0.032, 0.032, 0.025, 0.052, 0.02, 0.115, false));

  // Taiwanese medical face mask (口罩 ~45% of pedestrians & riders)
  if (Math.random() < 0.48 && helmetType !== 'full') {
    const maskMat = new THREE.MeshStandardMaterial({ color: pick(MASK_COLORS), roughness: 0.8 });
    headGroup.add(makePart(UNIT_BOX, maskMat, 0.16, 0.085, 0.06, 0, -0.045, 0.105, false));
  }

  if (helmetType === 'half' || helmetType === 'full') {
    const helmMat = new THREE.MeshStandardMaterial({
      color: helmetColor,
      roughness: 0.26,
      metalness: 0.2
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.6,
      transparent: true,
      opacity: 0.82
    });
    // Outer shell
    headGroup.add(makePart(UNIT_SPHERE, helmMat, 0.30, 0.28, 0.31, 0, 0.035, -0.01));
    // Tinted helmet visor (安全帽面罩)
    headGroup.add(makePart(UNIT_BOX, visorMat, 0.22, 0.10, 0.08, 0, 0.015, 0.125, false));
    if (helmetType === 'full') {
      // Full-face chin bar (全罩下巴護具)
      headGroup.add(makePart(UNIT_BOX, helmMat, 0.24, 0.09, 0.12, 0, -0.075, 0.105));
    }
  } else {
    // Diverse Low-Poly Hair Styles (短髮 / 捲髮 / 馬尾)
    const hairMat = new THREE.MeshStandardMaterial({ color: pick(HAIR_COLORS), roughness: 0.85 });
    const hairStyle = Math.floor(Math.random() * 3);
    headGroup.add(makePart(UNIT_SPHERE, hairMat, 0.265, 0.19, 0.265, 0, 0.065, -0.015));
    headGroup.add(makePart(UNIT_BOX, hairMat, 0.24, 0.14, 0.10, 0, 0.01, -0.10));
    if (hairStyle === 1) {
      // Ponytail (馬尾)
      headGroup.add(makePart(UNIT_SPHERE, hairMat, 0.11, 0.16, 0.11, 0, 0.01, -0.17));
    } else if (hairStyle === 2) {
      // Casual baseball cap
      const capMat = new THREE.MeshStandardMaterial({ color: pick(SHIRT_COLORS), roughness: 0.75 });
      headGroup.add(makePart(UNIT_SPHERE, capMat, 0.275, 0.14, 0.275, 0, 0.085, 0));
      headGroup.add(makePart(UNIT_BOX, capMat, 0.19, 0.03, 0.14, 0, 0.07, 0.14));
    }
  }

  // --- Articulated Arms (Upper Arm + Forearm + Hand) ---
  const makeArm = (side) => {
    const sx = side * 0.24;
    const upperPivot = new THREE.Group();
    upperPivot.position.set(sx, 0.52, 0);
    torsoGroup.add(upperPivot);

    upperPivot.add(makePart(UNIT_CYL, shirtMat, 0.10, 0.27, 0.10, 0, -0.12, 0));

    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -0.25, 0);
    upperPivot.add(lowerPivot);

    lowerPivot.add(makePart(UNIT_CYL, skinMat, 0.082, 0.25, 0.082, 0, -0.12, 0));
    lowerPivot.add(makePart(UNIT_SPHERE, skinMat, 0.085, 0.085, 0.085, 0, -0.25, 0, false));

    if (isSeated) {
      // Reach forward to handlebars!
      upperPivot.rotation.x = -0.82;
      lowerPivot.rotation.x = -0.35;
    }

    return { upperPivot, lowerPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // --- Articulated Legs (Thigh + Calf + Shoe) ---
  const makeLeg = (side) => {
    const sx = side * 0.105;
    const thighPivot = new THREE.Group();
    thighPivot.position.set(sx, hipY, 0);
    human.add(thighPivot);

    thighPivot.add(makePart(UNIT_CYL, pantsMat, 0.13, 0.42, 0.13, 0, -0.20, 0));

    const calfPivot = new THREE.Group();
    calfPivot.position.set(0, -0.40, 0);
    thighPivot.add(calfPivot);

    calfPivot.add(makePart(UNIT_CYL, pantsMat, 0.105, 0.40, 0.105, 0, -0.19, 0));
    calfPivot.add(makePart(UNIT_BOX, shoeMat, 0.115, 0.09, 0.22, 0, -0.41, 0.045));

    if (isSeated) {
      thighPivot.rotation.x = -1.15;
      calfPivot.rotation.x = 1.12;
    }

    return { thighPivot, calfPivot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // --- Everyday Accessories for Pedestrians (後背包 / 手提袋 / 公事包) ---
  if (!isSeated) {
    const accRoll = Math.random();
    if (accRoll < 0.42) {
      // Backpack (後背包)
      const bagMat = new THREE.MeshStandardMaterial({ color: pick([0x1e293b, 0x334155, 0x0369a1, 0x991b1b]), roughness: 0.8 });
      torsoGroup.add(makePart(UNIT_BOX, bagMat, 0.30, 0.38, 0.16, 0, 0.34, -0.18));
    } else if (accRoll < 0.72) {
      // Briefcase / Tote bag held in right hand (公事包 / 手提袋)
      const isBriefcase = Math.random() < 0.5;
      const bagMat = new THREE.MeshStandardMaterial({
        color: isBriefcase ? 0x3f2e21 : pick([0xfef08a, 0x38bdf8, 0xf472b6]),
        roughness: 0.72
      });
      const bag = makePart(
        UNIT_BOX,
        bagMat,
        isBriefcase ? 0.08 : 0.12,
        isBriefcase ? 0.24 : 0.28,
        isBriefcase ? 0.34 : 0.26,
        0.04,
        -0.36,
        0
      );
      rightArm.lowerPivot.add(bag);
    }
  }

  return {
    group: human,
    limbs: { leftArm, rightArm, leftLeg, rightLeg }
  };
}

/**
 * Attach selection highlight box + police individual command badge above an entity
 */
function attachInteractiveDecorators(root, w, h, d) {
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.25, h + 0.25, d + 0.25));
  const highlightMat = new THREE.LineBasicMaterial({ color: 0xfde047 });
  const highlightBox = new THREE.LineSegments(edges, highlightMat);
  highlightBox.position.y = h / 2 + 0.05;
  highlightBox.visible = false;
  root.add(highlightBox);

  const cmdBadgeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const cmdBadge = new THREE.Mesh(UNIT_BOX, cmdBadgeMat);
  cmdBadge.scale.set(0.55, 0.55, 0.55);
  cmdBadge.position.set(0, h + 0.65, 0);
  cmdBadge.visible = false;
  root.add(cmdBadge);

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitbox = new THREE.Mesh(UNIT_BOX, hitMat);
  hitbox.scale.set(Math.max(w + 0.35, 1.1), h + 0.4, Math.max(d + 0.35, 1.2));
  hitbox.position.y = h / 2;
  root.add(hitbox);

  return { highlightBox, cmdBadge, cmdBadgeMat, hitbox };
}

function createLightSuite(bodyGroup, halfW, frontZ, rearZ, lampY, singleFront = false) {
  const headMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
  const hazardMat = new THREE.MeshBasicMaterial({ color: 0x422006 });

  if (singleFront) {
    bodyGroup.add(makePart(UNIT_BOX, headMat, 0.24, 0.18, 0.08, 0, lampY + 0.2, frontZ + 0.03, false));
    bodyGroup.add(makePart(UNIT_BOX, brakeMat, 0.24, 0.15, 0.08, 0, lampY + 0.08, rearZ - 0.03, false));
    bodyGroup.add(makePart(UNIT_BOX, hazardMat, 0.12, 0.1, 0.08, -halfW, lampY + 0.08, rearZ - 0.02, false));
    bodyGroup.add(makePart(UNIT_BOX, hazardMat, 0.12, 0.1, 0.08, halfW, lampY + 0.08, rearZ - 0.02, false));
  } else {
    bodyGroup.add(makePart(UNIT_BOX, headMat, 0.34, 0.19, 0.08, -halfW * 0.68, lampY, frontZ + 0.03, false));
    bodyGroup.add(makePart(UNIT_BOX, headMat, 0.34, 0.19, 0.08, halfW * 0.68, lampY, frontZ + 0.03, false));
    bodyGroup.add(makePart(UNIT_BOX, brakeMat, 0.36, 0.19, 0.08, -halfW * 0.68, lampY, rearZ - 0.03, false));
    bodyGroup.add(makePart(UNIT_BOX, brakeMat, 0.36, 0.19, 0.08, halfW * 0.68, lampY, rearZ - 0.03, false));

    for (const sx of [-1, 1]) {
      bodyGroup.add(makePart(UNIT_BOX, hazardMat, 0.14, 0.15, 0.1, sx * (halfW - 0.05), lampY, frontZ + 0.02, false));
      bodyGroup.add(makePart(UNIT_BOX, hazardMat, 0.14, 0.15, 0.1, sx * (halfW - 0.05), lampY, rearZ - 0.02, false));
    }
  }

  const beamGeo = new THREE.PlaneGeometry(halfW * 2.4, 5.5);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.18,
    depthWrite: false
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 0.06, frontZ + 2.8);
  beamMesh.visible = false;
  bodyGroup.add(beamMesh);

  return { headMat, brakeMat, hazardMat, beamMesh };
}

/**
 * Factory: Create Detailed Low-Poly Vehicles ('car', 'bus', 'scooter', 'delivery', 'bike')
 */
export function createVehicleEntity(type) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x162c47, roughness: 0.15, metalness: 0.55 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 });

  let dims = { w: 1.9, h: 1.55, length: 4.1 };
  let lights = null;
  let riderLimbs = null;

  const addWheel = (wx, wy, wz, diam, width) => {
    root.add(makePart(WHEEL_CYL, tireMat, width, diam, diam, wx, wy, wz));
    root.add(makePart(WHEEL_CYL, rimMat, width + 0.02, diam * 0.52, diam * 0.52, wx, wy, wz, false));
  };

  if (type === 'car') {
    dims = { w: 1.92, h: 1.55, length: 4.15 };
    const paintColor = pick(CAR_COLORS);
    const bodyMat = new THREE.MeshStandardMaterial({ color: paintColor, roughness: 0.36, metalness: 0.32 });

    // Sculpted lower body + bumpers
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 1.9, 0.62, 4.08, 0, 0.58, 0));
    bodyGroup.add(makePart(UNIT_BOX, bumperMat, 1.94, 0.22, 0.16, 0, 0.36, 2.04));
    bodyGroup.add(makePart(UNIT_BOX, bumperMat, 1.94, 0.22, 0.16, 0, 0.36, -2.04));
    // Cabin + tinted glass + side mirrors
    bodyGroup.add(makePart(UNIT_BOX, glassMat, 1.66, 0.56, 2.18, 0, 1.14, -0.18));
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 1.60, 0.11, 2.02, 0, 1.45, -0.18));
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 0.16, 0.10, 0.12, -1.0, 0.94, 0.55, false));
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 0.16, 0.10, 0.12, 1.0, 0.94, 0.55, false));

    if (paintColor === 0xfacc15) {
      const taxiMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      bodyGroup.add(makePart(UNIT_BOX, taxiMat, 0.55, 0.22, 0.26, 0, 1.61, -0.1, false));
    }
    for (const [wx, wz] of [[-0.90, 1.28], [0.90, 1.28], [-0.90, -1.28], [0.90, -1.28]]) {
      addWheel(wx, 0.30, wz, 0.60, 0.24);
    }
    lights = createLightSuite(bodyGroup, 0.92, 2.05, -2.05, 0.62, false);
  } else if (type === 'bus') {
    dims = { w: 2.55, h: 3.15, length: 9.8 };
    const isGreenBus = Math.random() < 0.6;
    const lowerMat = new THREE.MeshStandardMaterial({
      color: isGreenBus ? 0x16a34a : 0xea580c,
      roughness: 0.42,
      metalness: 0.22
    });
    const upperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 });

    bodyGroup.add(makePart(UNIT_BOX, lowerMat, 2.52, 1.15, 9.7, 0, 0.95, 0));
    bodyGroup.add(makePart(UNIT_BOX, upperMat, 2.52, 1.45, 9.7, 0, 2.22, 0));
    bodyGroup.add(makePart(UNIT_BOX, glassMat, 2.56, 0.88, 8.8, 0, 2.05, 0.12));
    bodyGroup.add(makePart(UNIT_BOX, lowerMat, 2.05, 0.24, 5.2, 0, 3.04, -0.4));

    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    bodyGroup.add(makePart(UNIT_BOX, ledMat, 1.55, 0.28, 0.08, 0, 2.72, 4.86, false));

    for (const wz of [3.1, -1.6, -3.2]) {
      addWheel(-1.20, 0.42, wz, 0.84, 0.30);
      addWheel(1.20, 0.42, wz, 0.84, 0.30);
    }
    lights = createLightSuite(bodyGroup, 1.22, 4.85, -4.85, 0.72, false);
  } else if (type === 'scooter' || type === 'delivery') {
    const isDelivery = type === 'delivery';
    dims = { w: 0.82, h: 1.66, length: 1.94 };
    const isPink = Math.random() < 0.52;
    const brandColor = isPink ? 0xff2e93 : 0x06c167;
    const bodyColor = isDelivery ? (Math.random() < 0.4 ? brandColor : 0xf1f5f9) : pick(SCOOTER_COLORS);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.38, metalness: 0.25 });

    // Scooter body, floorboards, front fairing & handlebars
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 0.46, 0.34, 1.38, 0, 0.46, -0.1));
    bodyGroup.add(makePart(UNIT_BOX, bodyMat, 0.46, 0.72, 0.28, 0, 0.78, 0.52));
    const scooterBar = makePart(UNIT_CYL, bumperMat, 0.06, 0.76, 0.06, 0, 1.06, 0.46);
    scooterBar.rotation.z = Math.PI / 2;
    bodyGroup.add(scooterBar);
    // Seat cushion
    bodyGroup.add(makePart(UNIT_BOX, bumperMat, 0.40, 0.14, 0.68, 0, 0.68, -0.22));

    addWheel(0, 0.22, 0.62, 0.44, 0.16);
    addWheel(0, 0.22, -0.62, 0.44, 0.18);

    // Detailed Low-Poly Helmeted Rider
    const rider = buildStylizedHuman({
      isSeated: true,
      helmetType: Math.random() < 0.55 ? 'half' : 'full',
      helmetColor: isDelivery ? brandColor : pick([0xf8fafc, 0x1e293b, 0x38bdf8, 0xfacc15]),
      isDelivery,
      brandColor
    });
    rider.group.position.set(0, -0.02, -0.08);
    bodyGroup.add(rider.group);
    riderLimbs = rider.limbs;

    // Signature Pink/Green Delivery Insulated Thermal Box on Rear Rack
    if (isDelivery) {
      const boxMat = new THREE.MeshStandardMaterial({ color: brandColor, roughness: 0.52 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      bodyGroup.add(makePart(UNIT_BOX, boxMat, 0.58, 0.56, 0.56, 0, 1.04, -0.64));
      bodyGroup.add(makePart(UNIT_BOX, stripeMat, 0.60, 0.09, 0.58, 0, 1.18, -0.64, false));
    }

    lights = createLightSuite(bodyGroup, 0.34, 0.68, -0.84, 0.72, true);
  } else if (type === 'bike') {
    dims = { w: 0.66, h: 1.64, length: 1.74 };
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.4 });
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.4 });

    bodyGroup.add(makePart(UNIT_BOX, frameMat, 0.10, 0.42, 1.14, 0, 0.58, 0));
    const bikeBar = makePart(UNIT_CYL, basketMat, 0.05, 0.64, 0.05, 0, 1.04, 0.48);
    bikeBar.rotation.z = Math.PI / 2;
    bodyGroup.add(bikeBar);
    bodyGroup.add(makePart(UNIT_BOX, basketMat, 0.34, 0.25, 0.28, 0, 0.88, 0.62));

    addWheel(0, 0.27, 0.58, 0.54, 0.09);
    addWheel(0, 0.27, -0.58, 0.54, 0.09);

    const cyclist = buildStylizedHuman({
      isSeated: true,
      helmetType: Math.random() < 0.25 ? 'half' : 'none',
      helmetColor: 0xf8fafc
    });
    cyclist.group.position.set(0, 0.04, -0.10);
    bodyGroup.add(cyclist.group);
    riderLimbs = cyclist.limbs;

    lights = createLightSuite(bodyGroup, 0.26, 0.76, -0.78, 0.68, true);
  }

  const decorators = attachInteractiveDecorators(root, dims.w, dims.h, dims.length);

  return {
    mesh: root,
    bodyGroup,
    riderLimbs,
    dims,
    lights,
    ...decorators
  };
}

/**
 * Factory: Create Detailed Multi-Part Stylized Pedestrian (行人)
 */
export function createPedestrianEntity() {
  const root = new THREE.Group();
  const human = buildStylizedHuman({ isSeated: false, helmetType: 'none' });
  root.add(human.group);

  const dims = { w: 0.58, h: 1.72, length: 0.52 };
  const decorators = attachInteractiveDecorators(root, dims.w, dims.h, dims.length);

  return {
    mesh: root,
    dims,
    limbs: human.limbs,
    ...decorators
  };
}

/**
 * Update a vehicle's visual lamps, brake pitch, cyclist pedaling, hazards, and highlight state
 */
export function syncVehicleVisuals(v, dt, elapsed, isNightMode, isHovered) {
  const targetPitch = v.emergencyBrakeTimer > 0 ? 0.13 : v.isBraking ? 0.035 : 0;
  v.nosePitch = THREE.MathUtils.lerp(v.nosePitch || 0, targetPitch, Math.min(1, dt * 14));
  v.bodyGroup.rotation.x = v.nosePitch;

  // Cyclist leg pedaling animation
  if (v.type === 'bike' && v.riderLimbs && v.speed > 0.2) {
    v.pedalPhase = (v.pedalPhase || 0) + dt * v.speed * 2.5;
    const p = Math.sin(v.pedalPhase);
    v.riderLimbs.leftLeg.thighPivot.rotation.x = -1.05 + p * 0.32;
    v.riderLimbs.leftLeg.calfPivot.rotation.x = 1.05 - p * 0.28;
    v.riderLimbs.rightLeg.thighPivot.rotation.x = -1.05 - p * 0.32;
    v.riderLimbs.rightLeg.calfPivot.rotation.x = 1.05 + p * 0.28;
  }

  if (v.lights) {
    const { headMat, brakeMat, hazardMat, beamMesh } = v.lights;
    if (v.isWreck) {
      headMat.color.setHex(0x334155);
      brakeMat.color.setHex(0x1e293b);
      const blink = Math.floor(elapsed * 4) % 2 === 0;
      hazardMat.color.setHex(blink ? 0xf59e0b : 0x3b1d06);
      beamMesh.visible = false;
    } else {
      headMat.color.setHex(isNightMode ? 0xfef9c3 : 0xe2e8f0);
      beamMesh.visible = isNightMode;

      if (v.isBraking || v.speed < 0.4) {
        brakeMat.color.setHex(0xff1e1e);
      } else {
        brakeMat.color.setHex(isNightMode ? 0x991b1b : 0x450a0a);
      }

      if (v.hazardTimer > 0) {
        const blink = Math.floor(elapsed * 7) % 2 === 0;
        hazardMat.color.setHex(blink ? 0xfbbf24 : 0x422006);
      } else {
        hazardMat.color.setHex(isNightMode ? 0x78350f : 0x422006);
      }
    }
  }

  v.highlightBox.visible = Boolean(isHovered && !v.isWreck);
  if (v.policeCmd && v.policeCmdTimer > 0 && !v.isWreck) {
    v.cmdBadge.visible = true;
    v.cmdBadge.rotation.y += dt * 3.0;
    v.cmdBadgeMat.color.setHex(v.policeCmd === 'STOP' ? 0xef4444 : 0x22c55e);
  } else {
    v.cmdBadge.visible = false;
  }
}

/**
 * First-Person Traffic Baton (右下角指揮棒 + 揮動動畫 + 下班時段發光 + 螢幕長寬比自適應)
 */
export function createFirstPersonBaton(camera) {
  const pivot = new THREE.Group();
  let baseX = 0.28;
  const baseY = -0.30;
  const baseZ = -0.68;
  pivot.position.set(baseX, baseY, baseZ);
  pivot.scale.setScalar(0.78);
  camera.add(pivot);

  const armGroup = new THREE.Group();
  pivot.add(armGroup);

  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.78 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });

  const wandMat = new THREE.MeshStandardMaterial({
    color: 0xff3b1f,
    emissive: 0xff2a00,
    emissiveIntensity: 0.45,
    roughness: 0.25
  });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  armGroup.add(makePart(UNIT_BOX, sleeveMat, 0.11, 0.11, 0.28, 0.03, -0.08, 0.16, false));
  armGroup.add(makePart(UNIT_BOX, gloveMat, 0.095, 0.095, 0.10, 0, -0.03, 0.0, false));
  armGroup.add(makePart(UNIT_CYL, gripMat, 0.048, 0.13, 0.048, 0, 0.04, -0.02, false));
  armGroup.add(makePart(UNIT_CYL, ringMat, 0.072, 0.022, 0.072, 0, 0.11, -0.02, false));

  armGroup.add(makePart(UNIT_CYL, wandMat, 0.052, 0.40, 0.052, 0, 0.32, -0.02, false));
  armGroup.add(makePart(UNIT_CYL, ringMat, 0.056, 0.03, 0.056, 0, 0.52, -0.02, false));

  const batonLight = new THREE.PointLight(0xff4500, 0, 6.5, 1.5);
  batonLight.position.set(0, 0.38, -0.05);
  armGroup.add(batonLight);

  const baseRot = { x: 0.28, y: -0.22, z: 0.18 };
  armGroup.rotation.set(baseRot.x, baseRot.y, baseRot.z);

  let animType = null;
  let animTime = 0;
  let walkBob = 0;

  function triggerSwing(cmd) {
    animType = cmd;
    animTime = 0;
  }

  function setNightGlow(isNight) {
    wandMat.emissiveIntensity = isNight ? 1.85 : 0.42;
    batonLight.intensity = isNight ? 1.8 : 0;
  }

  function setViewportAspect(aspect) {
    baseX = THREE.MathUtils.clamp(aspect * 0.28, 0.145, 0.33);
    pivot.position.set(baseX, baseY, baseZ);
  }

  function update(dt, isMoving) {
    if (isMoving) walkBob += dt * 10.5;
    else walkBob += dt * 2.2;

    const bobX = Math.cos(walkBob * 0.5) * (isMoving ? 0.014 : 0.003);
    const bobY = Math.abs(Math.sin(walkBob)) * (isMoving ? 0.020 : 0.004);
    pivot.position.set(baseX + bobX, baseY - bobY, baseZ);

    if (!animType) {
      armGroup.rotation.x = THREE.MathUtils.lerp(armGroup.rotation.x, baseRot.x, dt * 10);
      armGroup.rotation.y = THREE.MathUtils.lerp(armGroup.rotation.y, baseRot.y, dt * 10);
      armGroup.rotation.z = THREE.MathUtils.lerp(armGroup.rotation.z, baseRot.z, dt * 10);
      armGroup.position.set(0, 0, 0);
      return;
    }

    animTime += dt;
    if (animType === 'STOP') {
      const dur = 0.48;
      const p = Math.min(1, animTime / dur);
      const hold = p < 0.25 ? p / 0.25 : p < 0.72 ? 1.0 : 1.0 - (p - 0.72) / 0.28;
      armGroup.position.set(-0.10 * hold, 0.11 * hold, -0.10 * hold);
      armGroup.rotation.set(
        baseRot.x - 0.35 * hold,
        baseRot.y + 0.22 * hold,
        baseRot.z + 0.08 * hold
      );
      if (p >= 1) animType = null;
    } else if (animType === 'GO') {
      const dur = 0.54;
      const p = Math.min(1, animTime / dur);
      const env = Math.sin(p * Math.PI);
      const wave = Math.sin(p * Math.PI * 4);
      armGroup.position.set(-0.06 * env, 0.05 * env, -0.06 * env);
      armGroup.rotation.set(
        baseRot.x + wave * 0.45 * env,
        baseRot.y + 0.3 * env,
        baseRot.z - wave * 0.55 * env
      );
      if (p >= 1) animType = null;
    }
  }

  return {
    pivot,
    triggerSwing,
    setNightGlow,
    setViewportAspect,
    update
  };
}
