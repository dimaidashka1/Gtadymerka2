import * as THREE from 'three';
import {
  AABBCollider,
  MEMORIAL_PHOTO_URL,
  SurfaceType,
  TimeOfDay,
  TrainType,
} from './types';
import {
  createMemorialPortraitTexture,
  createProceduralTextures,
  ProceduralTextureSet,
} from './textures';
import {
  animateCatRig,
  animateCharacterRig,
  buildCatRig,
  buildSimpleNpcMesh,
  CatRig,
  CharacterRig,
} from './characters';
import {
  buildFullTrainSystem,
  FullTrainSystem,
  LoopSample,
  RailwayLoop,
} from './trainSystem';
import { buildWorldExtras } from './worldExtras';

export interface DriveableCar {
  id: string;
  name: string;
  kind: 'civilian' | 'police' | 'truck' | 'bike';
  group: THREE.Group;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
  doorPivot?: THREE.Group;
  doorOpenTarget?: number;
  bodyPitchGroup?: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  wheeliePitch?: number;
  hopY?: number;
  hopVy?: number;
  headlights: THREE.MeshBasicMaterial;
  // NPC traffic autopilot
  npcDriverActive: boolean;
  driverMesh: THREE.Group | null;
  route: { x: number; z: number }[];
  routeIdx: number;
  cruiseSpeed: number;
  // Police cruiser extras
  sirenRed?: THREE.MeshBasicMaterial;
  sirenBlue?: THREE.MeshBasicMaterial;
  policeChasing?: boolean;
  homeX: number;
  homeZ: number;
  homeYaw: number;
}

export interface CityNpc {
  id: string;
  name: string;
  isPolice: boolean;
  rig: CharacterRig;
  x: number;
  z: number;
  yaw: number;
  waypoints: { x: number; z: number }[];
  wpIndex: number;
  speed: number;
  waitTimer: number;
  fleeTimer: number;
  dialogue: string[];
  dialogueIdx: number;
  pitch: number;
  // Bloodless 13+ arcade combat & police call state
  hp: number;
  maxHp: number;
  ko: boolean;
  koTimer: number;
  vengeful: boolean;
  vengefulTargetCar?: DriveableCar | null;
  weapon: 'fists' | 'club' | 'bat';
  policeCallTimer: number; // counts down from 5.0s after 1 hit
  policeCallActive: boolean;
  attackCooldown: number;
  swingTimer: number;
  dizzyRing: THREE.Group;
  isTemporaryDriver?: boolean;
}

export interface CashPickup {
  x: number;
  z: number;
  amount: number;
  mesh: THREE.Group;
  life: number;
}

export interface HouseZone {
  id: string;
  name: string;
  isHeroesHome: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  exitX: number;
  exitZ: number;
  ownerName: string;
  ownerPitch: number;
}

export interface ShopZone {
  id: string;
  name: string;
  kind: 'shop' | 'police' | 'cafe';
  x: number;
  z: number;
  prompt: string;
  line: string;
  speaker: string;
  pitch: number;
}

export type TrainSystem = FullTrainSystem;

export interface StrayCat {
  id: string;
  name: string;
  rig: CatRig;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  waypoints: { x: number; z: number }[];
  wpIndex: number;
  isSitting: boolean;
  stateTimer: number;
  purrTimer: number;
}

export interface SoccerBallState {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  goalTimer: number;
  score: number;
}

export interface DymerkaWorld {
  textures: ProceduralTextureSet;
  colliders: AABBCollider[];
  houseZones: HouseZone[];
  shopZones: ShopZone[];
  cars: DriveableCar[];
  npcs: CityNpc[];
  cats: StrayCat[];
  soccerBall: SoccerBallState;
  chargingStationPos: THREE.Vector3;
  heroRouterPos: THREE.Vector3;
  wifiTowerPos: THREE.Vector3;
  techStoreChargingPos: THREE.Vector3;
  train: FullTrainSystem;
  memorialPos: THREE.Vector3;
  memorialFlowersGroup: THREE.Group;
  candleFlames: THREE.Mesh[];
  candleLight: THREE.PointLight;
  streetLampGlows: THREE.MeshBasicMaterial[];
  streetLampLights: THREE.PointLight[];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
    uCloudTint: { value: THREE.Color };
    uNightAmount: { value: number };
  };
  setTimeOfDay: (mode: TimeOfDay, scene: THREE.Scene) => void;
  getSurfaceAt: (x: number, z: number) => { surface: SurfaceType; groundY: number };
  getDistrictAt: (x: number, z: number) => string;
  spawnCashBundle: (x: number, z: number, amount: number) => void;
  collectCashNear: (x: number, z: number, radius: number) => number;
  spawnHitSparks: (x: number, y: number, z: number, colorHex?: string) => void;
  spawnEjectedDriver: (
    car: DriveableCar,
    x: number,
    z: number,
    yaw: number,
  ) => CityNpc;
  isAmbulanceActive: () => boolean;
  getMinPoliceCallTimer: () => number | null;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    drivingCar: DriveableCar | null,
    ridingTrain: boolean,
    wantedStars: number,
    trainCallbacks: {
      onHorn: (dist: number, type: TrainType) => void;
      onBrakeHiss: (dist: number) => void;
      onDoorChime: (dist: number, closing: boolean) => void;
    },
    onGoalScored?: (score: number) => void,
    combatCallbacks?: {
      onPlayerHit: (dmg: number, attackerName: string, weapon: 'fists' | 'club' | 'bat') => void;
      onPoliceCalledByNpc: (npcName: string) => void;
      onNpcRevived: (npcName: string) => void;
      onPlayerEjectedByNpc: (npcName: string, weapon: 'fists' | 'club' | 'bat') => void;
      onAmbulanceSiren: (dist: number) => void;
    },
  ) => void;
  dispose: () => void;
}

