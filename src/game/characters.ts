import * as THREE from 'three';
import { HeroCharacterDef, WeaponKind } from './types';
import { createCharacterFaceTexture, createPersonFaceTexture } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadow: THREE.Mesh;
  textures: THREE.Texture[];
  weaponProps?: Partial<Record<WeaponKind, THREE.Group>>;
  setWeapon?: (kind: WeaponKind) => void;
}

function attachWeaponProps(rightArm: THREE.Group) {
  const socket = new THREE.Group();
  socket.position.set(0, -0.58, 0.08);
  rightArm.add(socket);

  const woodMat = new THREE.MeshStandardMaterial({ color: '#b07b4f', roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.5 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.75 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
  const clubMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 });

  // Baseball bat ("біта")
  const bat = new THREE.Group();
  const batMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.022, 0.72, 10), woodMat);
  batMesh.position.set(0, 0.05, 0.32);
  batMesh.rotation.x = Math.PI * 0.46;
  bat.add(batMesh);
  bat.visible = false;
  socket.add(bat);

  // Sports / hockey club ("футбольна/спортивна ключка")
  const club = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8), clubMat);
  shaft.position.set(0, 0.04, 0.34);
  shaft.rotation.x = Math.PI * 0.46;
  const bladeEnd = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.24), darkMat);
  bladeEnd.position.set(0, -0.02, 0.72);
  club.add(shaft, bladeEnd);
  club.visible = false;
  socket.add(club);

  // Stylized prop blade ("макет-ніж")
  const blade = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 8), darkMat);
  handle.rotation.x = Math.PI / 2;
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.24), metalMat);
  tip.position.set(0, 0.01, 0.19);
  blade.add(handle, tip);
  blade.visible = false;
  socket.add(blade);

  // Bright orange/slate toy arcade blaster ("іграшковий бластер")
  const pistol = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.07), darkMat);
  grip.position.set(0, -0.05, 0.04);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.22), darkMat);
  barrel.position.set(0, 0.03, 0.11);
  const tipCap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), orangeMat);
  tipCap.position.set(0, 0.03, 0.23);
  pistol.add(grip, barrel, tipCap);
  pistol.visible = false;
  socket.add(pistol);

  const weaponProps: Partial<Record<WeaponKind, THREE.Group>> = {
    club,
    bat,
    blade,
    pistol,
  };
  const setWeapon = (kind: WeaponKind) => {
    (Object.keys(weaponProps) as WeaponKind[]).forEach((k) => {
      const mesh = weaponProps[k];
      if (mesh) mesh.visible = k === kind;
    });
  };
  return { weaponProps, setWeapon };
}

