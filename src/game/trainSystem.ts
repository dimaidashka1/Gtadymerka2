import * as THREE from 'three';
import { TRAIN_TYPE_NAMES, TrainType } from './types';

export const TRAIN_TYPES: TrainType[] = [
  'elektrychka',
  'passenger',
  'freight',
  'work',
  'mixed',
];

export interface TrainStationStop {
  name: string;
  s: number;
  x: number;
  z: number;
}

export interface LoopSample {
  x: number;
  z: number;
  yaw: number; // Heading angle where +X is 0 when aligned with wagon length along local X
  dirX: number;
  dirZ: number;
}

interface TrackSeg {
  kind: 'line' | 'arc';
  sStart: number;
  len: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  // Arc params
  cx?: number;
  cz?: number;
  r?: number;
  a0?: number;
  a1?: number;
}

/**
 * Closed rounded-rectangle railway loop across the 5x5 km map.
 * Main village straight runs East (+X) at z = -20 straight through Велика Димерка station.
 * Corners curve smoothly South -> West (z = 1640) -> North -> East.
 */
export class RailwayLoop {
  public readonly segs: TrackSeg[] = [];
  public readonly totalLen: number;
  public readonly stations: TrainStationStop[] = [];
  public readonly minX = -1950;
  public readonly maxX = 1950;
  public readonly topZ = -20;
  public readonly botZ = 1640;
  public readonly radius = 190;

  constructor() {
    const R = this.radius;
    const xL = this.minX + R; // -1760
    const xR = this.maxX - R; // +1760
    const zT = this.topZ + R; // +170
    const zB = this.botZ - R; // +1450

    let s = 0;
    const addLine = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      this.segs.push({ kind: 'line', sStart: s, len, x0, z0, x1, z1 });
      s += len;
    };
    const addArc = (cx: number, cz: number, r: number, a0: number, a1: number) => {
      const len = Math.abs(a1 - a0) * r;
      this.segs.push({
        kind: 'arc',
        sStart: s,
        len,
        x0: cx + Math.cos(a0) * r,
        z0: cz + Math.sin(a0) * r,
        x1: cx + Math.cos(a1) * r,
        z1: cz + Math.sin(a1) * r,
        cx,
        cz,
        r,
        a0,
        a1,
      });
      s += len;
    };

    // 1. North straight (West -> East at z = -20)
    addLine(xL, this.topZ, xR, this.topZ);
    // 2. NE corner turning South (+X -> +Z)
    addArc(xR, zT, R, -Math.PI / 2, 0);
    // 3. East straight (North -> South at x = +1950)
    addLine(this.maxX, zT, this.maxX, zB);
    // 4. SE corner turning West (+Z -> -X)
    addArc(xR, zB, R, 0, Math.PI / 2);
    // 5. South straight (East -> West at z = +1640)
    addLine(xR, this.botZ, xL, this.botZ);
    // 6. SW corner turning North (-X -> -Z)
    addArc(xL, zB, R, Math.PI / 2, Math.PI);
    // 7. West straight (South -> North at x = -1950)
    addLine(this.minX, zB, this.minX, zT);
    // 8. NW corner turning East (-Z -> +X)
    addArc(xL, zT, R, Math.PI, Math.PI * 1.5);

    this.totalLen = s;