export function buildDymerkaWorld(
  scene: THREE.Scene,
  maxAniso: number,
  options?: { isMobile?: boolean },
): DymerkaWorld {
  const isMobile = Boolean(options?.isMobile);
  const textures = createProceduralTextures(maxAniso);
  const colliders: AABBCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const houseZones: HouseZone[] = [];
  const shopZones: ShopZone[] = [];

  // --- 1. SOFT EYE-COMFORT SKY SHADER (FBM CLOUDS + NIGHT STARS, ZERO GLARE) ---
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#273566') },
    uHorizonColor: { value: new THREE.Color('#df8b63') },
    uSunColor: { value: new THREE.Color('#ffd394') },
    uSunDir: { value: new THREE.Vector3(0.55, 0.28, -0.78).normalize() },
    uTime: { value: 0 },
    uCloudTint: { value: new THREE.Color('#f0bfa9') },
    uNightAmount: { value: 0.0 },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudTint;
        uniform float uTime;
        uniform float uNightAmount;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p *= 2.02;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y * 1.38, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.54));

          // Rayleigh/Mie atmospheric scattering glow along the horizon belt
          vec3 sDir = normalize(uSunDir);
          float sunDot = max(dot(d, sDir), 0.0);
          float horizonBand = exp(-abs(d.y) * 5.2);
          col += mix(uHorizonColor, uSunColor, 0.55) * horizonBand * (0.28 + 0.34 * pow(sunDot, 2.0));

          // Refined warm sun disc (or soft moon glow at night) — atmospheric without blinding glare
          col += uSunColor * pow(sunDot, 16.0) * 0.16;
          col += uSunColor * pow(sunDot, 280.0) * 0.42;

          // Night sky: faint Milky Way glow + crisp multi-scale twinkling stars
          if (uNightAmount > 0.05 && d.y > 0.03) {
            float band = exp(-pow((d.x * 0.65 - d.z * 0.75 + 0.15) * 3.8, 2.0)) * smoothstep(0.05, 0.45, d.y);
            col += vec3(0.14, 0.2, 0.36) * band * 0.35 * uNightAmount;

            vec2 starUv = floor((d.xz / (d.y + 0.14)) * 145.0);
            float starRand = hash(starUv);
            float twinkle = 0.68 + 0.32 * sin(uTime * 2.4 + starRand * 45.0);
            float star = step(0.9962, starRand) * twinkle * smoothstep(0.03, 0.26, d.y);
            col += mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.94, 0.8), fract(starRand * 19.7)) * star * uNightAmount * 1.15;
          }

          // Dual-layer volumetric-style parallax cumulus & high cirrus clouds
          if (d.y > 0.015) {
            vec2 uv1 = d.xz / (d.y + 0.18) * 1.1 + vec2(uTime * 0.0085, uTime * 0.0042);
            float n1 = fbm(uv1);
            float nLit = fbm(uv1 + sDir.xz * 0.06);
            float cloudMask = smoothstep(0.46, 0.77, n1) * smoothstep(0.015, 0.24, d.y);
            float rimShade = clamp((n1 - nLit) * 2.6 + 0.55, 0.0, 1.0);
            vec3 cloudDark = uCloudTint * vec3(0.68, 0.71, 0.82);
            vec3 cloudBright = mix(uCloudTint * 1.08, uSunColor * 1.05, pow(sunDot, 2.5) * 0.48);
            vec3 cloudCol = mix(cloudDark, cloudBright, rimShade);
            col = mix(col, cloudCol, cloudMask * 0.68);

            vec2 uv2 = d.xz / (d.y + 0.11) * 2.1 + vec2(uTime * 0.004, -uTime * 0.003);
            float cirrus = smoothstep(0.58, 0.84, fbm(uv2)) * smoothstep(0.06, 0.35, d.y);
            col = mix(col, mix(uCloudTint, uSunColor, 0.35), cirrus * 0.22);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2900, 32, 20)),
    skyMat,
  );
  scene.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight('#b6c8f5', '#3d342b', 0.92);
  scene.add(hemiLight);

  // Opposite cool sky rim/fill directional light for crisp 3D depth separation (GTA 6 style)
  const rimLight = new THREE.DirectionalLight('#7ea8ff', 0.42);
  rimLight.position.set(-70, 42, 68);
  rimLight.castShadow = false;
  scene.add(rimLight);

  const sunLightOffset = new THREE.Vector3(70, 56, -75);
  const sunLight = new THREE.DirectionalLight('#ffd1a6', 1.48);
  sunLight.position.copy(sunLightOffset);
  sunLight.castShadow = true;
  const shadowSize = isMobile ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 220;
  const sd = isMobile ? 68 : 92;
  sunLight.shadow.camera.left = -sd;
  sunLight.shadow.camera.right = sd;
  sunLight.shadow.camera.top = sd;
  sunLight.shadow.camera.bottom = -sd;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.032;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // --- 2. 5x5 KM TERRAIN WITH MACRO FIELD SHADER & EYE-COMFORT ROADS ---
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.grass,
      normalMap: textures.snowNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.snowRoughness,
      roughness: 1.0,
      metalness: 0.02,
    }),
  );
  groundMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerrainWp;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vTerrainWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerrainWp;
         float tHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
         }
         float tNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
             mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float macro = tNoise(vTerrainWp.xz * 0.0065) * 0.65 + tNoise(vTerrainWp.xz * 0.024) * 0.35;
         float fineSparkle = tNoise(vTerrainWp.xz * 0.48);
         // Crisp Ukrainian winter snow blanket with subtle cool-blue drift shadows & sparkle
         vec3 snowBright = vec3(0.84, 0.89, 0.96);
         vec3 snowShadow = vec3(0.67, 0.75, 0.88);
         vec3 snowCol = mix(snowShadow, snowBright, macro);
         float glints = smoothstep(0.92, 0.99, fineSparkle) * 0.08;
         // Hint of frosted grass peeking in random spots
         float peek = smoothstep(0.76, 0.92, tNoise(vTerrainWp.xz * 0.045 + vec2(2.3, -1.1)));
         vec3 frosted = mix(snowCol, diffuseColor.rgb * vec3(0.82, 0.88, 0.95), peek * 0.22);
         diffuseColor.rgb = frosted + vec3(glints);`,
      );
  };
  const ground = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5200, 5200)),
    groundMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      normalMap: textures.sidewalkNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: textures.sidewalkRoughness,
      roughness: 1.0,
      metalness: 0.04,
    }),
  );
  const plaza = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(58, 0.08, 48)),
    sidewalkMat,
  );
  plaza.position.set(0, 0.01, 42);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Subtle satin PBR normal/roughness-mapped asphalt with Fresnel wet-puddle sky reflection (zero blinding glare)
  const roadMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.asphalt,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.asphaltRoughness,
      roughness: 1.0,
      metalness: 0.08,
      clearcoat: 0.16,
      clearcoatRoughness: 0.4,
    }),
  );
  roadMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRoadWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRoadWorldPos;
         float roadHash(vec2 p) {
           return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
         }
         float roadNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(roadHash(i), roadHash(i + vec2(1.0, 0.0)), u.x),
             mix(roadHash(i + vec2(0.0, 1.0)), roadHash(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float puddleField = roadNoise(vRoadWorldPos.xz * 0.12) * 0.65 + roadNoise(vRoadWorldPos.xz * 0.34) * 0.35;
         float isPuddle = smoothstep(0.58, 0.74, puddleField);
         roughnessFactor = mix(roughnessFactor, 0.18, isPuddle);`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float pMask = smoothstep(0.58, 0.74, roadNoise(vRoadWorldPos.xz * 0.12) * 0.65 + roadNoise(vRoadWorldPos.xz * 0.34) * 0.35);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72 + vec3(0.05, 0.06, 0.09), pMask * 0.65);`,
      );
  };

  const roadCrossMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltCrosswalk,
      roughness: 0.72,
      metalness: 0.03,
    }),
  );

  const addRoadPlane = (x: number, z: number, w: number, len: number, rotZ = 0, y = 0.035) => {
    const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, len)), roadMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotZ;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  };

  // Central Village Roads
  addRoadPlane(0, -10, 11.5, 230, 0, 0.035);
  addRoadPlane(2, 16, 11.5, 276, Math.PI / 2, 0.041);
  addRoadPlane(5, 78, 10.0, 260, Math.PI / 2, 0.037);
  addRoadPlane(76, -2, 10.5, 220, 0, 0.036);
  addRoadPlane(-56, -10, 9.5, 192, 0, 0.036);
  addRoadPlane(-57, -92, 9.0, 124, Math.PI / 2, 0.038);

  // 5x5 km Long Rural Highways extending across the whole map!
  addRoadPlane(0, 0, 11.5, 4800, 0, 0.03);
  addRoadPlane(0, 16, 11.5, 4800, Math.PI / 2, 0.032);
  addRoadPlane(0, 1620, 10.5, 3900, Math.PI / 2, 0.031);
  addRoadPlane(-1050, 0, 10.0, 3400, 0, 0.031);
  addRoadPlane(1050, 0, 10.0, 3400, 0, 0.031);

  // Crisp raised granite curbs ("бордюри") along central village boulevards
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9aa3b2',
      roughness: 0.76,
      metalness: 0.04,
    }),
  );
  const addCurb = (x: number, z: number, len: number, rotY = 0) => {
    const curb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.14, len)),
      curbMat,
    );
    curb.position.set(x, 0.075, z);
    curb.rotation.y = rotY;
    curb.receiveShadow = true;
    curb.castShadow = true;
    scene.add(curb);
  };
  [-5.95, 5.95].forEach((cx) => {
    addCurb(cx, 54, 62, 0);
    addCurb(cx, -52, 58, 0);
  });
  [10.05, 21.95].forEach((cz) => {
    addCurb(38, cz, 56, Math.PI / 2);
    addCurb(-36, cz, 54, Math.PI / 2);
  });

  // Crosswalks
  [
    [0, 9.5, 0],
    [0, 22.5, 0],
    [-7, 16, Math.PI / 2],
    [7, 16, Math.PI / 2],
  ].forEach(([cx, cz, rot]) => {
    const cw = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(11, 3.2)),
      roadCrossMat,
    );
    cw.rotation.x = -Math.PI / 2;
    cw.rotation.z = rot;
    cw.position.set(cx, 0.052, cz);
    cw.receiveShadow = true;
    scene.add(cw);
  });

  // --- 3. ANIMATED WATER (FOUNTAIN & DYMERKA CANAL) ---
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#1e78a6',
      roughness: 0.28,
      metalness: 0.1,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    }),
  );
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(position.x * 2.0 + uTime * 2.6) * 0.028 + cos(position.z * 2.2 + uTime * 2.1) * 0.028;`,
      );
  };

  const canalWater = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(520, 22, 48, 8)),
    waterMat,
  );
  canalWater.rotation.x = -Math.PI / 2;
  canalWater.position.set(0, 0.02, 122);
  scene.add(canalWater);

  // --- 4. VILLAGE HOUSES ("ОДНІ ДОМА") + MAX 2 APARTMENT BUILDINGS ---
  const trimDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1f2430', roughness: 0.72, metalness: 0.2 }));
  const fenceWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#78563a', roughness: 0.9 }));
  const roofPalette = ['#8b3a2b', '#334155', '#2b593c', '#9a4f2b'];
  const houseMats = [
    trackMat(new THREE.MeshStandardMaterial({
      map: textures.facadeHouseWarm,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.facadeRoughness,
      roughness: 1.0,
      metalness: 0.03,
    })),
    trackMat(new THREE.MeshStandardMaterial({
      map: textures.facadeHouseWhite,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: textures.facadeRoughness,
      roughness: 1.0,
      metalness: 0.02,
    })),
  ];
  const apartmentMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.facadeApartment,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.facadeRoughness,
      roughness: 1.0,
      metalness: 0.06,
    }),
  );

  const chargingStationPos = new THREE.Vector3(22.8, 0.45, 57.2);
  const heroRouterPos = new THREE.Vector3(22.8, 0.9, 55.6);
  const wifiTowerPos = new THREE.Vector3(58, 0, 28);
  const techStoreChargingPos = new THREE.Vector3(58.4, 0.45, 46.2);

  // Private Village House builder with fully walkable interior & open front doorway!
  const addVillageHouse = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    rotY: number,
    styleIdx: number,
    isHeroesHome = false,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    // Interior wooden floor
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: isHeroesHome ? '#9a5e32' : '#854d0e', roughness: 0.72 }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - 0.2, 0.08, d - 0.2)), floorMat);
    floor.position.y = 0.04;
    floor.receiveShadow = true;
    g.add(floor);

    // Traditional Ukrainian kilim / rug on floor
    const rug = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(w * 0.48, d * 0.48)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.rugInterior, roughness: 0.85 })),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.09, 0);
    rug.receiveShadow = true;
    g.add(rug);

    // Ceiling warm interior light (only allocate real PointLight inside Heroes' Home for fast Redmi shaders!)
    if (isHeroesHome) {
      const pLight = new THREE.PointLight('#fed7aa', 1.8, 12, 2);
      pLight.position.set(0, h * 0.75, 0);
      g.add(pLight);
    }

    // Interior furniture inside every house!
    const tableMat = trackMat(new THREE.MeshStandardMaterial({ color: '#52341b', roughness: 0.8 }));
    const table = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.75, 0.9)), tableMat);
    table.position.set(-w * 0.25, 0.38, -d * 0.15);
    table.castShadow = true;
    g.add(table);

    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.45, 0.4)), tableMat);
    bench.position.set(-w * 0.25, 0.23, d * 0.12);
    g.add(bench);

    if (isHeroesHome) {
      // HEROES' HOME SPECIAL INTERIOR: TV, Couch, Kitchen counter, and PHONE CHARGER DOCK!
      const sofaMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 }));
      const sofa = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.7, 1.0)), sofaMat);
      sofa.position.set(w * 0.22, 0.35, -d * 0.22);
      g.add(sofa);

      const tvStandMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 }));
      const tv = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 1.0, 0.15)), tvStandMat);
      tv.position.set(w * 0.22, 1.1, d * 0.25);
      g.add(tv);
      const tvScreen = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.45, 0.85)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' })),
      );
      tvScreen.rotation.y = Math.PI;
      tvScreen.position.set(w * 0.22, 1.1, d * 0.25 - 0.08);
      g.add(tvScreen);

      // Dedicated Smartphone Charging Station Table
      const dockTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.8, 0.7)), tableMat);
      dockTable.position.set(w * 0.28, 0.4, 0.4);
      g.add(dockTable);

      // Charging dock pad with pulsing cyan LED light
      const padMat = trackMat(new THREE.MeshBasicMaterial({ color: '#06b6d4' }));
      const chargePad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.06, 0.5)), padMat);
      chargePad.position.set(w * 0.28, 0.83, 0.4);
      g.add(chargePad);

      const chargeLight = new THREE.PointLight('#22d3ee', 2.2, 7, 2);
      chargeLight.position.set(w * 0.28, 1.1, 0.4);
      g.add(chargeLight);

      // Heroes banner on wall
      const signBoard = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.6, 0.65, 0.05)),
        trackMat(new THREE.MeshStandardMaterial({ map: textures.heroHomeSign, roughness: 0.45 })),
      );
      signBoard.position.set(0, 2.25, -d * 0.47);
      g.add(signBoard);

      // Home Wi-Fi Router with dual antennas & status LEDs right beside phone charger
      const routerBody = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.28)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.38 })),
      );
      routerBody.position.set(w * 0.28, 0.86, 0.85);
      g.add(routerBody);
      [-0.14, 0.14].forEach((ax) => {
        const ant = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 0.28, 6)),
          trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4 })),
        );
        ant.position.set(w * 0.28 + ax, 1.02, 0.92);
        g.add(ant);
      });
      [-0.1, 0, 0.1].forEach((lx, li) => {
        const led = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.04, 0.025, 0.02)),
          trackMat(new THREE.MeshBasicMaterial({ color: li === 2 ? '#22c55e' : '#38bdf8' })),
        );
        led.position.set(w * 0.28 + lx, 0.87, 0.7);
        g.add(led);
      });
    }

    // Hollow Walls with a 1.8m wide open doorway in the center!
    const wallMat = houseMats[styleIdx % houseMats.length];
    const wallThick = 0.26;

    // Back wall
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, wallThick)), wallMat);
    backWall.position.set(0, 0.4 + h * 0.5, -d * 0.5 + wallThick * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    // Left wall
    const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallThick, h, d)), wallMat);
    leftWall.position.set(-w * 0.5 + wallThick * 0.5, 0.4 + h * 0.5, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    g.add(leftWall);

    // Right wall
    const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallThick, h, d)), wallMat);
    rightWall.position.set(w * 0.5 - wallThick * 0.5, 0.4 + h * 0.5, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    g.add(rightWall);

    // Front wall Left wing
    const doorWidth = 1.8;
    const frontWingW = (w - doorWidth) * 0.5;
    const frontLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(frontWingW, h, wallThick)), wallMat);
    frontLeft.position.set(-w * 0.5 + frontWingW * 0.5, 0.4 + h * 0.5, d * 0.5 - wallThick * 0.5);
    frontLeft.castShadow = true;
    frontLeft.receiveShadow = true;
    g.add(frontLeft);

    // Front wall Right wing
    const frontRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(frontWingW, h, wallThick)), wallMat);
    frontRight.position.set(w * 0.5 - frontWingW * 0.5, 0.4 + h * 0.5, d * 0.5 - wallThick * 0.5);
    frontRight.castShadow = true;
    frontRight.receiveShadow = true;
    g.add(frontRight);

    // Over-door lintel
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorWidth, h - 2.2, wallThick)), wallMat);
    lintel.position.set(0, 0.4 + 2.2 + (h - 2.2) * 0.5, d * 0.5 - wallThick * 0.5);
    g.add(lintel);

    // Pitched village roof (4-sided pyramid/hip roof)
    const roofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isHeroesHome ? '#b91c1c' : roofPalette[styleIdx % roofPalette.length],
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.6, 4)),
      roofMat,
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = 0.4 + h + 1.25;
    roof.castShadow = true;
    g.add(roof);

    // Chimney
    const chimney = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.6, 1.4, 0.6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#7c3f34', roughness: 0.9 })),
    );
    chimney.position.set(w * 0.22, 0.4 + h + 1.7, -d * 0.15);
    g.add(chimney);

    // Front porch canopy
    const porch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.18, 1.4)), roofMat);
    porch.position.set(0, 2.6, d * 0.5 + 0.65);
    porch.rotation.x = 0.2;
    g.add(porch);

    // Low yard fence (leaving entrance gap)
    const fw = w + 3.2;
    const fd = d + 3.2;
    const fBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(fw, 0.85, 0.14)), fenceWoodMat);
    fBack.position.set(0, 0.42, -fd * 0.5);
    g.add(fBack);
    [-fw * 0.5, fw * 0.5].forEach((fx) => {
      const fSide = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.85, fd)), fenceWoodMat);
      fSide.position.set(fx, 0.42, 0);
      g.add(fSide);
    });

    scene.add(g);

    // Selective wall colliders: Back wall, Left wall, Right wall, and Front wings.
    // The central doorway (1.8m) is completely open so player walks directly inside!
    const isTurned = Math.abs(Math.sin(rotY)) > 0.7;
    const ownerNames = ['Дядько Петро', 'Тітка Галя', 'Дід Василь', 'Сусід Микола', 'Пані Ольга'];
    let exitX = x;
    let exitZ = z + d * 0.5 + 2.1;
    let hMinX = x - w * 0.5 + 0.5;
    let hMaxX = x + w * 0.5 - 0.5;
    let hMinZ = z - d * 0.5 + 0.5;
    let hMaxZ = z + d * 0.5 - 0.5;

    if (!isTurned) {
      // Facing Z axis (+Z or -Z)
      const sign = Math.cos(rotY) < 0 ? -1 : 1;
      const bz = sign === 1 ? z - d * 0.5 : z + d * 0.5;
      const fz = sign === 1 ? z + d * 0.5 : z - d * 0.5;
      exitX = x;
      exitZ = fz + sign * 2.2;

      colliders.push({ minX: x - w * 0.5, maxX: x + w * 0.5, minZ: bz - 0.25, maxZ: bz + 0.25 });
      colliders.push({ minX: x - w * 0.5 - 0.25, maxX: x - w * 0.5 + 0.25, minZ: z - d * 0.5, maxZ: z + d * 0.5 });
      colliders.push({ minX: x + w * 0.5 - 0.25, maxX: x + w * 0.5 + 0.25, minZ: z - d * 0.5, maxZ: z + d * 0.5 });
      colliders.push({ minX: x - w * 0.5, maxX: x - 0.9, minZ: fz - 0.25, maxZ: fz + 0.25 });
      colliders.push({ minX: x + 0.9, maxX: x + w * 0.5, minZ: fz - 0.25, maxZ: fz + 0.25 });
    } else {
      // Facing X axis (+X or -X)
      const bw = d;
      const bd = w;
      const signX = Math.sin(rotY) > 0 ? 1 : -1;
      const backX = signX === 1 ? x - bw * 0.5 : x + bw * 0.5;
      const frontX = signX === 1 ? x + bw * 0.5 : x - bw * 0.5;
      exitX = frontX + signX * 2.2;
      exitZ = z;
      hMinX = x - bw * 0.5 + 0.5;
      hMaxX = x + bw * 0.5 - 0.5;
      hMinZ = z - bd * 0.5 + 0.5;
      hMaxZ = z + bd * 0.5 - 0.5;

      colliders.push({ minX: backX - 0.25, maxX: backX + 0.25, minZ: z - bd * 0.5, maxZ: z + bd * 0.5 });
      colliders.push({ minX: x - bw * 0.5, maxX: x + bw * 0.5, minZ: z - bd * 0.5 - 0.25, maxZ: z - bd * 0.5 + 0.25 });
      colliders.push({ minX: x - bw * 0.5, maxX: x + bw * 0.5, minZ: z + bd * 0.5 - 0.25, maxZ: z + bd * 0.5 + 0.25 });
      colliders.push({ minX: frontX - 0.25, maxX: frontX + 0.25, minZ: z - bd * 0.5, maxZ: z - 0.9 });
      colliders.push({ minX: frontX - 0.25, maxX: frontX + 0.25, minZ: z + 0.9, maxZ: z + bd * 0.5 });
    }

    houseZones.push({
      id: `house_${houseZones.length}`,
      name: isHeroesHome ? 'Дім героїв' : 'Чужа хата',
      isHeroesHome,
      minX: hMinX,
      maxX: hMaxX,
      minZ: hMinZ,
      maxZ: hMaxZ,
      exitX,
      exitZ,
      ownerName: ownerNames[houseZones.length % ownerNames.length],
      ownerPitch: houseZones.length % 2 === 0 ? 0.88 : 1.2,
    });
  };

  // Strictly MAX 2 Apartment Buildings in the entire town ("дві квартири максимум")
  const addApartmentBuilding = (x: number, z: number, w: number, d: number, h: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5)), trimDarkMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    g.add(plinth);
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), apartmentMat);
    body.position.y = 0.5 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const cornice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6)), trimDarkMat);
    cornice.position.y = 0.5 + h + 0.22;
    g.add(cornice);
    scene.add(g);
    colliders.push({
      minX: x - w * 0.5 - 0.4,
      maxX: x + w * 0.5 + 0.4,
      minZ: z - d * 0.5 - 0.4,
      maxZ: z + d * 0.5 + 0.4,
    });
  };

  // ONLY 2 apartment buildings!
  addApartmentBuilding(20, 34, 14, 12, 12.5);
  addApartmentBuilding(20, -2, 13, 11, 11.5);

  // HEROES' HOME ("Дім героїв" with Phone Charging Dock at 20, 56)
  addVillageHouse(20, 56, 11, 9.0, 4.4, Math.PI, 0, true);

  // Cozy private village houses ("одні дома") across Велика Димерка with walkable interiors!
  const houseSpecs: [number, number, number, number, number, number, number][] = [
    [-20, -40, 10, 8.5, 4.2, 0, 1],
    [-20, -64, 10, 8.5, 4.3, 0, 0],
    [20, -40, 10, 8.5, 4.2, 0, 0],
    [20, -64, 10, 8.5, 4.1, 0, 1],
    [42, 34, 9.5, 8.5, 4.1, -Math.PI / 2, 1],
    [42, 56, 10, 8.5, 4.3, -Math.PI / 2, 0],
    [42, -2, 9.5, 8.5, 4.1, -Math.PI / 2, 0],
    [42, -40, 10, 8.5, 4.2, 0, 1],
    [42, -64, 10, 8.5, 4.0, 0, 0],
    [-76, 34, 10, 8.5, 4.2, Math.PI / 2, 0],
    [-76, -2, 9.5, 8.0, 4.1, Math.PI / 2, 1],
    [-76, -42, 10, 8.5, 4.2, Math.PI / 2, 0],
    [-16, 96, 10, 8.5, 4.2, Math.PI, 1],
    [16, 96, 10, 8.5, 4.2, Math.PI, 0],
    [46, 96, 10, 8.5, 4.2, Math.PI, 1],
    [-46, 96, 10, 8.5, 4.2, Math.PI, 0],
  ];
  houseSpecs.forEach((h) => addVillageHouse(...h));

  // --- 5. REQUESTED LANDMARKS: КОПІЄЧКА, ПОЛІЦІЯ, COCA-COLA, МОНОМАХ ---
  const addSignage = (
    parent: THREE.Group,
    tex: THREE.Texture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ) => {
    const m = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(w, h)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.45,
          emissive: '#ffffff',
          emissiveMap: tex,
          emissiveIntensity: 0.35,
        }),
      ),
    );
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    parent.add(m);
  };

  // A) МАГАЗИН «КОПІЄЧКА» (walkable open doorway & colorful shelves!) at (-21, 32)
  {
    const g = new THREE.Group();
    g.position.set(-21, 0, 32);
    const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.72 }));
    const floor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(14.6, 0.08, 10.6)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, roughness: 0.7 })),
    );
    floor.position.y = 0.04;
    floor.receiveShadow = true;
    g.add(floor);
    // Hollow walls leaving wide East doorway (+X)
    const backW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 5.2, 11)), bodyMat);
    backW.position.set(-7.35, 2.6, 0);
    g.add(backW);
    const sideN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15, 5.2, 0.3)), bodyMat);
    sideN.position.set(0, 2.6, -5.35);
    g.add(sideN);
    const sideS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15, 5.2, 0.3)), bodyMat);
    sideS.position.set(0, 2.6, 5.35);
    g.add(sideS);
    const frontL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 5.2, 3.8)), bodyMat);
    frontL.position.set(7.35, 2.6, -3.6);
    g.add(frontL);
    const frontR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 5.2, 3.8)), bodyMat);
    frontR.position.set(7.35, 2.6, 3.6);
    g.add(frontR);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.2, 0.4, 11.2)), bodyMat);
    roof.position.y = 5.25;
    g.add(roof);
    const greenBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(15.4, 1.0, 11.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 })),
    );
    greenBand.position.y = 5.1;
    g.add(greenBand);
    // Interior colorful grocery shelves + cashier desk
    const shelfMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.shopShelf, roughness: 0.55 }));
    [-3.6, 0, 3.6].forEach((sz) => {
      const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 2.1, 0.65)), shelfMat);
      shelf.position.set(-2.5, 1.05, sz);
      g.add(shelf);
    });
    const counter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.4, 1.0, 3.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.55 })),
    );
    counter.position.set(3.2, 0.5, -2.5);
    g.add(counter);

    addSignage(g, textures.kopiyochkaSign, 8.2, 2.2, 7.75, 4.3, 0, Math.PI / 2);
    addSignage(g, textures.kopiyochkaSign, 8.2, 2.2, 0, 4.3, -5.75, Math.PI);
    scene.add(g);
    colliders.push({ minX: -28.6, maxX: -28.1, minZ: 26.5, maxZ: 37.5 });
    colliders.push({ minX: -28.6, maxX: -13.4, minZ: 26.4, maxZ: 26.9 });
    colliders.push({ minX: -28.6, maxX: -13.4, minZ: 37.1, maxZ: 37.6 });
    colliders.push({ minX: -13.9, maxX: -13.4, minZ: 26.4, maxZ: 30.2 });
    colliders.push({ minX: -13.9, maxX: -13.4, minZ: 33.8, maxZ: 37.6 });
    shopZones.push({
      id: 'kopiyochka',
      name: 'Магазин «Копієчка»',
      kind: 'shop',
      x: -17.5,
      z: 30.5,
      prompt: 'Купити продукти в «Копієчці»',
      line: 'Дякуємо за покупку у «Копієчці»! Смачного та гарного дня у Великій Димерці!',
      speaker: 'Касир «Копієчка»',
      pitch: 1.24,
    });
  }

  // B) ВІДДІЛЕННЯ ПОЛІЦІЇ «ПОЛІЦІЯ 102» at (-21, 2)
  {
    const g = new THREE.Group();
    g.position.set(-21, 0, 2);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(14, 6.2, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.68 })),
    );
    body.position.y = 3.1;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(14.2, 1.2, 10.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 })),
    );
    stripe.position.y = 5.6;
    g.add(stripe);

    const blueAccent = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(14.25, 0.35, 10.25)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' })),
    );
    blueAccent.position.y = 4.9;
    g.add(blueAccent);

    addSignage(g, textures.policeSign, 7.6, 2.0, 7.15, 5.2, 0, Math.PI / 2);
    addSignage(g, textures.policeSign, 7.6, 2.0, 0, 5.2, 5.15, 0);
    scene.add(g);
    colliders.push({ minX: -28.3, maxX: -13.7, minZ: -3.3, maxZ: 7.3 });
    shopZones.push({
      id: 'police_desk',
      name: 'Відділення Поліції 102',
      kind: 'police',
      x: -12.4,
      z: 2,
      prompt: 'Чергова частина 102 (зняти розшук)',
      line: 'Чергова частина Поліції Великої Димерки. Усі порушення врегульовано!',
      speaker: 'Поліція 102',
      pitch: 0.9,
    });
  }

  // C) ЗАВОД «COCA-COLA» at (110, -64)
  {
    const g = new THREE.Group();
    g.position.set(110, 0, -64);

    // Asphalt factory yard
    const yard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(48, 0.06, 44)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#333842', roughness: 0.85 })),
    );
    yard.position.y = 0.03;
    yard.receiveShadow = true;
    g.add(yard);

    const hallMat = trackMat(new THREE.MeshStandardMaterial({
      map: textures.facadeCocaCola,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.62,
      metalness: 0.14,
    }));
    const mainHall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 10.5, 22)), hallMat);
    mainHall.position.set(4, 5.25, 0);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    g.add(mainHall);

    const sideOffice = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(10, 7.0, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 })),
    );
    sideOffice.position.set(-14, 3.5, 2);
    sideOffice.castShadow = true;
    g.add(sideOffice);

    // Bottling stainless silos/tanks
    const tankMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.35 }));
    [-6, 0, 6].forEach((tz) => {
      const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 9.5, 16)), tankMat);
      tank.position.set(-13, 4.75, -14 + tz * 0.1);
      tank.castShadow = true;
      g.add(tank);
    });

    // Big glowing Coca-Cola billboards facing West & South
    addSignage(g, textures.cocaColaSign, 16, 4.8, -11.15, 7.2, 0, -Math.PI / 2);
    addSignage(g, textures.cocaColaSign, 16, 4.8, 4, 7.6, 11.15, 0);

    scene.add(g);
    colliders.push({ minX: 98.5, maxX: 129.5, minZ: -75.5, maxZ: -52.5 });
    colliders.push({ minX: 90.5, maxX: 101.5, minZ: -70.5, maxZ: -53.5 });
  }

  // D) СКЛАДИ «МОНОМАХ» at (110, 58)
  {
    const g = new THREE.Group();
    g.position.set(110, 0, 58);

    const yard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(50, 0.06, 46)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#393e46', roughness: 0.88 })),
    );
    yard.position.y = 0.03;
    yard.receiveShadow = true;
    g.add(yard);

    const whMat = trackMat(new THREE.MeshStandardMaterial({
      map: textures.facadeWarehouse,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.68,
      metalness: 0.22,
    }));
    const wh1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26, 8.2, 16)), whMat);
    wh1.position.set(4, 4.1, -9);
    wh1.castShadow = true;
    wh1.receiveShadow = true;
    g.add(wh1);

    const wh2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26, 8.2, 16)), whMat);
    wh2.position.set(4, 4.1, 11);
    wh2.castShadow = true;
    wh2.receiveShadow = true;
    g.add(wh2);

    // Shipping containers & wooden pallets in yard
    const containerColors = ['#1d4ed8', '#b45309', '#15803d'];
    containerColors.forEach((col, i) => {
      const box = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(6.2, 2.7, 2.6)),
        trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 })),
      );
      box.position.set(-16, 1.35, -14 + i * 4.2);
      box.castShadow = true;
      g.add(box);
    });

    addSignage(g, textures.monomakhSign, 14, 3.8, -9.15, 6.2, -9, -Math.PI / 2);
    addSignage(g, textures.monomakhSign, 14, 3.8, -9.15, 6.2, 11, -Math.PI / 2);

    scene.add(g);
    colliders.push({ minX: 100.5, maxX: 127.5, minZ: 40.5, maxZ: 57.5 });
    colliders.push({ minX: 100.5, maxX: 127.5, minZ: 60.5, maxZ: 77.5 });
    colliders.push({ minX: 90.5, maxX: 97.5, minZ: 42, maxZ: 56 });
  }

  // E) МАГАЗИН «АВРОРА» at (-21, 56)
  {
    const g = new THREE.Group();
    g.position.set(-21, 0, 56);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(15, 5.4, 11)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.6 })),
    );
    body.position.y = 2.7;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const redBand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(15.2, 1.2, 11.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })),
    );
    redBand.position.y = 5.0;
    g.add(redBand);

    const glass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.15, 3.2, 6.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2 })),
    );
    glass.position.set(7.52, 1.7, 0);
    g.add(glass);

    addSignage(g, textures.avroraSign, 8.5, 2.3, 7.65, 4.4, 0, Math.PI / 2);
    addSignage(g, textures.avroraSign, 8.5, 2.3, 0, 4.4, -5.65, Math.PI);
    scene.add(g);
    colliders.push({ minX: -28.8, maxX: -13.2, minZ: 50.2, maxZ: 61.8 });
    shopZones.push({
      id: 'avrora',
      name: 'Мультимаркет «Аврора»',
      kind: 'shop',
      x: -12.2,
      z: 56,
      prompt: 'Зайти в «Аврору» (дрібниці та іграшки)',
      line: 'Вітаємо в «Аврорі»! Взяли все потрібне для подорожі селищем!',
      speaker: 'Консультант «Аврора»',
      pitch: 1.28,
    });
  }

  // F) МАГАЗИН «ФОРА» at (-38, 34)
  {
    const g = new THREE.Group();
    g.position.set(-38, 0, 34);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(16, 5.6, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#008837', roughness: 0.65 })),
    );
    body.position.y = 2.8;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const orangeAccent = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(16.2, 1.1, 12.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 })),
    );
    orangeAccent.position.y = 5.1;
    g.add(orangeAccent);

    // Shopping carts bay
    const cartBay = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.2, 1.4, 2.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 })),
    );
    cartBay.position.set(8.2, 0.7, 4.0);
    g.add(cartBay);

    addSignage(g, textures.foraSign, 9.2, 2.4, 8.15, 4.3, 0, Math.PI / 2);
    addSignage(g, textures.foraSign, 9.2, 2.4, 0, 4.3, 6.15, 0);
    scene.add(g);
    colliders.push({ minX: -46.5, maxX: -29.5, minZ: 27.5, maxZ: 40.5 });
    shopZones.push({
      id: 'fora',
      name: 'Супермаркет «Фора»',
      kind: 'shop',
      x: -28.5,
      z: 34,
      prompt: 'Зайти у «Фору» за свіжою випічкою',
      line: 'У «Форі» завжди свіжа піца, круасани і прохолодні напої!',
      speaker: 'Продавець «Фора»',
      pitch: 1.18,
    });
  }

  // G) ВЕЛИКОДИМЕРСЬКИЙ ЛІЦЕЙ at (-40, 72)
  {
    const g = new THREE.Group();
    g.position.set(-40, 0, 72);

    // Main 2-story school building
    const mainBuilding = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(26, 7.8, 14)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 })),
    );
    mainBuilding.position.y = 3.9;
    mainBuilding.castShadow = true;
    mainBuilding.receiveShadow = true;
    g.add(mainBuilding);

    const blueRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(26.6, 0.8, 14.6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.5 })),
    );
    blueRoof.position.y = 8.2;
    g.add(blueRoof);

    // Classroom windows
    for (let floor = 0; floor < 2; floor++) {
      for (let w = -10; w <= 10; w += 3.4) {
        const win = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.6, 1.8, 0.1)),
          trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2 })),
        );
        win.position.set(w, 2.2 + floor * 3.4, -7.06);
        g.add(win);
      }
    }

    // Entrance columns
    [-2.4, 2.4].forEach((cx) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.35, 0.4, 4.5, 12)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })),
      );
      col.position.set(cx, 2.25, -7.8);
      g.add(col);
    });

    // 8m Flagpole with Ukrainian Blue-and-Yellow Flag
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 8.2, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 })),
    );
    pole.position.set(0, 4.1, -12);
    pole.castShadow = true;
    g.add(pole);

    const flagBlue = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.65, 0.04)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#2563eb' })),
    );
    flagBlue.position.set(1.2, 7.8, -12);
    g.add(flagBlue);

    const flagYellow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.65, 0.04)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#facc15' })),
    );
    flagYellow.position.set(1.2, 7.15, -12);
    g.add(flagYellow);

    addSignage(g, textures.lyceumSign, 12.5, 2.8, 0, 5.8, -7.15, Math.PI);
    scene.add(g);
    colliders.push({ minX: -53.5, maxX: -26.5, minZ: 64.5, maxZ: 79.5 });
  }

  // H) ФУТБОЛЬНЕ ПОЛЕ «КОЛОС» at (-90, 56) WITH INTERACTIVE SOCCER BALL
  const soccerBallMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.38, 16, 14)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.soccerBall,
        roughness: 0.35,
        metalness: 0.04,
      }),
    ),
  );
  soccerBallMesh.position.set(-90, 0.38, 56);
  soccerBallMesh.castShadow = true;
  scene.add(soccerBallMesh);

  const soccerBall: SoccerBallState = {
    mesh: soccerBallMesh,
    x: -90,
    y: 0.38,
    z: 56,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 0.38,
    goalTimer: 0,
    score: 0,
  };

  {
    const g = new THREE.Group();
    g.position.set(-90, 0, 56);

    // Green pitch turf (44m x 26m)
    const pitchMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.92, metalness: 0.01 }),
    );
    const pitch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(44, 0.08, 26)), pitchMat);
    pitch.position.y = 0.04;
    pitch.receiveShadow = true;
    g.add(pitch);

    // White pitch line markings
    const lineMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
    // Boundary frame
    const addLine = (w: number, len: number, lx: number, lz: number) => {
      const line = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, len)), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(lx, 0.09, lz);
      g.add(line);
    };
    addLine(42, 0.16, 0, -12);
    addLine(42, 0.16, 0, 12);
    addLine(0.16, 24, -21, 0);
    addLine(0.16, 24, 21, 0);
    // Halfway line & center circle
    addLine(0.16, 24, 0, 0);
    const circle = new THREE.Mesh(trackGeo(new THREE.RingGeometry(4.2, 4.36, 32)), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.09;
    g.add(circle);
    const centerSpot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.35, 16)), lineMat);
    centerSpot.rotation.x = -Math.PI / 2;
    centerSpot.position.y = 0.091;
    g.add(centerSpot);

    // Penalty boxes (West and East)
    [-21, 21].forEach((px) => {
      const dir = px < 0 ? 1 : -1;
      addLine(7.5, 0.16, px + dir * 3.75, -6.5);
      addLine(7.5, 0.16, px + dir * 3.75, 6.5);
      addLine(0.16, 13, px + dir * 7.5, 0);
    });

    // Regulation Goalposts with 3D Nets
    const goalPostMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.75, roughness: 0.25 }),
    );
    const netMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        wireframe: true,
        transparent: true,
        opacity: 0.65,
      }),
    );

    const buildGoal = (gx: number, flipDir: number) => {
      const goalGroup = new THREE.Group();
      goalGroup.position.set(gx, 0, 0);

      // Posts
      [-2.75, 2.75].forEach((pz) => {
        const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.44, 10)), goalPostMat);
        post.position.set(0, 1.22, pz);
        post.castShadow = true;
        goalGroup.add(post);
      });
      // Crossbar
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.16, 5.66)), goalPostMat);
      bar.position.set(0, 2.44, 0);
      goalGroup.add(bar);

      // Rear net box
      const net = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 2.4, 5.5)), netMat);
      net.position.set(flipDir * 0.9, 1.2, 0);
      goalGroup.add(net);

      g.add(goalGroup);
    };
    buildGoal(-21, -1);
    buildGoal(21, 1);

    // Spectator Grandstand Benches
    const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.6 }));
    for (let b = -14; b <= 14; b += 7) {
      const stand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.9, 1.4)), benchMat);
      stand.position.set(b, 0.45, -14.2);
      stand.castShadow = true;
      g.add(stand);
    }

    addSignage(g, textures.kolosSign, 12.0, 2.6, 0, 4.2, -15.2, 0);
    scene.add(g);

    // Colliders for outer stadium fence / benches
    colliders.push({ minX: -113, maxX: -67, minZ: 40.5, maxZ: 42.5 });
    colliders.push({ minX: -113, maxX: -67, minZ: 69.5, maxZ: 71.5 });
  }

  // I) ТЕХНО-МАГАЗИН (ТЕХНОМАРКЕТ + ЗАРЯДКА) moved cleanly to (58, 46) — no overlap!
  {
    const g = new THREE.Group();
    g.position.set(58, 0, 46);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12, 5.2, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.55 })),
    );
    body.position.y = 2.6;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const glass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.15, 3.0, 5.6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.25 })),
    );
    glass.position.set(-6.05, 1.6, 0);
    g.add(glass);

    addSignage(g, textures.technoShopSign, 8.5, 2.2, -6.15, 4.2, 0, -Math.PI / 2);
    addSignage(g, textures.technoShopSign, 8.5, 2.2, 0, 4.2, 5.15, 0);
    scene.add(g);
    colliders.push({ minX: 51.5, maxX: 64.5, minZ: 40.5, maxZ: 51.5 });
    shopZones.push({
      id: 'techno',
      name: 'Техномаркет',
      kind: 'shop',
      x: 50.8,
      z: 46,
      prompt: 'Зайти в Техномаркет (перевірити Wi-Fi та зарядку)',
      line: 'У нас найкращі чохли та швидка зарядка для Redmi! Головний роутер також у Домі героїв.',
      speaker: 'Майстер Техномаркету',
      pitch: 1.0,
    });
  }

  // I2) ВИШКА WI-FI / 5G TELECOM TOWER at (58, 28)
  const wifiTowerBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  const wifiSignalRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  const wifiSignalRings: THREE.Mesh[] = [];
  {
    const g = new THREE.Group();
    g.position.copy(wifiTowerPos);
    const pad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.5, 0.24, 9.5)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 })),
    );
    pad.position.y = 0.12;
    pad.receiveShadow = true;
    g.add(pad);

    const towerSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.38 }));
    const towerRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.35, roughness: 0.45 }));

    // 4 tapered corner legs rising to 34m height
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.19, 34.4, 8));
    [
      [-2.1, -2.1, 0.055, -0.055],
      [2.1, -2.1, 0.055, 0.055],
      [-2.1, 2.1, -0.055, -0.055],
      [2.1, 2.1, -0.055, 0.055],
    ].forEach(([lx, lz, rx, rz]) => {
      const leg = new THREE.Mesh(legGeo, towerSteelMat);
      leg.position.set(lx * 0.65, 17.2, lz * 0.65);
      leg.rotation.x = rx;
      leg.rotation.z = rz;
      leg.castShadow = true;
      g.add(leg);
    });

    // Horizontal lattice rings (alternating red/white aviation markings)
    for (let lvl = 0; lvl < 7; lvl++) {
      const y = 4.5 + lvl * 4.5;
      const w = THREE.MathUtils.lerp(4.0, 1.15, lvl / 6);
      const ring = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w, 0.22, w)),
        lvl % 2 === 1 ? towerRedMat : towerSteelMat,
      );
      ring.position.y = y;
      g.add(ring);
    }

    // 5G sector panels & microwave drum dishes at top
    const panelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }));
    [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
      const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55, 2.2, 0.22)), panelMat);
      p.position.set(Math.sin(ang) * 1.35, 30.8, Math.cos(ang) * 1.35);
      p.rotation.y = ang;
      g.add(p);
    });
    const dish = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 0.32, 16)), panelMat);
    dish.rotation.x = Math.PI / 2;
    dish.position.set(0, 26.5, 1.3);
    g.add(dish);

    // Top spire + blinking red aviation beacon
    const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 4.2, 8)), towerRedMat);
    spire.position.y = 36.2;
    g.add(spire);
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 10)), wifiTowerBeaconMat);
    beacon.position.y = 38.4;
    g.add(beacon);

    // Expanding subtle Wi-Fi signal rings at top
    for (let i = 0; i < 3; i++) {
      const sRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.4, 1.65, 28)), wifiSignalRingMat);
      sRing.rotation.x = -Math.PI / 2;
      sRing.position.y = 34.5;
      g.add(sRing);
      wifiSignalRings.push(sRing);
    }

    // Telecom equipment shelter cabin at base + clear sign
    const cabin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.4, 2.4, 2.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 })),
    );
    cabin.position.set(0, 1.3, 0);
    g.add(cabin);
    addSignage(g, textures.wifiTowerSign, 5.2, 1.4, 0, 2.8, 4.82, 0);
    addSignage(g, textures.wifiTowerSign, 5.2, 1.4, -4.82, 2.8, 0, -Math.PI / 2);

    scene.add(g);
    colliders.push({ minX: wifiTowerPos.x - 2.6, maxX: wifiTowerPos.x + 2.6, minZ: wifiTowerPos.z - 2.6, maxZ: wifiTowerPos.z + 2.6 });
  }

  // J) КАФЕ «КАЛИНА» at (-20, -4)
  {
    const g = new THREE.Group();
    g.position.set(-20, 0, -4);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12, 4.8, 9)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.7 })),
    );
    body.position.y = 2.4;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Wooden outdoor patio terrace
    const deck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.5, 0.12, 8.0)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })),
    );
    deck.position.set(9.5, 0.06, 0);
    deck.receiveShadow = true;
    g.add(deck);

    // Red-and-white umbrellas & cafe tables
    [-2.2, 2.2].forEach((uz) => {
      const pole = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff' })),
      );
      pole.position.set(9.5, 1.25, uz);
      g.add(pole);

      const umbrella = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(1.4, 0.55, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 })),
      );
      umbrella.position.set(9.5, 2.5, uz);
      umbrella.castShadow = true;
      g.add(umbrella);

      const table = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.75, 12)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })),
      );
      table.position.set(9.5, 0.42, uz);
      table.castShadow = true;
      g.add(table);
    });

    addSignage(g, textures.cafeKalynaSign, 7.5, 2.0, 6.15, 3.8, 0, Math.PI / 2);
    scene.add(g);
    colliders.push({ minX: -26.5, maxX: -13.5, minZ: -8.8, maxZ: 0.8 });
  }

  // K) КАФЕ «ДИМЕРСЬКЕ» (Пекарня) at (20, -4)
  {
    const g = new THREE.Group();
    g.position.set(20, 0, -4);
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12, 4.8, 9)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 })),
    );
    body.position.y = 2.4;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    addSignage(g, textures.cafeDymerkaSign, 7.5, 2.0, -6.15, 3.8, 0, -Math.PI / 2);
    scene.add(g);
    colliders.push({ minX: 13.5, maxX: 26.5, minZ: -8.8, maxZ: 0.8 });
  }

  // L) ДИМЕРСЬКИЙ БАЗАР (Market Square) at (28, 78)
  {
    const g = new THREE.Group();
    g.position.set(28, 0, 78);

    // Stone paved market square
    const mPaving = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(32, 0.06, 22)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, roughness: 0.82 })),
    );
    mPaving.position.y = 0.03;
    mPaving.receiveShadow = true;
    g.add(mPaving);

    // 5 Market Stalls with vibrant striped awnings and food crates
    const stallColors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea'];
    const stallXOffsets = [-11, -5.5, 0, 5.5, 11];
    stallXOffsets.forEach((sx, idx) => {
      const stallGroup = new THREE.Group();
      stallGroup.position.set(sx, 0, 0);

      const counter = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.4, 0.88, 1.4)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 })),
      );
      counter.position.y = 0.44;
      counter.castShadow = true;
      stallGroup.add(counter);

      const awning = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.6, 0.12, 2.2)),
        trackMat(new THREE.MeshStandardMaterial({ color: stallColors[idx], roughness: 0.6 })),
      );
      awning.position.set(0, 2.4, 0);
      awning.rotation.x = 0.15;
      awning.castShadow = true;
      stallGroup.add(awning);

      // Wooden produce crates
      const crate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.8, 0.35, 0.6)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 })),
      );
      crate.position.set(-0.8, 1.05, 0.2);
      stallGroup.add(crate);

      // Apples / tomatoes in crate
      const appleColor = idx === 1 ? '#15803d' : idx === 3 ? '#eab308' : '#ef4444';
      const apples = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.12, 6, 6)),
        trackMat(new THREE.MeshStandardMaterial({ color: appleColor, roughness: 0.5 })),
      );
      apples.position.set(-0.8, 1.25, 0.2);
      stallGroup.add(apples);

      g.add(stallGroup);
      colliders.push({ minX: 28 + sx - 1.8, maxX: 28 + sx + 1.8, minZ: 76.8, maxZ: 79.2 });
    });

    addSignage(g, textures.bazaarSign, 11.5, 2.4, 0, 4.4, -9.5, 0);
    scene.add(g);
  }

  // M) БЕЗДОМНІ КОТИКИ (5 Stray Village Cats with quadruped walk, sitting & meow!)
  const cats: StrayCat[] = [
    {
      id: 'cat_1',
      name: 'Мурчик',
      rig: buildCatRig(textures.catTextures[0], textures.contactShadow),
      x: 18,
      z: 50,
      yaw: 0,
      speed: 0.95,
      waypoints: [
        { x: 18, z: 50 },
        { x: 14, z: 54 },
        { x: 14, z: 62 },
        { x: 18, z: 62 },
      ],
      wpIndex: 1,
      isSitting: false,
      stateTimer: 4.5,
      purrTimer: 0,
    },
    {
      id: 'cat_2',
      name: 'Барсик',
      rig: buildCatRig(textures.catTextures[1], textures.contactShadow),
      x: -14,
      z: 32,
      yaw: Math.PI / 2,
      speed: 0.85,
      waypoints: [
        { x: -14, z: 32 },
        { x: -8, z: 36 },
        { x: -8, z: 44 },
        { x: -14, z: 44 },
      ],
      wpIndex: 1,
      isSitting: true,
      stateTimer: 6.0,
      purrTimer: 0,
    },
    {
      id: 'cat_3',
      name: 'Сніжок',
      rig: buildCatRig(textures.catTextures[2], textures.contactShadow),
      x: -30,
      z: 54,
      yaw: -Math.PI / 2,
      speed: 1.0,
      waypoints: [
        { x: -30, z: 54 },
        { x: -26, z: 68 },
        { x: -34, z: 68 },
        { x: -34, z: 54 },
      ],
      wpIndex: 1,
      isSitting: false,
      stateTimer: 5.2,
      purrTimer: 0,
    },
    {
      id: 'cat_4',
      name: 'Рижик',
      rig: buildCatRig(textures.catTextures[0], textures.contactShadow),
      x: 22,
      z: 74,
      yaw: 0,
      speed: 0.88,
      waypoints: [
        { x: 22, z: 74 },
        { x: 32, z: 74 },
        { x: 32, z: 82 },
        { x: 22, z: 82 },
      ],
      wpIndex: 1,
      isSitting: false,
      stateTimer: 4.0,
      purrTimer: 0,
    },
    {
      id: 'cat_5',
      name: 'Васька',
      rig: buildCatRig(textures.catTextures[1], textures.contactShadow),
      x: 20,
      z: -12,
      yaw: Math.PI,
      speed: 0.9,
      waypoints: [
        { x: 20, z: -12 },
        { x: 34, z: -12 },
        { x: 34, z: -15 },
        { x: 20, z: -15 },
      ],
      wpIndex: 1,
      isSitting: true,
      stateTimer: 7.0,
      purrTimer: 0,
    },
  ];
  cats.forEach((cat) => {
    cat.rig.root.position.set(cat.x, 0.04, cat.z);
    scene.add(cat.rig.root);
  });

  // Welcome Billboard "ВЕЛИКА ДИМЕРКА"
  const billboardGroup = new THREE.Group();
  billboardGroup.position.set(11.5, 0, 23.5);
  billboardGroup.rotation.y = -0.35;
  const bbPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.4 }));
  [-2.6, 2.6].forEach((px) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 6.2, 10)), bbPoleMat);
    pole.position.set(px, 3.1, 0);
    pole.castShadow = true;
    billboardGroup.add(pole);
  });
  const bbFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 4.4, 0.35)), bbPoleMat);
  bbFrame.position.y = 6.8;
  bbFrame.castShadow = true;
  billboardGroup.add(bbFrame);
  const bbFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8.0, 4.0)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.cityBillboard, roughness: 0.45, emissive: '#ffffff', emissiveMap: textures.cityBillboard, emissiveIntensity: 0.25 })),
  );
  bbFace.position.set(0, 6.8, 0.19);
  billboardGroup.add(bbFace);
  scene.add(billboardGroup);

  // Central Plaza Fountain
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 0.05, 43);
  const fStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.62, metalness: 0.05 }));
  const fBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.6, 0.75, 24)), fStoneMat);
  fBase.position.y = 0.38;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fountainGroup.add(fBase);
  const fWater = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.75, 3.75, 0.6, 24, 2)), waterMat);
  fWater.position.y = 0.46;
  fountainGroup.add(fWater);
  const fPillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.75, 2.2, 16)), fStoneMat);
  fPillar.position.y = 1.4;
  fPillar.castShadow = true;
  fountainGroup.add(fPillar);
  const fBowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.6, 0.6, 0.5, 20)), fStoneMat);
  fBowl.position.y = 2.4;
  fountainGroup.add(fBowl);
  scene.add(fountainGroup);
  colliders.push({ minX: -4.6, maxX: 4.6, minZ: 38.4, maxZ: 47.6 });

  // Street Lamps
  const streetLampGlows: THREE.MeshBasicMaterial[] = [];
  const streetLampLights: THREE.PointLight[] = [];
  const lampPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.38 }));
  const lampCoords: [number, number, number][] = [
    [-6.6, 8, 1],
    [6.6, 8, -1],
    [-6.6, 28, 1],
    [6.6, 28, -1],
    [-6.6, -8, 1],
    [6.6, -8, -1],
    [-32, 10, 0],
    [32, 10, 0],
    [70, 10, 1],
    [70, -52, 1],
    [70, 52, 1],
    [-62, -86, 0],
  ];
  lampCoords.forEach(([lx, lz, dir], idx) => {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 5.2, 8)), lampPoleMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    lg.add(pole);
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.08, 0.08)), lampPoleMat);
    arm.position.set(dir * 0.45, 5.1, 0);
    lg.add(arm);
    const glowMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fde68a' }));
    streetLampGlows.push(glowMat);
    const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.14, 0.24)), glowMat);
    bulb.position.set(dir * 0.85, 5.02, 0);
    lg.add(bulb);
    if (idx < 2) {
      const pLight = new THREE.PointLight('#ffd28a', 0, 26, 1.8);
      pLight.position.set(dir * 0.85, 4.7, 0);
      lg.add(pLight);
      streetLampLights.push(pLight);
    }
    scene.add(lg);
  });

  // --- 6. 5x5 KM CLOSED RAILWAY LOOP, 4 STATIONS & RANDOMIZED BOARDABLE TRAINS ---
  const railwayLoop = new RailwayLoop();
  const dummy = new THREE.Object3D();

  // Build instanced ballast & sleepers & rails along the full closed 5x5 km loop!
  const railSample: LoopSample = { x: 0, z: 0, yaw: 0, dirX: 1, dirZ: 0 };
  const railStep = 16;
  const railCount = Math.ceil(railwayLoop.totalLen / railStep);
  const segRailGeo = trackGeo(new THREE.BoxGeometry(railStep + 0.5, 0.14, 0.16));
  const segBallastGeo = trackGeo(new THREE.BoxGeometry(railStep + 0.6, 0.14, 6.0));
  const railMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.38 }));
  const ballastMat = trackMat(new THREE.MeshStandardMaterial({
    map: textures.gravel,
    normalMap: textures.gravelNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.94,
    metalness: 0.04,
  }));

  const ballastInst = new THREE.InstancedMesh(segBallastGeo, ballastMat, railCount);
  const railLeftInst = new THREE.InstancedMesh(segRailGeo, railMat, railCount);
  const railRightInst = new THREE.InstancedMesh(segRailGeo, railMat, railCount);

  for (let i = 0; i < railCount; i++) {
    railwayLoop.sample(i * railStep + railStep * 0.5, railSample);
    dummy.position.set(railSample.x, 0.05, railSample.z);
    dummy.rotation.set(0, railSample.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ballastInst.setMatrixAt(i, dummy.matrix);

    const nx = -railSample.dirZ;
    const nz = railSample.dirX;
    dummy.position.set(railSample.x + nx * 0.9, 0.22, railSample.z + nz * 0.9);
    dummy.updateMatrix();
    railLeftInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(railSample.x - nx * 0.9, 0.22, railSample.z - nz * 0.9);
    dummy.updateMatrix();
    railRightInst.setMatrixAt(i, dummy.matrix);
  }
  ballastInst.computeBoundingSphere();
  railLeftInst.computeBoundingSphere();
  railRightInst.computeBoundingSphere();
  ballastInst.receiveShadow = true;
  scene.add(ballastInst, railLeftInst, railRightInst);

  // Detailed sleepers through central village area for high close-up fidelity
  const sleeperCount = 260;
  const sleeperGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.12, 3.2));
  const sleeperMat = trackMat(new THREE.MeshStandardMaterial({ color: '#423022', roughness: 0.9 }));
  const sleeperMesh = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  for (let i = 0; i < sleeperCount; i++) {
    dummy.position.set(-182 + i * 1.4, 0.12, -20);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    sleeperMesh.setMatrixAt(i, dummy.matrix);
  }
  sleeperMesh.computeBoundingSphere();
  sleeperMesh.receiveShadow = true;
  scene.add(sleeperMesh);

  // Helper to build satellite platforms around the 5x5 km railway loop
  const buildStationPlatform = (x: number, z: number, rotY: number, signTex: THREE.Texture) => {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.rotation.y = rotY;
    const plat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(46, 0.44, 5.8)), sidewalkMat);
    plat.position.set(0, 0.22, 6.4);
    plat.receiveShadow = true;
    plat.castShadow = true;
    sg.add(plat);
    const canopy = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(36, 0.25, 4.8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.55, metalness: 0.3 })),
    );
    canopy.position.set(0, 4.1, 6.6);
    canopy.castShadow = true;
    sg.add(canopy);
    [-14, 0, 14].forEach((px) => {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 3.8, 10)), lampPoleMat);
      post.position.set(px, 2.2, 6.6);
      post.castShadow = true;
      sg.add(post);
    });
    const sign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.6, 1.8, 0.24)),
      trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.28 })),
    );
    sign.position.set(0, 4.4, 9.2);
    sg.add(sign);
    scene.add(sg);
  };

  // Central + 3 satellite stations along the 5x5 km railway loop
  buildStationPlatform(28, -20, 0, textures.stationSign);
  buildStationPlatform(900, -20, 0, textures.stationEastSign);
  buildStationPlatform(-900, -20, 0, textures.stationWestSign);
  buildStationPlatform(120, 1640, Math.PI, textures.stationSouthSign);

  const buildGate = (xPos: number, zPos: number, flip: number) => {
    const postGroup = new THREE.Group();
    postGroup.position.set(xPos, 0, zPos);
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.35, 0.45)), lampPoleMat);
    base.position.y = 0.68;
    base.castShadow = true;
    postGroup.add(base);

    const armPivot = new THREE.Group();
    armPivot.position.set(0, 1.15, 0);
    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.4, 0.14, 0.12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })),
    );
    arm.position.x = flip * 3.1;
    armPivot.add(arm);
    for (let s = 0; s < 4; s++) {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.65, 0.15, 0.13)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })),
      );
      stripe.position.x = flip * (1.1 + s * 1.4);
      armPivot.add(stripe);
    }
    postGroup.add(armPivot);
    scene.add(postGroup);
    return armPivot;
  };
  const gateWest = buildGate(-6.3, -15.8, 1);
  const gateEast = buildGate(6.3, -24.2, -1);

  const crossingLightL = trackMat(new THREE.MeshBasicMaterial({ color: '#450a0a' }));
  const crossingLightR = trackMat(new THREE.MeshBasicMaterial({ color: '#450a0a' }));
  [
    [-6.3, -15.8, crossingLightL],
    [6.3, -24.2, crossingLightR],
  ].forEach(([lx, lz, mat]) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8)), lampPoleMat);
    pole.position.set(lx as number, 1.6, lz as number);
    scene.add(pole);
    const lamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 10, 10)), mat as THREE.Material);
    lamp.position.set(lx as number, 3.15, lz as number);
    scene.add(lamp);
  });

  // Randomized multi-type boardable 5x5 km Train System
  const train = buildFullTrainSystem(
    scene,
    railwayLoop,
    gateWest,
    gateEast,
    crossingLightL,
    crossingLightR,
  );

  // --- 7. CEMETERY ("КЛАДБИЩЕ") ON NW EDGE (-105, -92) + 5TH PHOTO MEMORIAL ---
  const cemCenterX = -105;
  const cemCenterZ = -92;
  const cemLawn = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(44, 0.04, 38)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#2f4d2b', roughness: 0.94 })),
  );
  cemLawn.position.set(cemCenterX, 0.02, cemCenterZ);
  cemLawn.receiveShadow = true;
  scene.add(cemLawn);

  const cemPath = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(26, 0.05, 3.8)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.cemeteryPath, roughness: 0.85 })),
  );
  cemPath.position.set(cemCenterX + 10, 0.035, cemCenterZ);
  cemPath.receiveShadow = true;
  scene.add(cemPath);

  const cemCircle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.6, 5.6, 0.05, 24)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.cemeteryPath, roughness: 0.82 })),
  );
  cemCircle.position.set(cemCenterX, 0.038, cemCenterZ);
  cemCircle.receiveShadow = true;
  scene.add(cemCircle);

  const fenceIronMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e2430', metalness: 0.65, roughness: 0.45 }));
  const fenceStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.78 }));
  const addFenceSeg = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const seg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 1.45, 0.16)), fenceIronMat);
    seg.position.set((x1 + x2) * 0.5, 0.85, (z1 + z2) * 0.5);
    seg.rotation.y = -Math.atan2(dz, dx);
    seg.castShadow = true;
    scene.add(seg);
    colliders.push({
      minX: Math.min(x1, x2) - 0.35,
      maxX: Math.max(x1, x2) + 0.35,
      minZ: Math.min(z1, z2) - 0.35,
      maxZ: Math.max(z1, z2) + 0.35,
    });
  };
  addFenceSeg(cemCenterX - 22, cemCenterZ - 19, cemCenterX + 22, cemCenterZ - 19);
  addFenceSeg(cemCenterX - 22, cemCenterZ + 19, cemCenterX + 22, cemCenterZ + 19);
  addFenceSeg(cemCenterX - 22, cemCenterZ - 19, cemCenterX - 22, cemCenterZ + 19);
  addFenceSeg(cemCenterX + 22, cemCenterZ - 19, cemCenterX + 22, cemCenterZ - 3.2);
  addFenceSeg(cemCenterX + 22, cemCenterZ + 3.2, cemCenterX + 22, cemCenterZ + 19);

  [-3.2, 3.2].forEach((dz) => {
    const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 3.2, 0.95)), fenceStoneMat);
    pillar.position.set(cemCenterX + 22, 1.6, cemCenterZ + dz);
    pillar.castShadow = true;
    scene.add(pillar);
  });
  const archTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.55, 7.2)), fenceStoneMat);
  archTop.position.set(cemCenterX + 22, 3.35, cemCenterZ);
  archTop.castShadow = true;
  scene.add(archTop);

  const stoneGravMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.08 }));
  const graveOffsets: [number, number][] = [
    [-12, -11], [-6, -11], [4, -11], [10, -11],
    [-12, 11], [-6, 11], [4, 11], [10, 11],
    [-14, -3], [-14, 4],
  ];
  graveOffsets.forEach(([ox, oz]) => {
    const gx = cemCenterX + ox;
    const gz = cemCenterZ + oz;
    const gBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.22, 1.8)), stoneGravMat);
    gBase.position.set(gx, 0.12, gz);
    gBase.castShadow = true;
    scene.add(gBase);
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 1.15, 0.22)), stoneGravMat);
    slab.position.set(gx, 0.78, gz - 0.65);
    slab.castShadow = true;
    scene.add(slab);
    colliders.push({ minX: gx - 0.65, maxX: gx + 0.65, minZ: gz - 1.0, maxZ: gz + 1.0 });
  });

  const memorialPos = new THREE.Vector3(cemCenterX - 2, 0, cemCenterZ);
  const memGroup = new THREE.Group();
  memGroup.position.copy(memorialPos);
  memGroup.rotation.y = Math.PI / 2;

  const graniteMat = trackMat(new THREE.MeshPhysicalMaterial({
    map: textures.granite,
    normalMap: textures.graniteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.32,
  }));
  const goldTrimMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#c8a96e',
    metalness: 0.78,
    roughness: 0.3,
  }));

  const step1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.22, 2.4)), graniteMat);
  step1.position.y = 0.11;
  step1.castShadow = true;
  step1.receiveShadow = true;
  memGroup.add(step1);

  const step2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.24, 1.2)), graniteMat);
  step2.position.set(0, 0.34, -0.35);
  step2.castShadow = true;
  memGroup.add(step2);

  const stele = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 2.15, 0.32)), graniteMat);
  stele.position.set(0, 1.52, -0.45);
  stele.castShadow = true;
  memGroup.add(stele);

  const steleCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.78, 0.78, 0.32, 20, 1, false, 0, Math.PI)), graniteMat);
  steleCap.rotation.z = Math.PI / 2;
  steleCap.rotation.y = Math.PI / 2;
  steleCap.position.set(0, 2.58, -0.45);
  steleCap.castShadow = true;
  memGroup.add(steleCap);

  const memorialPortraitTex = createMemorialPortraitTexture(MEMORIAL_PHOTO_URL, maxAniso);
  extraTextures.push(memorialPortraitTex);
  const portraitFrame = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 28)), goldTrimMat);
  portraitFrame.rotation.x = Math.PI / 2;
  portraitFrame.scale.set(0.92, 1, 1.06);
  portraitFrame.position.set(0, 2.02, -0.27);
  memGroup.add(portraitFrame);

  const portraitPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.78, 0.86)),
    trackMat(new THREE.MeshStandardMaterial({ map: memorialPortraitTex, roughness: 0.38, metalness: 0.04 })),
  );
  portraitPlate.position.set(0, 2.02, -0.242);
  memGroup.add(portraitPlate);

  const plaqueMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.22, 0.62)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.memorialPlaque, roughness: 0.38 })),
  );
  plaqueMesh.position.set(0, 1.08, -0.285);
  memGroup.add(plaqueMesh);

  const candleFlames: THREE.Mesh[] = [];
  const candleGlassMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.25, transparent: true, opacity: 0.85 }));
  const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
  [-0.68, 0.68].forEach((cx) => {
    const lantern = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 10)), candleGlassMat);
    lantern.position.set(cx, 0.56, 0.05);
    memGroup.add(lantern);
    const flame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.035, 0.11, 8)), flameMat);
    flame.position.set(cx, 0.7, 0.05);
    memGroup.add(flame);
    candleFlames.push(flame);
  });

  const candleLight = new THREE.PointLight('#ffaa44', 1.4, 8, 1.8);
  candleLight.position.set(0, 1.1, 0.35);
  memGroup.add(candleLight);

  const memorialFlowersGroup = new THREE.Group();
  memorialFlowersGroup.position.set(0, 0.25, 0.55);
  memorialFlowersGroup.visible = false;
  const stemMat = trackMat(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }));
  const petalColors = ['#e11d48', '#f59e0b', '#f8fafc', '#fb7185'];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const r = 0.12 + (i % 3) * 0.09;
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 0.32, 6)), stemMat);
    stem.position.set(Math.cos(angle) * r, 0.12, Math.sin(angle) * r * 0.6);
    stem.rotation.z = (Math.random() - 0.5) * 0.3;
    memorialFlowersGroup.add(stem);
    const bloom = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.065, 8, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: petalColors[i % petalColors.length], roughness: 0.6 })),
    );
    bloom.position.set(Math.cos(angle) * r, 0.28, Math.sin(angle) * r * 0.6);
    memorialFlowersGroup.add(bloom);
  }
  memGroup.add(memorialFlowersGroup);

  scene.add(memGroup);
  colliders.push({
    minX: memorialPos.x - 1.35,
    maxX: memorialPos.x + 1.35,
    minZ: memorialPos.z - 1.5,
    maxZ: memorialPos.z + 1.5,
  });

  // --- 8. INSTANCED TREES ---
  const treePositions: { x: number; z: number; scale: number; cypress: boolean }[] = [];
  for (let x = cemCenterX - 19; x <= cemCenterX + 19; x += 7.5) {
    treePositions.push({ x, z: cemCenterZ - 17, scale: 1.15, cypress: true });
    treePositions.push({ x, z: cemCenterZ + 17, scale: 1.1, cypress: true });
  }
  for (let i = 0; i < 84; i++) {
    const angle = (i / 84) * Math.PI * 2;
    const radius = 136 + (i % 4) * 14;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (Math.abs(tz + 20) > 8 && tz < 105) {
      treePositions.push({ x: tx, z: tz, scale: 1.0 + (i % 4) * 0.18, cypress: i % 3 === 0 });
    }
  }
  // Outer 5x5 km forest groves (InstancedMesh — ultra fast on Redmi!)
  for (let i = 0; i < 320; i++) {
    const seedA = Math.sin(i * 12.9898) * 43758.5453;
    const seedB = Math.sin(i * 78.233 + 1.5) * 43758.5453;
    const rx = (seedA - Math.floor(seedA)) * 2 - 1;
    const rz = (seedB - Math.floor(seedB)) * 2 - 1;
    const tx = rx * 2150;
    const tz = rz * 2150;
    // Keep clear of village center, roads, and railway tracks
    const inVillage = Math.abs(tx) < 195 && Math.abs(tz) < 165;
    const onRoad =
      Math.abs(tx) < 18 ||
      Math.abs(tz - 16) < 18 ||
      Math.abs(tz - 1620) < 22 ||
      Math.abs(tx - 1050) < 18 ||
      Math.abs(tx + 1050) < 18;
    const onRail =
      Math.abs(tz + 20) < 18 ||
      Math.abs(tz - 1640) < 18 ||
      Math.abs(tx - 1950) < 18 ||
      Math.abs(tx + 1950) < 18;
    if (!inVillage && !onRoad && !onRail) {
      treePositions.push({
        x: tx,
        z: tz,
        scale: 1.2 + (i % 5) * 0.25,
        cypress: i % 2 === 0,
      });
    }
  }
  [
    [-9.5, 4], [9.5, 4], [-9.5, 28], [9.5, 28], [-9.5, 58], [9.5, 58],
    [-28, 22], [28, 22], [58, 22], [58, -42], [-44, 24], [-44, -44],
  ].forEach(([tx, tz]) => {
    treePositions.push({ x: tx, z: tz, scale: 0.92, cypress: false });
  });

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.32, 2.2, 7));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92 }));
  const canopyGeo = trackGeo(new THREE.ConeGeometry(1.65, 3.6, 8));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1f4d2c', roughness: 0.86 }));
  const snowCapGeo = trackGeo(new THREE.ConeGeometry(1.22, 1.55, 8));
  const snowCapMat = trackMat(new THREE.MeshStandardMaterial({ color: '#edf4fc', roughness: 0.82, metalness: 0.02 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const canopyUpper = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, treePositions.length);
  const cColor = new THREE.Color();

  treePositions.forEach((tp, idx) => {
    dummy.rotation.set(0, (idx * 1.1) % (Math.PI * 2), 0);
    dummy.position.set(tp.x, 1.1 * tp.scale, tp.z);
    dummy.scale.set(tp.scale, tp.scale, tp.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    const cyScaleX = tp.cypress ? tp.scale * 0.68 : tp.scale * 1.15;
    const cyScaleY = tp.cypress ? tp.scale * 1.25 : tp.scale * 0.92;
    dummy.position.set(tp.x, (2.2 + 1.2 * cyScaleY / tp.scale) * tp.scale, tp.z);
    dummy.scale.set(cyScaleX, cyScaleY, cyScaleX);
    dummy.updateMatrix();
    canopies.setMatrixAt(idx, dummy.matrix);

    // Upper pine tier
    dummy.position.set(tp.x, (3.4 + 1.45 * cyScaleY / tp.scale) * tp.scale, tp.z);
    dummy.scale.set(cyScaleX * 0.72, cyScaleY * 0.8, cyScaleX * 0.72);
    dummy.updateMatrix();
    canopyUpper.setMatrixAt(idx, dummy.matrix);

    // Crisp winter snow cap resting on upper pine tier
    dummy.position.set(tp.x, (4.35 + 1.5 * cyScaleY / tp.scale) * tp.scale, tp.z);
    dummy.scale.set(cyScaleX * 0.76, cyScaleY * 0.65, cyScaleX * 0.76);
    dummy.updateMatrix();
    snowCaps.setMatrixAt(idx, dummy.matrix);

    cColor.setHSL(0.35 + (idx % 5) * 0.014, 0.36, tp.cypress ? 0.19 : 0.23 + (idx % 3) * 0.025);
    canopies.setColorAt(idx, cColor);
    canopyUpper.setColorAt(idx, cColor);

    if (Math.abs(tp.x) < 130 && Math.abs(tp.z) < 120) {
      colliders.push({
        minX: tp.x - 0.55,
        maxX: tp.x + 0.55,
        minZ: tp.z - 0.55,
        maxZ: tp.z + 0.55,
      });
    }
  });
  dummy.rotation.set(0, 0, 0);
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  canopyUpper.computeBoundingSphere();
  snowCaps.computeBoundingSphere();
  trunks.castShadow = !isMobile;
  canopies.castShadow = true;
  canopyUpper.castShadow = !isMobile;
  scene.add(trunks, canopies, canopyUpper, snowCaps);

  // --- 8b. ULTRA-RICH WINTER VILLAGE DETAIL PACK (GPU-INSTANCED, LOW DRAW CALLS) ---
  const snowDriftMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#eef4fc', roughness: 0.88, metalness: 0.02 }),
  );
  // 1) Sculpted snowdrifts lining roads, sidewalks & yards (440 mounds)
  const driftGeo = trackGeo(new THREE.SphereGeometry(1.0, 9, 6));
  const driftCount = 440;
  const drifts = new THREE.InstancedMesh(driftGeo, snowDriftMat, driftCount);
  for (let i = 0; i < driftCount; i++) {
    const s1 = Math.sin(i * 91.37) * 43758.5453;
    const s2 = Math.sin(i * 47.19 + 3.1) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    let dx = 0;
    let dz = 0;
    if (i < 160) {
      // Along central N-S avenue curbs
      dx = (i % 2 === 0 ? -1 : 1) * (6.9 + r1 * 1.6);
      dz = -95 + r2 * 225;
      if (Math.abs(dz - 10.5) < 7.5 || Math.abs(dz + 20) < 6.5) dz += 16;
    } else if (i < 280) {
      // Along E-W road curbs
      dx = -130 + r1 * 260;
      dz = 10.5 + (i % 2 === 0 ? -1 : 1) * (6.9 + r2 * 1.8);
      if (Math.abs(dx) < 8) dx += 18;
    } else {
      // Village yards & railway embankment
      dx = (r1 - 0.5) * 280;
      dz = (r2 - 0.5) * 220;
      if (Math.abs(dx) < 6.8 || Math.abs(dz - 10.5) < 6.8 || Math.abs(dz + 20) < 4.5) {
        dx += 16;
      }
    }
    const sx = 1.1 + (i % 5) * 0.45;
    const sy = 0.16 + (i % 3) * 0.08;
    const sz = 0.8 + (i % 4) * 0.35;
    dummy.position.set(dx, sy * 0.35, dz);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, r1 * Math.PI, 0);
    dummy.updateMatrix();
    drifts.setMatrixAt(i, dummy.matrix);
  }
  drifts.receiveShadow = true;
  drifts.computeBoundingSphere();
  scene.add(drifts);

  // 2) Wooden winter village fence posts along plots (240 posts)
  const fenceGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.05, 0.14));
  const fenceMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b4c32', roughness: 0.9 }));
  const fenceLines: [number, number, number, number][] = [
    [-46, 20, -46, 62],
    [34, 24, 34, 68],
    [-40, -34, -8, -34],
    [14, -34, 54, -34],
    [-16, 42, -16, 68],
    [38, -42, 66, -42],
  ];
  const fenceCoords: [number, number][] = [];
  fenceLines.forEach(([x1, z1, x2, z2]) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.floor(len / 2.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      fenceCoords.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  });
  const fencePosts = new THREE.InstancedMesh(fenceGeo, fenceMat, fenceCoords.length);
  const fenceSnow = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.08, 0.18)),
    snowDriftMat,
    fenceCoords.length,
  );
  fenceCoords.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, 0.52, fz);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fencePosts.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(fx, 1.08, fz);
    dummy.updateMatrix();
    fenceSnow.setMatrixAt(idx, dummy.matrix);
  });
  fencePosts.computeBoundingSphere();
  fenceSnow.computeBoundingSphere();
  scene.add(fencePosts, fenceSnow);

  // 3) Roadside reflective bollards with red winter caps (180 bollards)
  const bollardCoords: [number, number][] = [];
  for (let z = -120; z <= 140; z += 14) {
    if (Math.abs(z - 10.5) < 8 || Math.abs(z + 20) < 6) continue;
    bollardCoords.push([-5.9, z], [5.9, z]);
  }
  for (let x = -140; x <= 140; x += 14) {
    if (Math.abs(x) < 7.5 || Math.abs(x - 71) < 6) continue;
    bollardCoords.push([x, 4.9], [x, 16.1]);
  }
  for (let z = 180; z <= 1500; z += 85) {
    bollardCoords.push([-5.9, z], [5.9, z]);
  }
  const bollardBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 }));
  const bollardCapMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  const bollards = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.86, 6)),
    bollardBodyMat,
    bollardCoords.length,
  );
  const bollardCaps = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 6)),
    bollardCapMat,
    bollardCoords.length,
  );
  bollardCoords.forEach(([bx, bz], idx) => {
    dummy.position.set(bx, 0.43, bz);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bollards.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(bx, 0.78, bz);
    dummy.updateMatrix();
    bollardCaps.setMatrixAt(idx, dummy.matrix);
  });
  bollards.computeBoundingSphere();
  bollardCaps.computeBoundingSphere();
  scene.add(bollards, bollardCaps);

  // 4) Festive winter fairy-light garland bulbs across central avenue
  const garlandZ = [-14, 4, 22, 40, 58];
  const bulbsPerLine = 14;
  const totalBulbs = garlandZ.length * bulbsPerLine;
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.11, 6, 5));
  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const garlandBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: '#1e293b', transparent: true, opacity: 0.6 }));
  const bulbPalette = [new THREE.Color('#fde047'), new THREE.Color('#38bdf8'), new THREE.Color('#fb7185'), new THREE.Color('#6ee7b7')];
  let bIdx = 0;
  garlandZ.forEach((gz) => {
    const wirePts: THREE.Vector3[] = [];
    for (let i = 0; i < bulbsPerLine; i++) {
      const t = i / (bulbsPerLine - 1);
      const bx = -6.2 + t * 12.4;
      const sag = Math.sin(t * Math.PI) * 0.85;
      const by = 5.45 - sag;
      wirePts.push(new THREE.Vector3(bx, by + 0.08, gz));
      dummy.position.set(bx, by, gz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      garlandBulbs.setMatrixAt(bIdx, dummy.matrix);
      garlandBulbs.setColorAt(bIdx, bulbPalette[bIdx % bulbPalette.length]);
      bIdx++;
    }
    const wGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(wirePts));
    scene.add(new THREE.Line(wGeo, wireMat));
  });
  garlandBulbs.computeBoundingSphere();
  scene.add(garlandBulbs);

  // 5) Detailed winter snowmen in yards & central square (8 snowmen)
  const carrotMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 }));
  const scarfRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 }));
  const scarfBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.7 }));
  const coalMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 }));
  const hatGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 8));
  const snowmanSpots: [number, number, number][] = [
    [9.2, 24.5, 0.6],
    [13.5, 53.5, -0.4],
    [-9.5, 34.5, 1.2],
    [22.5, 48.0, 2.1],
    [-19.5, 56.0, 0.2],
    [53.0, 31.0, -1.0],
    [16.0, -11.5, 0.0],
    [-58.0, -76.0, 0.8],
  ];
  snowmanSpots.forEach(([sx, sz, sYaw], idx) => {
    const sm = new THREE.Group();
    sm.position.set(sx, 0, sz);
    sm.rotation.y = sYaw;
    const b1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 10, 8)), snowDriftMat);
    b1.position.y = 0.4;
    const b2 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.34, 10, 8)), snowDriftMat);
    b2.position.y = 1.02;
    const b3 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), snowDriftMat);
    b3.position.y = 1.48;
    const scarf = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.22, 0.06, 6, 10)),
      idx % 2 === 0 ? scarfRedMat : scarfBlueMat,
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.28;
    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.045, 0.24, 6)), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.48, 0.28);
    const hat = new THREE.Mesh(hatGeo, coalMat);
    hat.position.y = 1.78;
    const e1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 6, 5)), coalMat);
    e1.position.set(-0.08, 1.54, 0.2);
    const e2 = e1.clone();
    e2.position.x = 0.08;
    sm.add(b1, b2, b3, scarf, nose, hat, e1, e2);
    scene.add(sm);
  });

  // 6) Snow-dusted wooden benches along avenue, square & station platform (12 benches)
  const benchSeatGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.09, 0.52));
  const benchBackGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.48, 0.08));
  const benchLegGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.45, 0.46));
  const benchSnowGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.05, 0.48));
  const benchSpots: [number, number, number][] = [
    [-7.6, 18, Math.PI / 2],
    [7.6, 18, -Math.PI / 2],
    [-7.6, 38, Math.PI / 2],
    [7.6, 38, -Math.PI / 2],
    [12, -13.2, 0],
    [34, -13.2, 0],
    [-16, 20, Math.PI],
    [16, 20, Math.PI],
    [-68, -80, 0],
    [-74, -80, 0],
    [52, 22, -Math.PI / 2],
    [60, 44, Math.PI / 2],
  ];
  benchSpots.forEach(([bx, bz, bYaw]) => {
    const bg = new THREE.Group();
    bg.position.set(bx, bz === -13.2 ? 0.4 : 0, bz);
    bg.rotation.y = bYaw;
    const seat = new THREE.Mesh(benchSeatGeo, fenceMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(benchBackGeo, fenceMat);
    back.position.set(0, 0.72, -0.22);
    const l1 = new THREE.Mesh(benchLegGeo, coalMat);
    l1.position.set(-0.7, 0.22, 0);
    const l2 = l1.clone();
    l2.position.x = 0.7;
    const sn = new THREE.Mesh(benchSnowGeo, snowDriftMat);
    sn.position.y = 0.51;
    bg.add(seat, back, l1, l2, sn);
    scene.add(bg);
  });

  // 7) Village chimney origins (rendered via 100% GPU smoke particles inside worldExtras)
  const chimneyOrigins: [number, number, number][] = [
    [20, 7.6, 56],
    [-22, 7.2, 54],
    [22, 7.2, 28],
    [-22, 7.2, 32],
    [-24, 7.4, -38],
    [26, 7.4, -38],
  ];

  // --- 9. CARS (PARKED + NPC TRAFFIC + POLICE CRUISERS + COCA-COLA TRUCK) ---
  const cars: DriveableCar[] = [];
  const buildCar = (opts: {
    id: string;
    name: string;
    kind: 'civilian' | 'police' | 'truck';
    paintHex: string;
    x: number;
    z: number;
    yaw: number;
    npcDriverActive?: boolean;
    route?: { x: number; z: number }[];
    cruiseSpeed?: number;
  }): DriveableCar => {
    const g = new THREE.Group();
    g.position.set(opts.x, 0, opts.z);
    g.rotation.y = opts.yaw;

    const isPolice = opts.kind === 'police';
    const isTruck = opts.kind === 'truck';

    const paintMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isPolice ? '#f8fafc' : opts.paintHex,
        metalness: 0.45,
        roughness: 0.32,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      }),
    );
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0f172a',
        metalness: 0.1,
        roughness: 0.2,
        transparent: true,
        opacity: 0.78,
      }),
    );
    const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 }));
    const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.25 }));
    const headlights = trackMat(new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
    const taillights = trackMat(new THREE.MeshBasicMaterial({ color: '#ef4444' }));

    const bodyW = isTruck ? 2.25 : 2.05;
    const bodyL = isTruck ? 5.6 : 4.35;

    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bodyW, 0.7, bodyL)), paintMat);
    lower.position.y = 0.68;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    if (isTruck) {
      // Coca-Cola red cargo box + cab
      const cargo = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(2.3, 1.85, 3.6)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })),
      );
      cargo.position.set(0, 1.65, -0.85);
      cargo.castShadow = true;
      g.add(cargo);
      addSignage(g, textures.cocaColaSign, 3.1, 1.2, 1.17, 1.72, -0.85, Math.PI / 2);
      addSignage(g, textures.cocaColaSign, 3.1, 1.2, -1.17, 1.72, -0.85, -Math.PI / 2);

      const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.4, 1.6)), paintMat);
      cab.position.set(0, 1.45, 1.85);
      g.add(cab);
      const ws = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.65, 0.1)), glassMat);
      ws.position.set(0, 1.62, 2.66);
      g.add(ws);
    } else {
      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.58, 2.15)), glassMat);
      cabin.position.set(0, 1.28, -0.2);
      cabin.castShadow = true;
      g.add(cabin);

      const roofMat = isPolice
        ? trackMat(new THREE.MeshStandardMaterial({ color: '#0f2347', roughness: 0.4 }))
        : paintMat;
      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.08, 1.85)), roofMat);
      roof.position.set(0, 1.58, -0.22);
      g.add(roof);

      if (isPolice) {
        const stripe = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(2.08, 0.25, 2.2)),
          trackMat(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 })),
        );
        stripe.position.set(0, 0.72, 0);
        g.add(stripe);
      }
    }

    // Swinging driver-side door ("відкривання дверей") for realistic carjacking animation
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-bodyW * 0.5 - 0.02, 0.82, 0.82);
    const doorPanel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.58, 1.16)),
      paintMat,
    );
    doorPanel.position.set(0, 0, -0.58);
    doorPivot.add(doorPanel);
    const doorGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.06, 0.34, 0.96)),
      glassMat,
    );
    doorGlass.position.set(0, 0.44, -0.58);
    doorPivot.add(doorGlass);
    const doorHandle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.06, 0.22)),
      tireMat,
    );
    doorHandle.position.set(-0.02, 0.08, -0.95);
    doorPivot.add(doorHandle);
    g.add(doorPivot);

    let sirenRed: THREE.MeshBasicMaterial | undefined;
    let sirenBlue: THREE.MeshBasicMaterial | undefined;
    if (isPolice) {
      sirenRed = trackMat(new THREE.MeshBasicMaterial({ color: '#7f1d1d' }));
      sirenBlue = trackMat(new THREE.MeshBasicMaterial({ color: '#1e3a8a' }));
      const barBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.1, 0.34)), tireMat);
      barBase.position.set(0, 1.66, -0.1);
      g.add(barBase);
      const rLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.16, 0.3)), sirenRed);
      rLight.position.set(-0.32, 1.74, -0.1);
      g.add(rLight);
      const bLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.16, 0.3)), sirenBlue);
      bLight.position.set(0.32, 1.74, -0.1);
      g.add(bLight);
    }

    // Visible NPC driver silhouette inside cabin when npcDriverActive
    let driverMesh: THREE.Group | null = null;
    if (opts.npcDriverActive || isPolice) {
      driverMesh = new THREE.Group();
      const dHead = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.18, 10, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#e5b8a4', roughness: 0.75 })),
      );
      dHead.position.set(-0.36, 1.32, 0.08);
      driverMesh.add(dHead);
      if (isPolice) {
        const dCap = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.2, 0.18, 0.1, 10)),
          tireMat,
        );
        dCap.position.set(-0.36, 1.48, 0.08);
        driverMesh.add(dCap);
      }
      g.add(driverMesh);
      if (!opts.npcDriverActive) {
        driverMesh.visible = false;
      }
    }

    const fBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bodyW + 0.04, 0.22, 0.22)), tireMat);
    fBumper.position.set(0, 0.42, bodyL * 0.5);
    g.add(fBumper);
    const rBumper = fBumper.clone();
    rBumper.position.z = -bodyL * 0.5;
    g.add(rBumper);

    [-0.7, 0.7].forEach((lx) => {
      const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.16, 0.06)), headlights);
      hl.position.set(lx, 0.72, bodyL * 0.5 + 0.02);
      g.add(hl);
      const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.16, 0.06)), taillights);
      tl.position.set(lx, 0.74, -bodyL * 0.5 - 0.02);
      g.add(tl);
    });

    const wheels: THREE.Group[] = [];
    const frontPivots: THREE.Group[] = [];
    const tGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16));
    tGeo.rotateZ(Math.PI / 2);
    const rGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.27, 10));
    rGeo.rotateZ(Math.PI / 2);

    const axleZ = isTruck ? 1.8 : 1.38;
    [
      [-0.96, axleZ, true],
      [0.96, axleZ, true],
      [-0.96, -axleZ, false],
      [0.96, -axleZ, false],
    ].forEach(([wx, wz, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx as number, 0.36, wz as number);
      const wGroup = new THREE.Group();
      wGroup.add(new THREE.Mesh(tGeo, tireMat));
      wGroup.add(new THREE.Mesh(rGeo, rimMat));
      pivot.add(wGroup);
      g.add(pivot);
      wheels.push(wGroup);
      if (isFront) frontPivots.push(pivot);
    });

    scene.add(g);
    return {
      id: opts.id,
      name: opts.name,
      kind: opts.kind,
      group: g,
      wheels,
      frontPivots,
      doorPivot,
      doorOpenTarget: 0,
      x: opts.x,
      z: opts.z,
      yaw: opts.yaw,
      speed: 0,
      steer: 0,
      headlights,
      npcDriverActive: Boolean(opts.npcDriverActive),
      driverMesh,
      route: opts.route || [],
      routeIdx: 0,
      cruiseSpeed: opts.cruiseSpeed || 10.5,
      sirenRed,
      sirenBlue,
      policeChasing: false,
      homeX: opts.x,
      homeZ: opts.z,
      homeYaw: opts.yaw,
    };
  };

  // Helper to build a sleek 3D BMX / Mountain Bicycle ("велік" for wheelies & stunts!)
  const buildBike = (id: string, name: string, colorHex: string, x: number, z: number, yaw: number): DriveableCar => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    const bodyPitchGroup = new THREE.Group();
    bodyPitchGroup.position.set(0, 0.36, -0.58); // pivot at rear wheel axle for authentic wheelies!
    g.add(bodyPitchGroup);

    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.72 }));
    const blackMat = trackMat(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.65, metalness: 0.25 }));
    const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 }));
    const headlights = trackMat(new THREE.MeshBasicMaterial({ color: '#fef9c3' }));

    const wheelGeo = trackGeo(new THREE.TorusGeometry(0.34, 0.045, 8, 20));
    wheelGeo.rotateY(Math.PI / 2);
    const rimGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.02, 6, 16));
    rimGeo.rotateY(Math.PI / 2);
    const wheels: THREE.Group[] = [];
    const frontPivots: THREE.Group[] = [];

    [0, 1.16].forEach((wz, idx) => {
      const wGroup = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, blackMat);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      wGroup.add(tire, rim);
      // Spoke bar so wheel rotation reads clearly
      const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.56, 0.02)), chromeMat);
      wGroup.add(spoke);
      if (idx === 1) {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, wz);
        pivot.add(wGroup);
        bodyPitchGroup.add(pivot);
        frontPivots.push(pivot);
      } else {
        wGroup.position.set(0, 0, wz);
        bodyPitchGroup.add(wGroup);
      }
      wheels.push(wGroup);
    });

    // Tubular frame
    const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.05, 0.72)), frameMat);
    topBar.position.set(0, 0.54, 0.62);
    topBar.rotation.x = -0.14;
    const downBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.82)), frameMat);
    downBar.position.set(0, 0.34, 0.68);
    downBar.rotation.x = -0.55;
    const seatPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 0.62, 8)), chromeMat);
    seatPost.position.set(0, 0.44, 0.28);
    seatPost.rotation.x = -0.22;
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.06, 0.28)), blackMat);
    seat.position.set(0, 0.76, 0.22);
    const fork = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8)), chromeMat);
    fork.position.set(0, 0.34, 1.06);
    fork.rotation.x = -0.26;
    const handlebar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8)), blackMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 0.82, 0.96);
    const bLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.07, 0.08)), headlights);
    bLight.position.set(0, 0.74, 1.04);
    bodyPitchGroup.add(topBar, downBar, seatPost, seat, fork, handlebar, bLight);

    scene.add(g);
    return {
      id,
      name,
      kind: 'bike',
      group: g,
      wheels,
      frontPivots,
      bodyPitchGroup,
      x,
      z,
      yaw,
      speed: 0,
      steer: 0,
      wheeliePitch: 0,
      hopY: 0,
      hopVy: 0,
      headlights,
      npcDriverActive: false,
      driverMesh: null,
      route: [],
      routeIdx: 0,
      cruiseSpeed: 0,
      homeX: x,
      homeZ: z,
      homeYaw: yaw,
    };
  };

  // 4 Parked player cars + Coca-Cola Truck + 2 Stunt BMX Bicycles ("веліки")
  cars.push(
    buildCar({ id: 'car_sunset', name: 'Спорткар «Димерка GT»', kind: 'civilian', paintHex: '#e85d3f', x: -4.2, z: 27, yaw: Math.PI }),
    buildCar({ id: 'car_ocean', name: 'Седан «Вокзальний»', kind: 'civilian', paintHex: '#0284c7', x: 12, z: 12.2, yaw: -Math.PI / 2 }),
    buildCar({ id: 'car_coca', name: 'Фургон «Coca-Cola»', kind: 'truck', paintHex: '#dc2626', x: 86, z: -64, yaw: Math.PI }),
    buildCar({ id: 'car_gold', name: 'Купе «Мономах»', kind: 'civilian', paintHex: '#d97706', x: 86, z: 62, yaw: 0 }),
    buildBike('bike_plaza', 'BMX «Димерка Трюк»', '#22c55e', 6.5, 30.5, Math.PI * 0.75),
    buildBike('bike_home', 'Велік «Зимовий»', '#38bdf8', 16.5, 51.0, Math.PI),
  );

  // 4 Active NPC-driven traffic cars cruising through Велика Димерка!
  const mainLoop = [
    { x: 3.2, z: 74.5 },
    { x: 72.5, z: 74.5 },
    { x: 72.5, z: 19.2 },
    { x: 3.2, z: 19.2 },
  ];
  const westLoop = [
    { x: -3.2, z: 12.8 },
    { x: -53.2, z: 12.8 },
    { x: -53.2, z: 74.5 },
    { x: -3.2, z: 74.5 },
  ];
  const northLoop = [
    { x: 3.2, z: 12.8 },
    { x: 3.2, z: -88.5 },
    { x: -52.8, z: -88.5 },
    { x: -52.8, z: 12.8 },
  ];
  const eastHighway = [
    { x: 79.2, z: -85 },
    { x: 79.2, z: 74.5 },
    { x: 72.8, z: 74.5 },
    { x: 72.8, z: -85 },
  ];

  cars.push(
    buildCar({ id: 'npc_car_1', name: 'Хетчбек «Копієчка»', kind: 'civilian', paintHex: '#10b981', x: 3.2, z: 45, yaw: 0, npcDriverActive: true, route: mainLoop, cruiseSpeed: 9.8 }),
    buildCar({ id: 'npc_car_2', name: 'Седан «Димерка»', kind: 'civilian', paintHex: '#6366f1', x: -32, z: 12.8, yaw: -Math.PI / 2, npcDriverActive: true, route: westLoop, cruiseSpeed: 9.2 }),
    buildCar({ id: 'npc_car_3', name: 'Позашляховик «Лісовий»', kind: 'civilian', paintHex: '#475569', x: 3.2, z: -48, yaw: Math.PI, npcDriverActive: true, route: northLoop, cruiseSpeed: 10.6 }),
    buildCar({ id: 'npc_car_4', name: 'Кросовер «Бровари»', kind: 'civilian', paintHex: '#be185d', x: 79.2, z: -15, yaw: 0, npcDriverActive: true, route: eastHighway, cruiseSpeed: 11.4 }),
  );

  // 3 Police Cruisers (patrol & chase when wantedStars > 0!)
  cars.push(
    buildCar({
      id: 'police_1',
      name: 'Поліцейський патруль 102',
      kind: 'police',
      paintHex: '#ffffff',
      x: -11.5,
      z: 3.5,
      yaw: Math.PI / 2,
      npcDriverActive: true,
      route: [
        { x: -3.2, z: 12.8 },
        { x: -3.2, z: 74.5 },
        { x: 72.5, z: 74.5 },
        { x: 72.5, z: 19.2 },
      ],
      cruiseSpeed: 10.2,
    }),
    buildCar({
      id: 'police_2',
      name: 'Поліцейський перехват',
      kind: 'police',
      paintHex: '#ffffff',
      x: -3.2,
      z: -62,
      yaw: 0,
      npcDriverActive: true,
      route: northLoop,
      cruiseSpeed: 10.8,
    }),
    buildCar({
      id: 'police_3',
      name: 'Патрульний кросовер',
      kind: 'police',
      paintHex: '#ffffff',
      x: 72.8,
      z: 32,
      yaw: Math.PI,
      npcDriverActive: true,
      route: eastHighway,
      cruiseSpeed: 11.2,
    }),
  );

  // --- 10. WALKING & TALKING CITIZENS + POLICE OFFICERS WITH REAL FACES ---
  const npcs: CityNpc[] = [];
  const npcConfigs: {
    name: string;
    isPolice: boolean;
    shirt: string;
    pants: string;
    hair: string;
    skin: string;
    waypoints: { x: number; z: number }[];
    dialogue: string[];
    pitch: number;
  }[] = [
    {
      name: 'Оксана',
      isPolice: false,
      shirt: '#eab308',
      pants: '#1e293b',
      hair: '#451a03',
      skin: '#f1c7b2',
      waypoints: [{ x: -11, z: 28 }, { x: -11, z: 48 }, { x: 8, z: 48 }, { x: 8, z: 28 }],
      dialogue: [
        'Привіт! Бачиш наш магазин «Копієчка» навпроти? Сьогодні там знижки!',
        'У селищі Велика Димерка зараз так жваво — і машини їздять, і великий поїзд курсує!',
      ],
      pitch: 1.25,
    },
    {
      name: 'Ігор',
      isPolice: false,
      shirt: '#3b82f6',
      pants: '#334155',
      hair: '#1f2937',
      skin: '#e6ba9e',
      waypoints: [{ x: 16, z: -13 }, { x: 38, z: -13 }],
      dialogue: [
        'Я чекаю на поїзд на станції Велика Димерка. Які великі нові вагони!',
        'Чуєш гудок локомотива перед переїздом?',
      ],
      pitch: 0.92,
    },
    {
      name: 'Марія',
      isPolice: false,
      shirt: '#ec4899',
      pants: '#312e81',
      hair: '#78350f',
      skin: '#f2cbba',
      waypoints: [{ x: 8, z: 22 }, { x: 32, z: 22 }],
      dialogue: [
        'Можеш увімкнути справжнє українське радіо в машині або через телефон!',
        'Тільки обережно біля відділення поліції — не кради авто перед копами!',
      ],
      pitch: 1.28,
    },
    {
      name: 'Тарас',
      isPolice: false,
      shirt: '#10b981',
      pants: '#1e293b',
      hair: '#292524',
      skin: '#e4b79b',
      waypoints: [{ x: -64, z: -85 }, { x: -80, z: -90 }, { x: -64, z: -85 }],
      dialogue: [
        'Далі за дорогою тихе кладбище та меморіал. Там завжди спокійно.',
        'Можна підійти до пам’ятника і покласти квіти.',
      ],
      pitch: 0.95,
    },
    {
      name: 'Віктор (Мономах)',
      isPolice: false,
      shirt: '#f97316',
      pants: '#1f2937',
      hair: '#57534e',
      skin: '#e8bca2',
      waypoints: [{ x: 88, z: 42 }, { x: 88, z: 68 }],
      dialogue: [
        'Тут склади «Мономах» у Великій Димерці, а далі на північ — завод Coca-Cola!',
        'Забирайся на будь-яку машину та проїдься селищем!',
      ],
      pitch: 1.0,
    },
    {
      name: 'Капітан Бондар',
      isPolice: true,
      shirt: '#0f2347',
      pants: '#0a162d',
      hair: '#292524',
      skin: '#e5b8a4',
      waypoints: [{ x: -12, z: 4 }, { x: -12, z: 10 }, { x: -7, z: 10 }],
      dialogue: [
        'Поліція Великої Димерки на посту! Дотримуйтесь правил дорожнього руху.',
        'За викрадення авто оголошуємо розшук до 6 зірок!',
      ],
      pitch: 0.88,
    },
    {
      name: 'Сержант Коваль',
      isPolice: true,
      shirt: '#0f2347',
      pants: '#0a162d',
      hair: '#451a03',
      skin: '#e8bfa7',
      waypoints: [{ x: 9, z: 10 }, { x: 9, z: 24 }],
      dialogue: [
        'Служба 102! У нас все під контролем у селищі Велика Димерка.',
        'Бачите порушника? Повідомляйте чергову частину.',
      ],
      pitch: 0.94,
    },
  ];

  const createDizzyRing = (): THREE.Group => {
    const grp = new THREE.Group();
    grp.position.y = 1.9;
    const starMat = trackMat(new THREE.MeshBasicMaterial({ color: '#facc15' }));
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const st = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.11, 0)), starMat);
      st.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
      grp.add(st);
    }
    grp.visible = false;
    return grp;
  };

  npcConfigs.forEach((cfg, idx) => {
    const rig = buildSimpleNpcMesh(
      cfg.shirt,
      cfg.pants,
      cfg.hair,
      cfg.skin,
      textures.contactShadow,
      maxAniso,
      cfg.isPolice,
      idx,
    );
    const start = cfg.waypoints[0];
    rig.root.position.set(start.x, 0, start.z);
    const dizzyRing = createDizzyRing();
    rig.root.add(dizzyRing);
    scene.add(rig.root);

    // Some NPCs naturally carry a sports bat/club for arcade counter-defense
    const npcWeapon: 'fists' | 'club' | 'bat' = cfg.isPolice
      ? 'bat'
      : idx % 3 === 1
      ? 'bat'
      : idx % 4 === 2
      ? 'club'
      : 'fists';
    if (!cfg.isPolice && npcWeapon !== 'fists') {
      rig.setWeapon?.(npcWeapon);
    }

    npcs.push({
      id: `npc_${idx}`,
      name: cfg.name,
      isPolice: cfg.isPolice,
      rig,
      x: start.x,
      z: start.z,
      yaw: 0,
      waypoints: cfg.waypoints,
      wpIndex: 1 % cfg.waypoints.length,
      speed: cfg.isPolice ? 1.85 : 1.55 + (idx % 3) * 0.2,
      waitTimer: idx * 0.6,
      fleeTimer: 0,
      dialogue: cfg.dialogue,
      dialogueIdx: 0,
      pitch: cfg.pitch,
      hp: cfg.isPolice ? 120 : 80,
      maxHp: cfg.isPolice ? 120 : 80,
      ko: false,
      koTimer: 0,
      vengeful: false,
      vengefulTargetCar: null,
      weapon: npcWeapon,
      policeCallTimer: 0,
      policeCallActive: false,
      attackCooldown: 0,
      swingTimer: 0,
      dizzyRing,
    });
  });

  // --- 10a. UKRAINIAN AMBULANCE 103 ("Швидка допомога") ---
  const ambulanceGroup = new THREE.Group();
  const ambWhite = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32, metalness: 0.1 }));
  const ambRed = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }));
  const ambBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: '#1e3a8a' }));
  const ambBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 2.05, 4.8)), ambWhite);
  ambBody.position.set(0, 1.38, 0);
  ambBody.castShadow = true;
  const ambStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.26, 4.86)), ambRed);
  ambStripe.position.set(0, 0.96, 0);
  const ambCrossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.23, 0.62, 0.18)), ambRed);
  ambCrossV.position.set(0, 1.65, -0.5);
  const ambCrossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.23, 0.18, 0.62)), ambRed);
  ambCrossH.position.set(0, 1.65, -0.5);
  const ambBeacon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.22, 0.36)), ambBeaconMat);
  ambBeacon.position.set(0, 2.52, 1.35);
  const ambWheelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 }));
  const ambWheelGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14));
  ambWheelGeo.rotateZ(Math.PI / 2);
  [[-1, 1.55], [1, 1.55], [-1, -1.55], [1, -1.55]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(ambWheelGeo, ambWheelMat);
    w.position.set(wx, 0.38, wz);
    ambulanceGroup.add(w);
  });
  ambulanceGroup.add(ambBody, ambStripe, ambCrossV, ambCrossH, ambBeacon);
  ambulanceGroup.position.set(-22, 0, -4);
  scene.add(ambulanceGroup);

  const ambulance = {
    x: -22,
    z: -4,
    yaw: 0,
    active: false,
    targetNpc: null as CityNpc | null,
    reviveTimer: 0,
    sirenCooldown: 0,
  };

  // --- 10a2. CASH BUNDLE DROPS (₴) & BLOODLESS ARCADE SPARKS ---
  const cashPickups: CashPickup[] = [];
  const cashBillMat = trackMat(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.45, emissive: '#14532d', emissiveIntensity: 0.35 }));
  const cashBandMat = trackMat(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 }));
  const spawnCashBundle = (x: number, z: number, amount: number) => {
    const g = new THREE.Group();
    const stack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.26)), cashBillMat);
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.135, 0.275)), cashBandMat);
    g.add(stack, band);
    g.position.set(x, 0.32, z);
    scene.add(g);
    cashPickups.push({ x, z, amount, mesh: g, life: 60 });
  };
  const collectCashNear = (x: number, z: number, radius: number): number => {
    let total = 0;
    for (let i = cashPickups.length - 1; i >= 0; i--) {
      const p = cashPickups[i];
      if (Math.hypot(p.x - x, p.z - z) <= radius) {
        total += p.amount;
        scene.remove(p.mesh);
        cashPickups.splice(i, 1);
      }
    }
    return total;
  };

  const sparkParticles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));
  const spawnHitSparks = (x: number, y: number, z: number, colorHex = '#fde047') => {
    const mat = trackMat(new THREE.MeshBasicMaterial({ color: colorHex }));
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(sparkGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.5;
      sparkParticles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * 3.5,
        vz: Math.sin(a) * spd,
        life: 0.36 + Math.random() * 0.2,
      });
    }
  };

  const spawnEjectedDriver = (car: DriveableCar, x: number, z: number, yaw: number): CityNpc => {
    const isCop = car.kind === 'police';
    const rig = buildSimpleNpcMesh(
      isCop ? '#0f2347' : '#ef4444',
      '#1e293b',
      '#3b281c',
      '#e5b8a4',
      textures.contactShadow,
      maxAniso,
      isCop,
      npcs.length,
    );
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = yaw;
    const dizzyRing = createDizzyRing();
    rig.root.add(dizzyRing);
    scene.add(rig.root);
    const wKind: 'club' | 'bat' = Math.random() > 0.5 ? 'bat' : 'club';
    rig.setWeapon?.(wKind);
    const drv: CityNpc = {
      id: `drv_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name: isCop ? 'Патрульний' : 'Роздратований водій',
      isPolice: isCop,
      rig,
      x,
      z,
      yaw,
      waypoints: [{ x, z }, { x: x + 8, z: z + 6 }],
      wpIndex: 0,
      speed: 3.4,
      waitTimer: 0.95, // brief stumble after being tossed out
      fleeTimer: 0,
      dialogue: ['Гей! Це моя тачка! Виходь зараз же!'],
      dialogueIdx: 0,
      pitch: 0.92,
      hp: isCop ? 110 : 75,
      maxHp: isCop ? 110 : 75,
      ko: false,
      koTimer: 0,
      vengeful: true,
      vengefulTargetCar: car,
      weapon: wKind,
      policeCallTimer: 5.0,
      policeCallActive: true,
      attackCooldown: 1.2,
      swingTimer: 0,
      dizzyRing,
      isTemporaryDriver: true,
    };
    npcs.push(drv);
    return drv;
  };

  // --- 10b. DISTANT ROLLING HILLS SKYLINE (5x5 km natural horizon) ---
  const hillRingGeo = trackGeo(new THREE.CylinderGeometry(2380, 2650, 220, 64, 3, true));
  const hPos = hillRingGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    const vx = hPos.getX(i);
    const vy = hPos.getY(i);
    const vz = hPos.getZ(i);
    if (vy > 0) {
      const ang = Math.atan2(vz, vx);
      const ridge =
        Math.sin(ang * 5.0) * 38 +
        Math.sin(ang * 11.0 + 1.4) * 22 +
        Math.cos(ang * 19.0 - 0.8) * 12;
      hPos.setY(i, 36 + ridge);
    } else {
      hPos.setY(i, -12);
    }
  }
  hillRingGeo.computeVertexNormals();
  const hillRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#344c3b',
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.BackSide,
    }),
  );
  const hillRing = new THREE.Mesh(hillRingGeo, hillRingMat);
  hillRing.position.set(0, 0, 0);
  scene.add(hillRing);

  // --- 10c. PROCEDURAL GEOMETRY, VOLUMETRIC LIGHT & 100% GPU PARTICLE SYSTEMS ---
  const worldExtras = buildWorldExtras({
    scene,
    isMobile,
    lampCoords,
    wifiTowerPos,
    memorialPos,
    chimneyOrigins,
    cityBillboardTex: textures.cityBillboard,
    snowNormalTex: textures.snowNormal,
    graniteNormalTex: textures.graniteNormal,
  });

  // --- 10d. CRISP ARCHITECTURAL & VEHICLE EDGE OUTLINES ("красиві обводки") ---
  const edgeOutlineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: '#101827',
      transparent: true,
      opacity: 0.24,
    }),
  );
  const pendingEdgeTargets: THREE.Mesh[] = [];
  scene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (mesh === ground || mesh === skyMesh || mesh === hillRing) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || (mat as THREE.Material).transparent) return;
    if (!(mesh.geometry instanceof THREE.BoxGeometry)) return;
    const p = mesh.geometry.parameters;
    const maxDim = Math.max(p.width, p.height, p.depth);
    const minDim = Math.min(p.width, p.height, p.depth);
    if (maxDim >= (isMobile ? 2.8 : 1.5) && maxDim <= 64 && minDim >= 0.2) {
      pendingEdgeTargets.push(mesh);
    }
  });
  const edgeGeoCache = new Map<string, THREE.EdgesGeometry>();
  const maxEdges = isMobile ? 85 : 160;
  for (let i = 0; i < Math.min(pendingEdgeTargets.length, maxEdges); i++) {
    const mesh = pendingEdgeTargets[i];
    const p = (mesh.geometry as THREE.BoxGeometry).parameters;
    const key = `${p.width.toFixed(2)}_${p.height.toFixed(2)}_${p.depth.toFixed(2)}`;
    let eg = edgeGeoCache.get(key);
    if (!eg) {
      eg = new THREE.EdgesGeometry(mesh.geometry, 32);
      trackGeo(eg);
      edgeGeoCache.set(key, eg);
    }
    const lines = new THREE.LineSegments(eg, edgeOutlineMat);
    lines.raycast = () => {};
    mesh.add(lines);
  }

  // --- 11. TIME OF DAY PRESETS ---
  const setTimeOfDay = (mode: TimeOfDay, targetScene: THREE.Scene) => {
    if (mode === 'sunset') {
      skyUniforms.uTopColor.value.set('#273566');
      skyUniforms.uHorizonColor.value.set('#df8b63');
      skyUniforms.uSunColor.value.set('#ffd394');
      skyUniforms.uCloudTint.value.set('#f0bfa9');
      skyUniforms.uSunDir.value.set(0.55, 0.28, -0.78).normalize();
      skyUniforms.uNightAmount.value = 0.08;
      sunLightOffset.set(70, 52, -75);
      sunLight.color.set('#ffd1a6');
      sunLight.intensity = 1.42;
      hemiLight.color.set('#b4c7f5');
      hemiLight.groundColor.set('#3f322a');
      hemiLight.intensity = 0.88;
      targetScene.fog = new THREE.FogExp2('#c4a4b4', 0.00095);
      rimLight.color.set('#93c5fd');
      rimLight.intensity = 0.48;
      hillRingMat.color.set('#b7c7db');
      streetLampGlows.forEach((m) => m.color.set('#fde68a'));
      streetLampLights.forEach((l) => (l.intensity = 1.6));
      cars.forEach((c) => c.headlights.color.set('#fef9c3'));
    } else if (mode === 'day') {
      skyUniforms.uTopColor.value.set('#2864b4');
      skyUniforms.uHorizonColor.value.set('#cfe4f7');
      skyUniforms.uSunColor.value.set('#fff7e0');
      skyUniforms.uCloudTint.value.set('#ffffff');
      skyUniforms.uSunDir.value.set(0.45, 0.78, -0.35).normalize();
      skyUniforms.uNightAmount.value = 0.0;
      sunLightOffset.set(48, 86, -42);
      sunLight.color.set('#fff6e8');
      sunLight.intensity = 1.48;
      hemiLight.color.set('#d8ecff');
      hemiLight.groundColor.set('#8ca2bf');
      hemiLight.intensity = 0.96;
      targetScene.fog = new THREE.FogExp2('#cde0f2', 0.00075);
      rimLight.color.set('#a8cfff');
      rimLight.intensity = 0.36;
      hillRingMat.color.set('#c4d6eb');
      streetLampGlows.forEach((m) => m.color.set('#94a3b8'));
      streetLampLights.forEach((l) => (l.intensity = 0));
      cars.forEach((c) => c.headlights.color.set('#e2e8f0'));
    } else {
      skyUniforms.uTopColor.value.set('#071226');
      skyUniforms.uHorizonColor.value.set('#1e3152');
      skyUniforms.uSunColor.value.set('#a5d8ff');
      skyUniforms.uCloudTint.value.set('#334e73');
      skyUniforms.uSunDir.value.set(-0.4, 0.45, -0.7).normalize();
      skyUniforms.uNightAmount.value = 1.0;
      sunLightOffset.set(-55, 58, -75);
      sunLight.color.set('#93c5fd');
      sunLight.intensity = 0.76;
      hemiLight.color.set('#3b5185');
      hemiLight.groundColor.set('#26344d');
      hemiLight.intensity = 0.68;
      targetScene.fog = new THREE.FogExp2('#16233c', 0.0011);
      rimLight.color.set('#5eead4');
      rimLight.intensity = 0.34;
      hillRingMat.color.set('#364c6b');
      streetLampGlows.forEach((m) => m.color.set('#fef08a'));
      streetLampLights.forEach((l) => (l.intensity = 2.6));
      cars.forEach((c) => c.headlights.color.set('#ffffff'));
    }
    worldExtras.setTimeOfDay(mode);
  };
  setTimeOfDay('sunset', scene);

  const getSurfaceAt = (x: number, z: number): { surface: SurfaceType; groundY: number } => {
    if (
      (x >= 5 && x <= 51 && z >= -16.6 && z <= -10.6) ||
      (x >= 877 && x <= 923 && z >= -16.6 && z <= -10.6) ||
      (x >= -923 && x <= -877 && z >= -16.6 && z <= -10.6) ||
      (x >= 97 && x <= 143 && z >= 1630.6 && z <= 1636.6)
    ) {
      return { surface: 'sidewalk', groundY: 0.44 };
    }
    if (
      Math.abs(z + 20) <= 3.1 ||
      Math.abs(z - 1640) <= 3.1 ||
      Math.abs(x - 1950) <= 3.1 ||
      Math.abs(x + 1950) <= 3.1
    ) {
      return { surface: 'gravel', groundY: 0.12 };
    }
    if (
      Math.abs(x) <= 5.75 ||
      Math.abs(z - 16) <= 5.75 ||
      Math.abs(z - 78) <= 5.0 ||
      Math.abs(z - 1620) <= 5.25 ||
      Math.abs(x - 76) <= 5.25 ||
      Math.abs(x - 1050) <= 5.0 ||
      Math.abs(x + 1050) <= 5.0 ||
      (Math.abs(x + 56) <= 4.75 && z >= -106 && z <= 86) ||
      (Math.abs(z + 92) <= 4.5 && x >= -119 && x <= 6)
    ) {
      return { surface: 'asphalt', groundY: 0.04 };
    }
    if (Math.abs(x) <= 29 && z >= 18 && z <= 66) {
      return { surface: 'sidewalk', groundY: 0.05 };
    }
    if (x >= -128 && x <= -82 && z >= -112 && z <= -72) {
      return { surface: 'sidewalk', groundY: 0.04 };
    }
    return { surface: 'grass', groundY: 0.0 };
  };

  const getDistrictAt = (x: number, z: number): string => {
    if (x >= -130 && x <= -80 && z >= -115 && z <= -70) {
      return 'Кладбище · Меморіал';
    }
    if (x >= 75 && z <= -35) {
      return 'Завод Coca-Cola';
    }
    if (x >= 75 && z >= 32) {
      return 'Склади «Мономах»';
    }
    if (x >= -115 && x <= -65 && z >= 40 && z <= 72) {
      return 'Стадіон «Колос»';
    }
    if (x >= -54 && x <= -26 && z >= 64 && z <= 82) {
      return 'Великодимерський ліцей';
    }
    if (Math.hypot(x - wifiTowerPos.x, z - wifiTowerPos.z) < 22) {
      return 'Вишка Wi-Fi · 5G';
    }
    if (x >= 50 && x <= 66 && z >= 38 && z <= 54) {
      return 'Техномаркет (Зарядка)';
    }
    if (x >= -54 && x <= -26 && z >= 26 && z <= 42) {
      return 'Магазин «Фора»';
    }
    if (x >= -32 && x <= -10 && z >= 48 && z <= 64) {
      return 'Магазин «Аврора»';
    }
    if (x >= -32 && x <= -10 && z >= 22 && z <= 42) {
      return 'Магазин «Копієчка»';
    }
    if (x >= 12 && x <= 28 && z >= 48 && z <= 66) {
      return 'Дім героїв (Wi-Fi та Зарядка)';
    }
    if (x >= 12 && x <= 46 && z >= 68 && z <= 90) {
      return 'Димерський базар';
    }
    if (x >= -28 && x <= -10 && z >= -12 && z <= 2) {
      return 'Кафе «Калина»';
    }
    if (x >= 10 && x <= 28 && z >= -12 && z <= 2) {
      return 'Кафе «Димерське»';
    }
    if (x >= -32 && x <= -10 && z >= -8 && z <= 10) {
      return 'Відділення Поліції';
    }
    if (z >= -28 && z <= -8 && x >= -15 && x <= 55) {
      return 'Станція Велика Димерка';
    }
    if (x >= 870 && x <= 930 && z >= -32 && z <= -4) {
      return 'Платформа «Coca-Cola Схід»';
    }
    if (x >= -930 && x <= -870 && z >= -32 && z <= -4) {
      return 'Платформа «Західна»';
    }
    if (x >= 90 && x <= 150 && z >= 1615 && z <= 1660) {
      return 'Станція «Південна · Мономах»';
    }
    if (Math.abs(x) <= 32 && z >= 12 && z <= 66) {
      return 'Центр · Велика Димерка';
    }
    if (Math.abs(x) > 220 || Math.abs(z) > 220) {
      return 'Околиці Великої Димерки (5×5 км)';
    }
    return 'Селище Велика Димерка';
  };

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    drivingCar: DriveableCar | null,
    ridingTrain: boolean,
    wantedStars: number,
    trainCallbacks: {
      onHorn: (dist: number, type: TrainType) => void;
      onBrakeHiss: (dist: number) => void;
      onDoorChime: (dist: number, closing: boolean) => void;
    },
    onGoalScored?: (score: number) => void,
    combatCallbacks?: {
      onPlayerHit: (dmg: number, attackerName: string, weapon: 'fists' | 'club' | 'bat') => void;
      onPoliceCalledByNpc: (npcName: string) => void;
      onNpcRevived: (npcName: string) => void;
      onPlayerEjectedByNpc: (npcName: string, weapon: 'fists' | 'club' | 'bat') => void;
      onAmbulanceSiren: (dist: number) => void;
    },
  ) => {
    skyUniforms.uTime.value = elapsed;
    waterUniforms.uTime.value = elapsed;

    // Keep sky dome, volumetric shafts, GPU snowstorm & shadow frustum synced to player (0 CPU vertex loops!)
    skyMesh.position.set(playerX, 0, playerZ);
    worldExtras.update(elapsed, playerX, playerZ);

    const snapX = Math.round(playerX / 4) * 4;
    const snapZ = Math.round(playerZ / 4) * 4;
    sunLight.target.position.set(snapX, 0, snapZ);
    sunLight.position.set(
      snapX + sunLightOffset.x,
      sunLightOffset.y,
      snapZ + sunLightOffset.z,
    );

    // Wi-Fi tower aviation beacon & expanding signal wave rings
    const bOn = Math.sin(elapsed * 3.5) > 0;
    wifiTowerBeaconMat.color.set(bOn ? '#ff3b3b' : '#450a0a');
    for (let i = 0; i < wifiSignalRings.length; i++) {
      const ph = ((elapsed * 0.55 + i / wifiSignalRings.length) % 1);
      const sc = 0.8 + ph * 4.2;
      wifiSignalRings[i].scale.setScalar(sc);
      wifiSignalRings[i].position.y = 33.8 + ph * 2.5;
    }

    // 1. Randomized 5x5 km closed-loop train update
    train.update(dt, elapsed, playerX, playerZ, ridingTrain, trainCallbacks);
    const crossingActive =
      Math.abs(train.z + 20) < 28 && train.x > -72 && train.x < 105;

    // 2. NPC Traffic, Door Animation, Bike Physics & Police Cruiser AI
    const maxChasers =
      wantedStars <= 0 ? 0 : wantedStars <= 2 ? 1 : wantedStars <= 4 ? 2 : 3;
    let assignedChasers = 0;

    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.doorPivot) {
        const targetRot = c.doorOpenTarget ?? 0;
        c.doorPivot.rotation.y = THREE.MathUtils.damp(
          c.doorPivot.rotation.y,
          targetRot,
          10,
          dt,
        );
      }
      if (c.driverMesh) {
        c.driverMesh.visible = c.npcDriverActive && c !== drivingCar;
      }

      // Flashing police lightbars when wantedStars > 0
      if (c.kind === 'police' && c.sirenRed && c.sirenBlue) {
        const shouldFlash = wantedStars > 0 && c.npcDriverActive;
        if (shouldFlash) {
          const flash = Math.sin(elapsed * 15 + i) > 0;
          c.sirenRed.color.set(flash ? '#ff2a2a' : '#3b0a0a');
          c.sirenBlue.color.set(flash ? '#172554' : '#38bdf8');
        } else {
          c.sirenRed.color.set('#7f1d1d');
          c.sirenBlue.color.set('#1e3a8a');
        }
      }

      if (c === drivingCar || !c.npcDriverActive || c.route.length === 0) continue;

      let targetX = c.route[c.routeIdx].x;
      let targetZ = c.route[c.routeIdx].z;
      let desiredSpd = c.cruiseSpeed;

      const isPolicePursuer =
        c.kind === 'police' && wantedStars > 0 && assignedChasers < maxChasers;
      c.policeChasing = isPolicePursuer;

      if (isPolicePursuer) {
        assignedChasers++;
        targetX = playerX;
        targetZ = playerZ;
        const pDist = Math.hypot(targetX - c.x, targetZ - c.z);
        desiredSpd = pDist < 8 ? 4.5 : 13.5 + wantedStars * 1.1;
      }

      const dx = targetX - c.x;
      const dz = targetZ - c.z;
      const dist = Math.hypot(dx, dz);

      if (!isPolicePursuer && dist < 3.0) {
        c.routeIdx = (c.routeIdx + 1) % c.route.length;
      }

      // Stop safely before railway crossing when train is crossing
      const nearRail = Math.abs(c.z + 20) < 9.5;
      const nearPlayer = Math.hypot(c.x - playerX, c.z - playerZ) < (isPolicePursuer ? 5.2 : 7.0);
      if ((nearRail && crossingActive) || (!isPolicePursuer && nearPlayer)) {
        desiredSpd = 0;
      }

      c.speed = THREE.MathUtils.damp(c.speed, desiredSpd, 4.0, dt);

      if (c.speed > 0.2 && dist > 1.0) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - c.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.steer = THREE.MathUtils.clamp(diff, -0.5, 0.5);
        c.yaw += diff * Math.min(1, dt * 4.5);

        c.x += Math.sin(c.yaw) * c.speed * dt;
        c.z += Math.cos(c.yaw) * c.speed * dt;
      }

      c.group.position.set(c.x, 0.04, c.z);
      c.group.rotation.y = c.yaw;
      const wRot = (c.speed / 0.36) * dt;
      for (let w = 0; w < c.wheels.length; w++) {
        c.wheels[w].rotation.x += wRot;
      }
      for (let p = 0; p < c.frontPivots.length; p++) {
        c.frontPivots[p].rotation.y = c.steer * 0.6;
      }
    }

    // 3. Candles flicker
    for (let i = 0; i < candleFlames.length; i++) {
      const flicker = 0.85 + Math.sin(elapsed * 13 + i * 2.1) * 0.18;
      candleFlames[i].scale.set(1, flicker, 1);
    }
    candleLight.intensity = 1.35 + Math.sin(elapsed * 9.5) * 0.24;

    // 4. Walking NPCs & Police Officers
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];

      if (npc.fleeTimer > 0) {
        npc.fleeTimer -= dt;
        const dx = npc.x - playerX;
        const dz = npc.z - playerZ;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        const runSpd = 5.4;
        npc.x = THREE.MathUtils.clamp(npc.x + (dx / d) * runSpd * dt, -145, 145);
        npc.z = THREE.MathUtils.clamp(npc.z + (dz / d) * runSpd * dt, -135, 110);
        npc.yaw = Math.atan2(dx, dz);
        npc.rig.root.position.set(npc.x, 0, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        animateCharacterRig(npc.rig, runSpd, elapsed * 10 + i, false, false, elapsed + i);
        continue;
      }

      // Police officers pursue on foot if player is wanted and within 34m
      if (npc.isPolice && wantedStars > 0) {
        const dx = playerX - npc.x;
        const dz = playerZ - npc.z;
        const d = Math.hypot(dx, dz);
        if (d < 38 && d > 1.3) {
          const chaseSpd = 3.8 + wantedStars * 0.25;
          npc.x += (dx / d) * chaseSpd * dt;
          npc.z += (dz / d) * chaseSpd * dt;
          npc.yaw = Math.atan2(dx, dz);
          npc.rig.root.position.set(npc.x, 0, npc.z);
          npc.rig.root.rotation.y = npc.yaw;
          animateCharacterRig(npc.rig, chaseSpd, elapsed * 8.5 + i, false, false, elapsed + i);
          continue;
        }
      }

      // KO'd NPC lies on the snow with spinning dizzy stars (ZERO blood!) until Ambulance 103 revives them
      if (npc.ko) {
        npc.koTimer += dt;
        npc.dizzyRing.visible = true;
        npc.dizzyRing.rotation.y = elapsed * 4.5;
        npc.rig.root.position.set(npc.x, 0.24, npc.z);
        npc.rig.root.rotation.set(Math.PI * 0.48, npc.yaw, 0);
        if (!ambulance.active) {
          ambulance.active = true;
          ambulance.targetNpc = npc;
          ambulance.reviveTimer = 0;
        }
        continue;
      } else {
        npc.dizzyRing.visible = false;
        npc.rig.root.rotation.x = 0;
        npc.rig.root.rotation.z = 0;
      }

      // 5-second police call countdown after being hit once
      if (npc.policeCallActive && !npc.isPolice) {
        npc.policeCallTimer -= dt;
        if (npc.policeCallTimer <= 0) {
          npc.policeCallActive = false;
          combatCallbacks?.onPoliceCalledByNpc(npc.name);
        }
      }

      if (npc.swingTimer > 0) {
        npc.swingTimer = Math.max(0, npc.swingTimer - dt * 2.8);
      }
      if (npc.attackCooldown > 0) {
        npc.attackCooldown -= dt;
      }

      // Vengeful ejected driver / armed NPC fights back or opens player's car door to pull them out!
      if (npc.vengeful && !npc.isPolice && npc.waitTimer <= 0) {
        const pdx = playerX - npc.x;
        const pdz = playerZ - npc.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 28) {
          npc.yaw = Math.atan2(pdx, pdz);
          if (pDist > 1.85) {
            const spd = 4.2;
            npc.x += (pdx / pDist) * spd * dt;
            npc.z += (pdz / pDist) * spd * dt;
            npc.rig.root.position.set(npc.x, 0, npc.z);
            npc.rig.root.rotation.y = npc.yaw;
            animateCharacterRig(npc.rig, spd, elapsed * 9 + i, false, false, elapsed + i, npc.swingTimer);
          } else {
            npc.rig.root.position.set(npc.x, 0, npc.z);
            npc.rig.root.rotation.y = npc.yaw;
            animateCharacterRig(npc.rig, 0, elapsed, false, false, elapsed + i, npc.swingTimer);
            if (npc.attackCooldown <= 0) {
              if (drivingCar && drivingCar.kind !== 'bike' && Math.abs(drivingCar.speed) < 5.5) {
                npc.attackCooldown = 2.4;
                npc.swingTimer = 1.0;
                drivingCar.doorOpenTarget = -1.15;
                combatCallbacks?.onPlayerEjectedByNpc(npc.name, npc.weapon);
              } else if (!drivingCar) {
                npc.attackCooldown = 1.35;
                npc.swingTimer = 1.0;
                combatCallbacks?.onPlayerHit(
                  npc.weapon === 'bat' ? 14 : npc.weapon === 'club' ? 12 : 8,
                  npc.name,
                  npc.weapon,
                );
              }
            }
          }
          continue;
        } else {
          npc.vengeful = false;
        }
      }

      if (npc.waitTimer > 0) {
        npc.waitTimer -= dt;
        animateCharacterRig(npc.rig, 0, elapsed, false, false, elapsed + i, npc.swingTimer);
      } else {
        const target = npc.waypoints[npc.wpIndex];
        const dx = target.x - npc.x;
        const dz = target.z - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
          npc.waitTimer = 1.6 + (i % 3) * 0.7;
        } else {
          const vx = (dx / dist) * npc.speed;
          const vz = (dz / dist) * npc.speed;
          npc.x += vx * dt;
          npc.z += vz * dt;
          const targetYaw = Math.atan2(vx, vz);
          let diff = targetYaw - npc.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.yaw += diff * Math.min(1, dt * 8);
          npc.rig.root.position.set(npc.x, 0, npc.z);
          npc.rig.root.rotation.y = npc.yaw;
          animateCharacterRig(
            npc.rig,
            npc.speed,
            elapsed * 6.5 + i,
            false,
            false,
            elapsed + i,
            npc.swingTimer,
          );
        }
      }
    }

    // 4b. Ukrainian Ambulance 103 rescue dispatch to fallen (KO'd) NPCs
    if (ambulance.active && ambulance.targetNpc) {
      const target = ambulance.targetNpc;
      if (!target.ko) {
        ambulance.active = false;
        ambulance.targetNpc = null;
      } else {
        const adx = target.x - ambulance.x;
        const adz = target.z - ambulance.z;
        const adist = Math.hypot(adx, adz);
        ambBeaconMat.color.set(Math.sin(elapsed * 14) > 0 ? '#38bdf8' : '#ef4444');
        ambulance.sirenCooldown -= dt;
        if (ambulance.sirenCooldown <= 0) {
          ambulance.sirenCooldown = 0.65;
          combatCallbacks?.onAmbulanceSiren(Math.hypot(ambulance.x - playerX, ambulance.z - playerZ));
        }
        if (adist > 4.2) {
          const aspd = 13.5;
          ambulance.x += (adx / adist) * aspd * dt;
          ambulance.z += (adz / adist) * aspd * dt;
          ambulance.yaw = Math.atan2(adx, adz);
        } else {
          ambulance.reviveTimer += dt;
          if (ambulance.reviveTimer >= 3.2) {
            target.ko = false;
            target.hp = target.maxHp;
            target.koTimer = 0;
            target.vengeful = false;
            target.policeCallActive = false;
            target.rig.root.rotation.x = 0;
            target.rig.root.position.y = 0;
            target.dizzyRing.visible = false;
            combatCallbacks?.onNpcRevived(target.name);
            const nextKo = npcs.find((n) => n.ko);
            if (nextKo) {
              ambulance.targetNpc = nextKo;
              ambulance.reviveTimer = 0;
            } else {
              ambulance.active = false;
              ambulance.targetNpc = null;
            }
          }
        }
        ambulanceGroup.position.set(ambulance.x, 0, ambulance.z);
        ambulanceGroup.rotation.y = ambulance.yaw;
      }
    } else {
      ambBeaconMat.color.set('#1e3a8a');
    }

    // 4c. Cash Bundle Pickups (bob & spin) & Spark Bursts
    for (let i = cashPickups.length - 1; i >= 0; i--) {
      const p = cashPickups[i];
      p.life -= dt;
      p.mesh.position.y = 0.32 + Math.sin(elapsed * 4.5 + i) * 0.09;
      p.mesh.rotation.y = elapsed * 2.2 + i;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        cashPickups.splice(i, 1);
      }
    }
    for (let i = sparkParticles.length - 1; i >= 0; i--) {
      const sp = sparkParticles[i];
      sp.life -= dt;
      sp.vy -= 12 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * dt);
      sp.mesh.position.z += sp.vz * dt;
      if (sp.life <= 0) {
        scene.remove(sp.mesh);
        sparkParticles.splice(i, 1);
      }
    }

    // 5. Cats update
    for (let i = 0; i < cats.length; i++) {
      const cat = cats[i];
      const pDist = Math.hypot(cat.x - playerX, cat.z - playerZ);

      if (pDist < 2.8) {
        const targetYaw = Math.atan2(playerX - cat.x, playerZ - cat.z);
        let diff = targetYaw - cat.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cat.yaw += diff * Math.min(1, dt * 6);
        animateCatRig(cat.rig, 0, elapsed, cat.isSitting, elapsed + i);
      } else {
        cat.stateTimer -= dt;
        if (cat.stateTimer <= 0) {
          cat.isSitting = !cat.isSitting;
          cat.stateTimer = cat.isSitting ? 4.5 + (i % 3) * 1.5 : 5.0 + (i % 2) * 2.0;
        }

        if (cat.isSitting) {
          animateCatRig(cat.rig, 0, elapsed, true, elapsed + i);
        } else {
          const wp = cat.waypoints[cat.wpIndex];
          const dx = wp.x - cat.x;
          const dz = wp.z - cat.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.35) {
            cat.wpIndex = (cat.wpIndex + 1) % cat.waypoints.length;
            cat.isSitting = true;
            cat.stateTimer = 3.5;
          } else {
            cat.x += (dx / d) * cat.speed * dt;
            cat.z += (dz / d) * cat.speed * dt;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - cat.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            cat.yaw += diff * Math.min(1, dt * 6);
            animateCatRig(cat.rig, cat.speed, elapsed * 6, false, elapsed + i);
          }
        }
      }
      cat.rig.root.position.set(cat.x, 0.04, cat.z);
      cat.rig.root.rotation.y = cat.yaw;
    }

    // 6. Soccer Ball physics & Stadium Goal check
    soccerBall.vy -= 18.0 * dt;
    soccerBall.x += soccerBall.vx * dt;
    soccerBall.y += soccerBall.vy * dt;
    soccerBall.z += soccerBall.vz * dt;

    // Pitch turf ground level
    if (soccerBall.y <= 0.38) {
      soccerBall.y = 0.38;
      soccerBall.vy = -soccerBall.vy * 0.58;
      if (Math.abs(soccerBall.vy) < 0.2) soccerBall.vy = 0;
      soccerBall.vx *= 0.94;
      soccerBall.vz *= 0.94;
    }

    // Ball rolling rotation
    const hSpeed = Math.hypot(soccerBall.vx, soccerBall.vz);
    if (hSpeed > 0.05) {
      soccerBall.mesh.rotation.x += (soccerBall.vz / soccerBall.radius) * dt;
      soccerBall.mesh.rotation.z -= (soccerBall.vx / soccerBall.radius) * dt;
    }

    // Goal detection at x = -110 (West Goal) or x = -68 (East Goal)
    const insideGoalZ = Math.abs(soccerBall.z - 56) < 2.65;
    const isGoalWest = soccerBall.x <= -110 && soccerBall.x >= -112.5 && insideGoalZ && soccerBall.y < 2.5;
    const isGoalEast = soccerBall.x >= -68 && soccerBall.x <= -65.5 && insideGoalZ && soccerBall.y < 2.5;

    if ((isGoalWest || isGoalEast) && soccerBall.goalTimer <= 0) {
      soccerBall.goalTimer = 3.5;
      soccerBall.score += 1;
      onGoalScored?.(soccerBall.score);
      soccerBall.vx = 0;
      soccerBall.vz = 0;
    }

    if (soccerBall.goalTimer > 0) {
      soccerBall.goalTimer -= dt;
      if (soccerBall.goalTimer <= 0) {
        soccerBall.x = -90;
        soccerBall.y = 0.38;
        soccerBall.z = 56;
        soccerBall.vx = 0;
        soccerBall.vy = 0;
        soccerBall.vz = 0;
      }
    } else {
      // Stadium bounds reflection
      if (soccerBall.x < -113 && !insideGoalZ) {
        soccerBall.x = -113;
        soccerBall.vx = Math.abs(soccerBall.vx) * 0.65;
      } else if (soccerBall.x > -67 && !insideGoalZ) {
        soccerBall.x = -67;
        soccerBall.vx = -Math.abs(soccerBall.vx) * 0.65;
      }
      if (soccerBall.z < 41.5) {
        soccerBall.z = 41.5;
        soccerBall.vz = Math.abs(soccerBall.vz) * 0.65;
      } else if (soccerBall.z > 70.5) {
        soccerBall.z = 70.5;
        soccerBall.vz = -Math.abs(soccerBall.vz) * 0.65;
      }
    }
    soccerBall.mesh.position.set(soccerBall.x, soccerBall.y, soccerBall.z);
  };

  const dispose = () => {
    worldExtras.dispose();
    textures.dispose();
    extraTextures.forEach((t) => t.dispose());
    npcs.forEach((n) => n.rig.textures.forEach((t) => t.dispose()));
    train.dispose();
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return {
    textures,
    colliders,
    houseZones,
    shopZones,
    cars,
    npcs,
    cats,
    soccerBall,
    chargingStationPos,
    heroRouterPos,
    wifiTowerPos,
    techStoreChargingPos,
    train,
    memorialPos,
    memorialFlowersGroup,
    candleFlames,
    candleLight,
    streetLampGlows,
    streetLampLights,
    sunLight,
    hemiLight,
    skyMesh,
    skyUniforms,
    setTimeOfDay,
    getSurfaceAt,
    getDistrictAt,
    spawnCashBundle,
    collectCashNear,
    spawnHitSparks,
    spawnEjectedDriver,
    isAmbulanceActive: () => ambulance.active,
    getMinPoliceCallTimer: () => {
      let best: number | null = null;
      for (const n of npcs) {
        if (n.policeCallActive && !n.ko && !n.isPolice && n.policeCallTimer > 0) {
          if (best === null || n.policeCallTimer < best) best = n.policeCallTimer;
        }
      }
      return best;
    },
    update,
    dispose,
  };
}