export function buildCharacterRig(
  def: HeroCharacterDef,
  shadowTex: THREE.Texture,
  maxAniso: number,
): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.88;
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({
    color: def.skinColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: def.topColor,
    roughness: 0.84,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.topAccentColor,
    roughness: 0.74,
    metalness: 0.06,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: def.pantsColor,
    roughness: 0.88,
    metalness: 0.03,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: def.shoeColor,
    roughness: 0.55,
    metalness: 0.06,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: def.hairColor,
    roughness: 0.76,
    metalness: 0.04,
  });

  const shadowGeo = new THREE.PlaneGeometry(1.05, 1.05);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.02;
  root.add(shadow);

  // Sleek dark-slate silhouette contour material ("красиві обводки")
  const outlineMat = new THREE.MeshBasicMaterial({
    color: '#0e1524',
    side: THREE.BackSide,
  });
  const addOutline = (mesh: THREE.Mesh, pad = 0.018) => {
    const out = new THREE.Mesh(mesh.geometry, outlineMat);
    out.position.copy(mesh.position);
    out.rotation.copy(mesh.rotation);
    out.scale.set(
      mesh.scale.x * (1 + pad * 2.2),
      mesh.scale.y * (1 + pad * 1.4),
      mesh.scale.z * (1 + pad * 2.2),
    );
    return out;
  };

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.3), topMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso, addOutline(torso, 0.022));

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.1, 12),
    accentMat,
  );
  collar.position.y = 0.66;
  collar.castShadow = true;
  bodyGroup.add(collar);

  const chestStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.24, 0.312),
    accentMat,
  );
  chestStripe.position.set(0, 0.36, 0);
  bodyGroup.add(chestStripe);

  const waist = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.1, 0.29),
    pantsMat,
  );
  waist.position.y = 0.01;
  waist.castShadow = true;
  bodyGroup.add(waist);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.72;
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.12, 10),
    skinMat,
  );
  neck.position.y = 0.04;
  headGroup.add(neck);

  // Slightly larger head so the real hero photo reads clearly in 3rd-person view
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 18, 16),
    skinMat,
  );
  headMesh.scale.set(0.96, 1.06, 0.96);
  headMesh.position.y = 0.25;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh, addOutline(headMesh, 0.024));

  // Real photo face plate on FRONT (+Z) of head!
  // Note: Three.js SphereGeometry phi=0 points to -X, so rotating +PI/2 puts phi=0 on +Z (front).
  const faceTex = createCharacterFaceTexture(
    def.photoUrl,
    def.skinColor,
    maxAniso,
  );
  const facePlateMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.74,
    metalness: 0.01,
    emissive: '#ffffff',
    emissiveMap: faceTex,
    emissiveIntensity: 0.16,
  });
  const facePlate = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.244,
      20,
      16,
      -Math.PI * 0.34,
      Math.PI * 0.68,
      Math.PI * 0.18,
      Math.PI * 0.64,
    ),
    facePlateMat,
  );
  facePlate.scale.set(0.96, 1.06, 0.98);
  facePlate.position.y = 0.25;
  facePlate.rotation.y = Math.PI / 2;
  headGroup.add(facePlate);

  [-0.23, 0.23].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    ear.position.set(ex, 0.24, 0);
    headGroup.add(ear);
  });

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.248, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    hairMat,
  );
  hairCap.scale.set(0.98, 1.05, 0.98);
  hairCap.position.set(0, 0.275, -0.025);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.244,
      14,
      12,
      -Math.PI * 0.5,
      Math.PI,
      Math.PI * 0.25,
      Math.PI * 0.62,
    ),
    hairMat,
  );
  hairBack.position.set(0, 0.24, -0.015);
  hairBack.rotation.y = -Math.PI / 2; // Back (-Z)
  headGroup.add(hairBack);

  if (def.hairStyle === 'bangs_dark' || def.hairStyle === 'short_dark') {
    const bangs = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.1),
      hairMat,
    );
    bangs.position.set(0, 0.425, 0.16);
    bangs.rotation.x = 0.22;
    headGroup.add(bangs);
  } else if (def.hairStyle === 'short_brown') {
    const tuft = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.075, 0.12),
      hairMat,
    );
    tuft.position.set(0, 0.44, 0.12);
    tuft.rotation.x = -0.15;
    headGroup.add(tuft);
  } else if (def.hairStyle === 'curly_pigtails') {
    [-1, 1].forEach((side) => {
      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.015, 8, 12),
        accentMat,
      );
      tie.position.set(side * 0.24, 0.3, -0.04);
      tie.rotation.y = Math.PI / 2;
      headGroup.add(tie);

      for (let c = 0; c < 4; c++) {
        const curl = new THREE.Mesh(
          new THREE.SphereGeometry(0.088 - c * 0.01, 10, 10),
          hairMat,
        );
        curl.position.set(
          side * (0.27 + c * 0.025),
          0.27 - c * 0.095,
          -0.04 - c * 0.015,
        );
        curl.castShadow = true;
        headGroup.add(curl);
      }
    });
  }

  const buildArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.6, 0);
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.34, 0.16),
      topMat,
    );
    sleeve.position.y = -0.16;
    sleeve.castShadow = true;
    pivot.add(sleeve, addOutline(sleeve, 0.028));

    const forearm = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.24, 0.135),
      def.hairStyle === 'short_dark' ? skinMat : topMat,
    );
    forearm.position.y = -0.43;
    forearm.castShadow = true;
    pivot.add(forearm, addOutline(forearm, 0.028));

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 10),
      skinMat,
    );
    hand.position.y = -0.58;
    pivot.add(hand, addOutline(hand, 0.032));
    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyGroup.add(leftArm, rightArm);

  const buildLeg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0, 0);

    const thigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.44, 0.21),
      pantsMat,
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    pivot.add(thigh, addOutline(thigh, 0.025));

    const shin = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.36, 0.19),
      pantsMat,
    );
    shin.position.y = -0.6;
    shin.castShadow = true;
    pivot.add(shin, addOutline(shin, 0.025));

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.11, 0.28),
      shoeMat,
    );
    shoe.position.set(0, -0.825, 0.045);
    shoe.castShadow = true;
    pivot.add(shoe, addOutline(shoe, 0.028));

    return pivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  const { weaponProps, setWeapon } = attachWeaponProps(rightArm);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadow,
    textures: [faceTex],
    weaponProps,
    setWeapon,
  };
}