    // 4 Stations around the 5x5 km loop (s measured along North straight starting at xL = -1760)
    const eastLineStart = this.segs[2].sStart;
    const southLineStart = this.segs[4].sStart;
    this.stations = [
      {
        name: 'Станція Велика Димерка',
        s: 28 - xL, // exact station platform at x = 28, z = -20 (head stops near x = 48)
        x: 28,
        z: -20,
      },
      {
        name: 'Платформа «Coca-Cola Схід»',
        s: 900 - xL,
        x: 900,
        z: -20,
      },
      {
        name: 'Станція «Південна · Мономах»',
        s: southLineStart + (xR - 120),
        x: 120,
        z: this.botZ,
      },
      {
        name: 'Платформа «Західна»',
        s: -900 - xL,
        x: -900,
        z: -20,
      },
      {
        name: 'Східний Переїзд',
        s: eastLineStart + 640,
        x: this.maxX,
        z: zT + 640,
      },
    ];
  }

  public wrapS(rawS: number): number {
    let s = rawS % this.totalLen;
    if (s < 0) s += this.totalLen;
    return s;
  }

  public sample(rawS: number, out: LoopSample): LoopSample {
    const s = this.wrapS(rawS);
    let seg = this.segs[0];
    for (let i = 0; i < this.segs.length; i++) {
      const candidate = this.segs[i];
      if (s >= candidate.sStart && s <= candidate.sStart + candidate.len) {
        seg = candidate;
        break;
      }
    }
    const t = seg.len > 0 ? (s - seg.sStart) / seg.len : 0;
    if (seg.kind === 'line') {
      const dx = seg.x1 - seg.x0;
      const dz = seg.z1 - seg.z0;
      const len = Math.max(0.001, seg.len);
      out.x = seg.x0 + dx * t;
      out.z = seg.z0 + dz * t;
      out.dirX = dx / len;
      out.dirZ = dz / len;
      // Three.js rotation.y where local +X points toward (dirX, dirZ)
      out.yaw = Math.atan2(-out.dirZ, out.dirX);
    } else {
      const a0 = seg.a0 ?? 0;
      const a1 = seg.a1 ?? 0;
      const a = a0 + (a1 - a0) * t;
      const r = seg.r ?? 1;
      const sign = a1 >= a0 ? 1 : -1;
      out.x = (seg.cx ?? 0) + Math.cos(a) * r;
      out.z = (seg.cz ?? 0) + Math.sin(a) * r;
      out.dirX = -Math.sin(a) * sign;
      out.dirZ = Math.cos(a) * sign;
      out.yaw = Math.atan2(-out.dirZ, out.dirX);
    }
    return out;
  }
}

export interface TrainWagonEntry {
  group: THREE.Group;
  offset: number; // meters behind head along track
  wheels: THREE.Mesh[];
}

export interface FullTrainSystem {
  loop: RailwayLoop;
  root: THREE.Group;
  wagons: TrainWagonEntry[];
  smokePuffs: { mesh: THREE.Mesh; life: number; vy: number }[];
  workBeacons: THREE.MeshBasicMaterial[];
  s: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  type: TrainType;
  name: string;
  state: 'cruising' | 'stopping' | 'station' | 'departing';
  stationWait: number;
  targetStopIdx: number;
  hornTriggeredApproach: boolean;
  hornTriggeredStation: boolean;
  brakeHissPlayed: boolean;
  doorOpenPlayed: boolean;
  doorClosePlayed: boolean;
  gateWest: THREE.Group;
  gateEast: THREE.Group;
  crossingLightL: THREE.MeshBasicMaterial;
  crossingLightR: THREE.MeshBasicMaterial;
  setTrainType: (nextType: TrainType) => void;
  summonNearVillage: (nextType?: TrainType) => void;
  getBoardingPose: (playerX: number, playerZ: number) => {
    canBoard: boolean;
    wagonIdx: number;
    dist: number;
    doorX: number;
    doorZ: number;
  };
  getRiderWorldPos: (
    wagonIdx: number,
    outPos: THREE.Vector3,
    mode?: 'inside' | 'roof',
  ) => { yaw: number; dirX: number; dirZ: number };
  getExitWorldPos: (wagonIdx: number, outPos: THREE.Vector3) => void;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    ridingTrain: boolean,
    callbacks: {
      onHorn: (dist: number, type: TrainType) => void;
      onBrakeHiss: (dist: number) => void;
      onDoorChime: (dist: number, closing: boolean) => void;
    },
  ) => void;
  dispose: () => void;
}

const _sample: LoopSample = { x: 0, z: 0, yaw: 0, dirX: 1, dirZ: 0 };