export function buildSimpleNpcMesh(
  shirtColor: string,
  pantsColor: string,
  hairColor: string,
  skinColor: string,
  shadowTex: THREE.Texture,
  maxAniso = 2,
  isPolice = false,
  variant = 0,
): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.86;
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.74 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: isPolice ? '#0f2347' : shirtColor,
    roughness: 0.82,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isPolice ? '#0a162d' : pantsColor,
    roughness: 0.86,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55 });

  const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  shadow.position.y = 0.02;
  root.add(shadow);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.29), shirtMat);
  torso.position.y = 0.33;
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (isPolice) {
    // High-visibility police vest & badge
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.36, 0.31),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }),
    );
    vest.position.y = 0.34;
    bodyGroup.add(vest);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.53, 0.08, 0.32),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 }),
    );
    stripe.position.y = 0.46;
    bodyGroup.add(stripe);
  }

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.72;
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 14), skinMat);
  head.position.y = 0.21;
  head.castShadow = true;
  headGroup.add(head);

  // Expressive canvas face oriented to +Z front
  const faceTex = createPersonFaceTexture(skinColor, isPolice, variant, maxAniso);
  const facePlate = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.214,
      14,
      12,
      -Math.PI * 0.34,
      Math.PI * 0.68,
      Math.PI * 0.2,
      Math.PI * 0.6,
    ),
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.7 }),
  );
  facePlate.position.y = 0.21;
  facePlate.rotation.y = Math.PI / 2;
  headGroup.add(facePlate);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.216, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    hairMat,
  );
  hair.position.set(0, 0.23, -0.01);
  headGroup.add(hair);

  if (isPolice) {
    // Peaked police cap + visor + gold badge
    const capMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 });
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.13, 14), capMat);
    capCrown.position.y = 0.41;
    headGroup.add(capCrown);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.16), capMat);
    visor.position.set(0, 0.35, 0.2);
    visor.rotation.x = 0.15;
    headGroup.add(visor);

    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.02, 8),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.25 }),
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.41, 0.22);
    headGroup.add(badge);
  }

  const makeLimb = (x: number, y: number, w: number, h: number, mat: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    g.add(m);
    return g;
  };

  const leftArm = makeLimb(-0.32, 0.6, 0.135, 0.54, shirtMat);
  const rightArm = makeLimb(0.32, 0.6, 0.135, 0.54, shirtMat);
  const leftLeg = makeLimb(-0.13, 0, 0.16, 0.76, pantsMat);
  const rightLeg = makeLimb(0.13, 0, 0.16, 0.76, pantsMat);

  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.24), shoeMat);
  lShoe.position.set(0, -0.81, 0.03);
  leftLeg.add(lShoe);
  const rShoe = lShoe.clone();
  rightLeg.add(rShoe);

  bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);

  const { weaponProps, setWeapon } = attachWeaponProps(rightArm);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadow,
    textures: [faceTex],
    weaponProps,
    setWeapon,
  };
}

export function animateCharacterRig(
  rig: CharacterRig,
  speed: number,
  phase: number,
  airborne: boolean,
  seated: boolean,
  timeElapsed: number,
  attackSwing = 0,
): void {
  if (seated) {
    rig.root.visible = false;
    return;
  }
  rig.root.visible = true;

  if (airborne) {
    rig.leftLeg.rotation.x = -0.45;
    rig.rightLeg.rotation.x = 0.35;
    rig.leftArm.rotation.x = -0.75;
    rig.rightArm.rotation.x = -0.75;
    rig.bodyGroup.position.y = 0.88;
    rig.headGroup.rotation.x = -0.08;
    return;
  }

  if (speed > 0.35) {
    const amp = Math.min(0.82, 0.35 + speed * 0.06);
    const swing = Math.sin(phase) * amp;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.85;
    rig.rightArm.rotation.x = swing * 0.85;
    rig.bodyGroup.position.y = 0.88 + Math.abs(Math.cos(phase)) * 0.045;
    rig.bodyGroup.rotation.x = Math.min(0.14, speed * 0.012);
    rig.headGroup.rotation.x = -rig.bodyGroup.rotation.x * 0.5;
  } else {
    const breath = Math.sin(timeElapsed * 2.1) * 0.015;
    rig.leftLeg.rotation.x *= 0.85;
    rig.rightLeg.rotation.x *= 0.85;
    rig.leftArm.rotation.x = Math.sin(timeElapsed * 1.4) * 0.04;
    rig.rightArm.rotation.x = -Math.sin(timeElapsed * 1.4) * 0.04;
    rig.bodyGroup.position.y = 0.88 + breath;
    rig.bodyGroup.rotation.x *= 0.85;
    rig.headGroup.rotation.y = Math.sin(timeElapsed * 0.7) * 0.08;
  }

  if (attackSwing > 0) {
    const s = Math.sin(attackSwing * Math.PI);
    rig.rightArm.rotation.x = -1.65 * s;
    rig.rightArm.rotation.z = -0.45 * s;
  } else {
    rig.rightArm.rotation.z *= 0.8;
  }
}

export interface CatRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legFL: THREE.Group;
  legFR: THREE.Group;
  legBL: THREE.Group;
  legBR: THREE.Group;
  shadow: THREE.Mesh;
}

export function buildCatRig(catTex: THREE.Texture, shadowTex: THREE.Texture): CatRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.26;
  root.add(body);

  const mat = new THREE.MeshStandardMaterial({
    map: catTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const darkFurMat = new THREE.MeshStandardMaterial({
    color: '#1f2937',
    roughness: 0.9,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: '#f472b6',
    roughness: 0.6,
  });

  // Soft shadow
  const shadowGeo = new THREE.PlaneGeometry(0.65, 0.65);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadow.position.y = 0.02;
  root.add(shadow);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.46), mat);
  torso.castShadow = true;
  body.add(torso);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.14, 0.24);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat);
  skull.scale.set(1.05, 0.95, 1);
  skull.castShadow = true;
  head.add(skull);

  // Pointy cat ears
  [-0.075, 0.075].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 6), darkFurMat);
    ear.position.set(ex, 0.11, 0.02);
    ear.rotation.z = ex > 0 ? -0.2 : 0.2;
    head.add(ear);
    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 5), pinkMat);
    innerEar.position.set(ex, 0.105, 0.035);
    innerEar.rotation.z = ex > 0 ? -0.2 : 0.2;
    head.add(innerEar);
  });

  // Snout
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), mat);
  snout.position.set(0, -0.02, 0.11);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), pinkMat);
  nose.position.set(0, -0.01, 0.14);
  head.add(nose);

  // 4 Legs
  const makeLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.04, z);
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.22, 0.075), mat);
    legMesh.position.y = -0.11;
    legMesh.castShadow = true;
    pivot.add(legMesh);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.09), mat);
    paw.position.set(0, -0.21, 0.015);
    pivot.add(paw);
    body.add(pivot);
    return pivot;
  };

  const legFL = makeLeg(-0.08, 0.14);
  const legFR = makeLeg(0.08, 0.14);
  const legBL = makeLeg(-0.08, -0.14);
  const legBR = makeLeg(0.08, -0.14);

  // Tail (arched, segmented, expressive)
  const tail = new THREE.Group();
  tail.position.set(0, 0.06, -0.23);
  body.add(tail);

  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.18, 8), mat);
  tailSeg1.position.set(0, 0.08, -0.05);
  tailSeg1.rotation.x = -0.55;
  tail.add(tailSeg1);

  const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.16, 8), mat);
  tailSeg2.position.set(0, 0.2, -0.11);
  tailSeg2.rotation.x = -0.15;
  tail.add(tailSeg2);

  return {
    root,
    body,
    head,
    tail,
    legFL,
    legFR,
    legBL,
    legBR,
    shadow,
  };
}

export function animateCatRig(
  rig: CatRig,
  speed: number,
  phase: number,
  isSitting: boolean,
  timeElapsed: number,
): void {
  if (isSitting) {
    rig.body.position.y = 0.16;
    rig.legFL.rotation.x = -0.7;
    rig.legFR.rotation.x = -0.7;
    rig.legBL.rotation.x = 0.8;
    rig.legBR.rotation.x = 0.8;
    rig.tail.rotation.y = Math.sin(timeElapsed * 1.5) * 0.35;
    rig.tail.rotation.x = -0.2 + Math.cos(timeElapsed * 1.2) * 0.1;
    rig.head.rotation.y = Math.sin(timeElapsed * 0.8) * 0.25;
    rig.head.rotation.x = 0.05;
  } else if (speed > 0.15) {
    // Quadruped walk cycle (diagonal pairs)
    const swing = Math.sin(phase) * 0.65;
    rig.legFL.rotation.x = swing;
    rig.legBR.rotation.x = swing;
    rig.legFR.rotation.x = -swing;
    rig.legBL.rotation.x = -swing;
    rig.body.position.y = 0.26 + Math.abs(Math.cos(phase)) * 0.025;
    rig.tail.rotation.y = Math.sin(phase * 1.2) * 0.4;
    rig.tail.rotation.x = 0.15 + Math.sin(phase) * 0.15;
    rig.head.rotation.y = Math.sin(phase * 0.6) * 0.08;
    rig.head.rotation.x = 0;
  } else {
    // Idle standing
    rig.body.position.y = 0.26 + Math.sin(timeElapsed * 2) * 0.008;
    rig.legFL.rotation.x *= 0.85;
    rig.legFR.rotation.x *= 0.85;
    rig.legBL.rotation.x *= 0.85;
    rig.legBR.rotation.x *= 0.85;
    rig.tail.rotation.y = Math.sin(timeElapsed * 1.6) * 0.25;
    rig.tail.rotation.x = 0.1 + Math.cos(timeElapsed * 1.4) * 0.08;
    rig.head.rotation.y = Math.sin(timeElapsed * 0.9) * 0.18;
  }
}