export function buildFullTrainSystem(
  scene: THREE.Scene,
  loop: RailwayLoop,
  gateWest: THREE.Group,
  gateEast: THREE.Group,
  crossingLightL: THREE.MeshBasicMaterial,
  crossingLightR: THREE.MeshBasicMaterial,
): FullTrainSystem {
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Shared materials
  const darkSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.62, metalness: 0.42 }));
  const windowLitMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  const windowDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.5 }));
  const headlightMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fffbeb' }));
  const tailRedMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ef4444' }));

  const emuGreenMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#15803d', roughness: 0.42, metalness: 0.25, clearcoat: 0.25 }));
  const emuCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 }));
  const uzBlueMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#1d4ed8', roughness: 0.38, metalness: 0.36, clearcoat: 0.3 }));
  const uzCoachMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#1e3a8a', roughness: 0.44, metalness: 0.3, clearcoat: 0.25 }));
  const uzYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45, metalness: 0.15 }));
  const freightRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.68, metalness: 0.2 }));
  const freightGreyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.35 }));
  const containerColors = ['#1d4ed8', '#dc2626', '#15803d', '#d97706'];
  const containerMats = containerColors.map((col) =>
    trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.65, metalness: 0.2 })),
  );
  const workOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.48, metalness: 0.25 }));
  const workYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45, metalness: 0.2 }));
  const smokeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.4, roughness: 1 }));

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 12));
  wheelGeo.rotateX(Math.PI / 2);

  const root = new THREE.Group();
  scene.add(root);

  let wagons: TrainWagonEntry[] = [];
  let smokePuffs: { mesh: THREE.Mesh; life: number; vy: number }[] = [];
  let workBeacons: THREE.MeshBasicMaterial[] = [];

  const addBogies = (parent: THREE.Group, wheels: THREE.Mesh[], xOffsets: number[]) => {
    xOffsets.forEach((bx) => {
      [-0.9, 0.9].forEach((bz) => {
        [-1.15, 1.15].forEach((wx) => {
          const w = new THREE.Mesh(wheelGeo, darkSteelMat);
          w.position.set(bx + wx, 0.5, bz);
          parent.add(w);
          wheels.push(w);
        });
      });
    });
  };

  const addPantograph = (parent: THREE.Group, xPos: number, yTop: number) => {
    const p = new THREE.Group();
    p.position.set(xPos, yTop, 0);
    const arm1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.08, 0.08)), darkSteelMat);
    arm1.position.set(-0.4, 0.42, 0);
    arm1.rotation.z = 0.6;
    p.add(arm1);
    const arm2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.08, 0.08)), darkSteelMat);
    arm2.position.set(0.35, 0.92, 0);
    arm2.rotation.z = -0.52;
    p.add(arm2);
    const shoe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.06, 1.7)), darkSteelMat);
    shoe.position.set(0.0, 1.32, 0);
    p.add(shoe);
    parent.add(p);
  };

  const buildEmuCar = (isHead: boolean, isTail: boolean): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const ch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.4, 0.56, 3.24)), darkSteelMat);
    ch.position.y = 0.96;
    g.add(ch);
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 3.1, 3.2)), emuGreenMat);
    body.position.y = 2.78;
    body.castShadow = true;
    g.add(body);
    const topBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.25, 0.95, 3.23)), emuCreamMat);
    topBand.position.y = 3.55;
    g.add(topBand);
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.28, 0.28, 3.25)), uzYellowMat);
    stripe.position.y = 2.02;
    g.add(stripe);

    // Wide sliding commuter doors near ends
    [-6.3, 6.3].forEach((dx) => {
      [-1.62, 1.62].forEach((dz) => {
        const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 2.25, 0.06)), darkSteelMat);
        door.position.set(dx, 2.35, dz);
        g.add(door);
      });
    });

    // Commuter windows
    for (let wx = -4.2; wx <= 4.2; wx += 2.1) {
      [-1.62, 1.62].forEach((dz) => {
        const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 1.02, 0.05)), windowLitMat);
        win.position.set(wx, 3.25, dz);
        g.add(win);
      });
    }

    // Roof resistors / pantograph
    const res = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.36, 1.9)), darkSteelMat);
    res.position.set(0, 4.5, 0);
    g.add(res);
    if (!isHead && !isTail) {
      addPantograph(g, 0, 4.65);
    }

    if (isHead) {
      const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 2.8, 3.16)), emuGreenMat);
      nose.position.set(8.8, 2.65, 0);
      g.add(nose);
      const ws = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.05, 2.55)), windowDarkMat);
      ws.position.set(9.1, 3.3, 0);
      g.add(ws);
      const hl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 10)), headlightMat);
      hl.position.set(9.12, 2.25, 0);
      g.add(hl);
    }
    if (isTail) {
      [-0.9, 0.9].forEach((lz) => {
        const tl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), tailRedMat);
        tl.position.set(-8.66, 2.1, lz);
        g.add(tl);
      });
    }

    addBogies(g, wheels, [-5.6, 5.6]);
    return { group: g, offset: 0, wheels };
  };

  const buildLoco = (colorMat: THREE.Material, hasSmoke: boolean): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const ch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.8, 0.65, 3.3)), darkSteelMat);
    ch.position.y = 1.0;
    g.add(ch);
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.2, 3.0, 3.2)), colorMat);
    hull.position.y = 2.8;
    hull.castShadow = true;
    g.add(hull);
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.3, 0.55, 3.24)), uzYellowMat);
    stripe.position.y = 1.95;
    g.add(stripe);
    const ws = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.1, 2.6)), windowDarkMat);
    ws.position.set(8.12, 3.25, 0);
    g.add(ws);
    const hl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 10)), headlightMat);
    hl.position.set(8.16, 2.2, 0);
    g.add(hl);

    if (hasSmoke) {
      const stack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.36, 0.78, 10)), darkSteelMat);
      stack.position.set(-2.0, 4.5, 0);
      g.add(stack);
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 7, 7)), smokeMat);
        puff.position.set(-2.0, 4.9 + i * 0.45, 0);
        g.add(puff);
        smokePuffs.push({ mesh: puff, life: i / 6, vy: 1.4 + Math.random() * 0.5 });
      }
    } else {
      addPantograph(g, -3.5, 4.3);
      addPantograph(g, 3.5, 4.3);
    }

    addBogies(g, wheels, [-5.4, 5.4]);
    return { group: g, offset: 0, wheels };
  };

  const buildPassengerCoach = (): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const ch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 0.56, 3.22)), darkSteelMat);
    ch.position.y = 0.96;
    g.add(ch);
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.0, 3.1, 3.2)), uzCoachMat);
    body.position.y = 2.78;
    body.castShadow = true;
    g.add(body);
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.05, 0.42, 3.24)), uzYellowMat);
    stripe.position.y = 1.85;
    g.add(stripe);
    for (let w = -6.6; w <= 6.6; w += 2.1) {
      [-1.62, 1.62].forEach((wz) => {
        const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.35, 1.05, 0.05)), windowLitMat);
        win.position.set(w, 3.05, wz);
        g.add(win);
      });
    }
    [-4.2, 4.2].forEach((ax) => {
      const ac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.35, 1.8)), darkSteelMat);
      ac.position.set(ax, 4.48, 0);
      g.add(ac);
    });
    addBogies(g, wheels, [-5.6, 5.6]);
    return { group: g, offset: 0, wheels };
  };

  const buildContainerCar = (variant: number): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const flat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.0, 0.45, 3.15)), darkSteelMat);
    flat.position.y = 0.98;
    g.add(flat);
    const c1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 2.55, 2.65)), containerMats[variant % containerMats.length]);
    c1.position.set(-4.1, 2.48, 0);
    c1.castShadow = true;
    g.add(c1);
    const c2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 2.55, 2.65)), containerMats[(variant + 1) % containerMats.length]);
    c2.position.set(4.1, 2.48, 0);
    c2.castShadow = true;
    g.add(c2);
    addBogies(g, wheels, [-5.4, 5.4]);
    return { group: g, offset: 0, wheels };
  };

  const buildTankCar = (): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const flat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.6, 0.46, 3.1)), darkSteelMat);
    flat.position.y = 0.98;
    g.add(flat);
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.42, 1.42, 13.8, 16)), freightGreyMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.y = 2.65;
    tank.castShadow = true;
    g.add(tank);
    const dome = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 10)), freightRedMat);
    dome.position.set(0, 4.15, 0);
    g.add(dome);
    addBogies(g, wheels, [-4.8, 4.8]);
    return { group: g, offset: 0, wheels };
  };

  const buildWorkCar = (hasCrane: boolean): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const flat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.2, 0.48, 3.15)), darkSteelMat);
    flat.position.y = 0.98;
    g.add(flat);
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 2.3, 2.7)), workOrangeMat);
    cab.position.set(-5.2, 2.35, 0);
    cab.castShadow = true;
    g.add(cab);
    const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
    workBeacons.push(beaconMat);
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), beaconMat);
    beacon.position.set(-5.2, 3.7, 0);
    g.add(beacon);

    if (hasCrane) {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.95, 1.2, 10)), workYellowMat);
      base.position.set(2.2, 1.8, 0);
      g.add(base);
      const boom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.45, 0.55)), workYellowMat);
      boom.position.set(4.5, 3.45, 0);
      boom.rotation.z = 0.28;
      g.add(boom);
    } else {
      // Stacked steel rails & toolboxes
      for (let i = 0; i < 3; i++) {
        const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 8.2, 8)), freightGreyMat);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(2.8, 1.55 + i * 0.42, (i - 1) * 0.55);
        g.add(pipe);
      }
    }
    addBogies(g, wheels, [-5.2, 5.2]);
    return { group: g, offset: 0, wheels };
  };

  const buildBoxCar = (): TrainWagonEntry => {
    const g = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const ch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.2, 0.5, 3.15)), darkSteelMat);
    ch.position.y = 0.96;
    g.add(ch);
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.8, 2.95, 3.1)), freightRedMat);
    body.position.y = 2.68;
    body.castShadow = true;
    g.add(body);
    addBogies(g, wheels, [-5.0, 5.0]);
    return { group: g, offset: 0, wheels };
  };

  const rebuildConsist = (nextType: TrainType) => {
    while (root.children.length > 0) {
      root.remove(root.children[0]);
    }
    wagons = [];
    smokePuffs = [];
    workBeacons = [];

    if (nextType === 'elektrychka') {
      wagons = [
        buildEmuCar(true, false),
        buildEmuCar(false, false),
        buildEmuCar(false, false),
        buildEmuCar(false, false),
        buildEmuCar(false, true),
      ];
    } else if (nextType === 'passenger') {
      wagons = [
        buildLoco(uzBlueMat, false),
        buildPassengerCoach(),
        buildPassengerCoach(),
        buildPassengerCoach(),
        buildPassengerCoach(),
      ];
    } else if (nextType === 'freight') {
      wagons = [
        buildLoco(freightRedMat, true),
        buildContainerCar(0),
        buildTankCar(),
        buildBoxCar(),
        buildContainerCar(2),
      ];
    } else if (nextType === 'work') {
      wagons = [
        buildLoco(workOrangeMat, true),
        buildWorkCar(true),
        buildWorkCar(false),
        buildBoxCar(),
      ];
    } else {
      wagons = [
        buildLoco(uzBlueMat, true),
        buildPassengerCoach(),
        buildContainerCar(1),
        buildTankCar(),
        buildBoxCar(),
      ];
    }

    const spacing = 18.2;
    wagons.forEach((w, idx) => {
      w.offset = idx * spacing;
      root.add(w.group);
    });
  };

  const system: FullTrainSystem = {
    loop,
    root,
    wagons: [],
    smokePuffs: [],
    workBeacons: [],
    s: loop.stations[0].s - 180,
    x: -152,
    z: -20,
    yaw: 0,
    speed: 20,
    type: 'elektrychka',
    name: TRAIN_TYPE_NAMES.elektrychka,
    state: 'cruising',
    stationWait: 0,
    targetStopIdx: 0,
    hornTriggeredApproach: false,
    hornTriggeredStation: false,
    brakeHissPlayed: false,
    doorOpenPlayed: false,
    doorClosePlayed: false,
    gateWest,
    gateEast,
    crossingLightL,
    crossingLightR,
    setTrainType: (nextType: TrainType) => {
      system.type = nextType;
      system.name = TRAIN_TYPE_NAMES[nextType];
      rebuildConsist(nextType);
      system.wagons = wagons;
      system.smokePuffs = smokePuffs;
      system.workBeacons = workBeacons;
      positionConsist();
    },
    summonNearVillage: (nextType?: TrainType) => {
      const picked =
        nextType ?? TRAIN_TYPES[Math.floor(Math.random() * TRAIN_TYPES.length)];
      system.setTrainType(picked);
      // Place approaching Велика Димерка station (~85m West)
      system.s = loop.wrapS(loop.stations[0].s - 85);
      system.speed = 16;
      system.state = 'cruising';
      system.targetStopIdx = 0;
      system.hornTriggeredApproach = false;
      system.hornTriggeredStation = false;
      system.brakeHissPlayed = false;
      system.doorOpenPlayed = false;
      system.doorClosePlayed = false;
      positionConsist();
    },
    getBoardingPose: (playerX: number, playerZ: number) => {
      let bestWagon = 1;
      let bestDist = Infinity;
      let doorX = system.x;
      let doorZ = system.z;
      for (let i = 0; i < wagons.length; i++) {
        const ws = loop.wrapS(system.s - wagons[i].offset);
        loop.sample(ws, _sample);
        // Side normal toward player
        const nx = -_sample.dirZ;
        const nz = _sample.dirX;
        const sideSign =
          (playerX - _sample.x) * nx + (playerZ - _sample.z) * nz >= 0 ? 1 : -1;
        const dx = _sample.x + nx * sideSign * 2.15;
        const dz = _sample.z + nz * sideSign * 2.15;
        const d = Math.hypot(playerX - dx, playerZ - dz);
        if (d < bestDist) {
          bestDist = d;
          bestWagon = i;
          doorX = dx;
          doorZ = dz;
        }
      }
      const canBoard = bestDist < 5.6 && system.speed < 8.5;
      return { canBoard, wagonIdx: bestWagon, dist: bestDist, doorX, doorZ };
    },
    getRiderWorldPos: (
      wagonIdx: number,
      outPos: THREE.Vector3,
      mode: 'inside' | 'roof' = 'inside',
    ) => {
      const idx = Math.max(0, Math.min(wagons.length - 1, wagonIdx));
      const ws = loop.wrapS(system.s - wagons[idx].offset);
      loop.sample(ws, _sample);
      if (mode === 'roof') {
        // Thrilling rooftop / rear-ledge "зацеп" surfing spot above the moving elektrychka!
        outPos.set(_sample.x, 4.55, _sample.z);
      } else {
        // Comfortable elevated interior seat with USB charging outlets
        outPos.set(_sample.x, 2.35, _sample.z);
      }
      return { yaw: _sample.yaw, dirX: _sample.dirX, dirZ: _sample.dirZ };
    },
    getExitWorldPos: (wagonIdx: number, outPos: THREE.Vector3) => {
      const idx = Math.max(0, Math.min(wagons.length - 1, wagonIdx));
      const ws = loop.wrapS(system.s - wagons[idx].offset);
      loop.sample(ws, _sample);
      // Exit on south (+Z) side of central station platform or right side of track
      const nx = -_sample.dirZ;
      const nz = _sample.dirX;
      outPos.set(_sample.x + nx * 3.1, 0.35, _sample.z + nz * 3.1);
    },
    update: (dt, elapsed, playerX, playerZ, ridingTrain, callbacks) => {
      const stop = loop.stations[system.targetStopIdx];
      let distToStop = loop.wrapS(stop.s - system.s);
      if (distToStop > loop.totalLen * 0.5) {
        distToStop -= loop.totalLen;
      }

      const distToPlayer = ridingTrain
        ? 0
        : Math.hypot(system.x - playerX, system.z - playerZ);

      // Faster cruise in outer 5x5 km countryside, calmer through village
      const nearVillage = Math.abs(system.z + 20) < 40 && Math.abs(system.x) < 180;
      const cruiseTarget = nearVillage
        ? 21
        : system.type === 'freight'
        ? 27
        : system.type === 'work'
        ? 22
        : 36;

      if (system.state === 'cruising') {
        system.speed = THREE.MathUtils.damp(system.speed, cruiseTarget, 1.4, dt);
        system.s = loop.wrapS(system.s + system.speed * dt);
        if (!system.hornTriggeredApproach && distToStop > 0 && distToStop < 110) {
          system.hornTriggeredApproach = true;
          callbacks.onHorn(distToPlayer, system.type);
        }
        if (distToStop > 0 && distToStop < 78) {
          system.state = 'stopping';
          system.brakeHissPlayed = false;
        }
      } else if (system.state === 'stopping') {
        if (!system.brakeHissPlayed && distToStop < 46) {
          system.brakeHissPlayed = true;
          callbacks.onBrakeHiss(distToPlayer);
        }
        const targetSpd = Math.min(20, Math.max(0.8, distToStop * 0.52));
        system.speed = THREE.MathUtils.damp(system.speed, targetSpd, 3.2, dt);
        system.s = loop.wrapS(system.s + system.speed * dt);
        if (distToStop <= 0.8 || distToStop < -1) {
          system.s = stop.s;
          system.speed = 0;
          system.state = 'station';
          system.stationWait = 7.5;
          system.doorOpenPlayed = false;
          system.doorClosePlayed = false;
          system.hornTriggeredStation = false;
        }
      } else if (system.state === 'station') {
        if (!system.doorOpenPlayed && system.stationWait < 7.2) {
          system.doorOpenPlayed = true;
          callbacks.onDoorChime(distToPlayer, false);
        }
        system.stationWait -= dt;
        if (system.stationWait <= 1.8 && !system.doorClosePlayed) {
          system.doorClosePlayed = true;
          callbacks.onDoorChime(distToPlayer, true);
        }
        if (system.stationWait <= 0.85 && !system.hornTriggeredStation) {
          system.hornTriggeredStation = true;
          callbacks.onHorn(distToPlayer, system.type);
        }
        if (system.stationWait <= 0) {
          system.state = 'departing';
          callbacks.onBrakeHiss(distToPlayer);
        }
      } else if (system.state === 'departing') {
        system.speed = THREE.MathUtils.damp(system.speed, cruiseTarget, 1.0, dt);
        system.s = loop.wrapS(system.s + system.speed * dt);
        if (system.speed > 10) {
          system.targetStopIdx = (system.targetStopIdx + 1) % loop.stations.length;
          system.hornTriggeredApproach = false;
          system.state = 'cruising';
          // Randomize train type when looping past the last station back toward village
          if (system.targetStopIdx === 0 && !ridingTrain) {
            const nextType = TRAIN_TYPES[Math.floor(Math.random() * TRAIN_TYPES.length)];
            system.setTrainType(nextType);
          }
        }
      }

      positionConsist();

      // Spin wheels
      const wheelSpin = (system.speed / 0.5) * dt;
      for (let i = 0; i < wagons.length; i++) {
        const ws = wagons[i].wheels;
        for (let j = 0; j < ws.length; j++) {
          ws[j].rotation.z -= wheelSpin;
        }
      }

      // Smoke animation for diesel/freight/work/mixed
      for (let i = 0; i < smokePuffs.length; i++) {
        const p = smokePuffs[i];
        p.life += dt * 0.55;
        if (p.life > 1) p.life = 0;
        p.mesh.position.y = 4.9 + p.life * 4.5;
        p.mesh.position.x = -2.0 - p.life * (1.2 + system.speed * 0.2);
        p.mesh.scale.setScalar(0.55 + p.life * 1.9);
      }

      // Work train amber beacons
      if (workBeacons.length > 0) {
        const flash = Math.sin(elapsed * 9) > 0;
        for (let i = 0; i < workBeacons.length; i++) {
          workBeacons[i].color.set(flash ? '#facc15' : '#78350f');
        }
      }

      // Village railway crossing gates at x = 0, z = -20
      const crossingActive =
        Math.abs(system.z + 20) < 28 && system.x > -72 && system.x < 105;
      const targetGateAngle = crossingActive ? 0 : Math.PI * 0.46;
      gateWest.rotation.z = THREE.MathUtils.damp(
        gateWest.rotation.z,
        targetGateAngle,
        4.5,
        dt,
      );
      gateEast.rotation.z = THREE.MathUtils.damp(
        gateEast.rotation.z,
        -targetGateAngle,
        4.5,
        dt,
      );
      if (crossingActive) {
        const blink = Math.sin(elapsed * 10) > 0;
        crossingLightL.color.set(blink ? '#ef4444' : '#450a0a');
        crossingLightR.color.set(blink ? '#450a0a' : '#ef4444');
      } else {
        crossingLightL.color.set('#3f1111');
        crossingLightR.color.set('#3f1111');
      }
    },
    dispose: () => {
      scene.remove(root);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };

  function positionConsist() {
    loop.sample(system.s, _sample);
    system.x = _sample.x;
    system.z = _sample.z;
    system.yaw = _sample.yaw;

    for (let i = 0; i < wagons.length; i++) {
      const ws = loop.wrapS(system.s - wagons[i].offset);
      loop.sample(ws, _sample);
      wagons[i].group.position.set(_sample.x, 0.28, _sample.z);
      wagons[i].group.rotation.y = _sample.yaw;
    }
  }

  // Start with a real Ukrainian elektrychka right on approach to Велика Димерка!
  system.setTrainType('elektrychka');
  return system;
}
