import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  AABBCollider,
  HERO_CHARACTERS,
  HudSnapshot,
  TimeOfDay,
  TouchInputState,
  TrainType,
  WEAPON_NAMES,
  WeaponKind,
} from '../game/types';
import { GameAudioEngine } from '../game/audio';
import { animateCharacterRig, buildCharacterRig, CharacterRig } from '../game/characters';
import { buildDymerkaWorld, DriveableCar, ShopZone } from '../game/world';
import { LanBetaClient } from '../game/lanClient';

interface GameCanvasProps {
  activeHeroIndex: number;
  timeOfDay: TimeOfDay;
  started: boolean;
  audio: GameAudioEngine;
  lanClient: LanBetaClient;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  selectedWeaponRef: React.MutableRefObject<WeaponKind>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSelectHero: (idx: number) => void;
  onSelectWeapon?: (w: WeaponKind) => void;
  onLoadProgress?: (pct: number) => void;
  onReady?: () => void;
  teleportTargetRef: React.MutableRefObject<{ x: number; z: number } | null>;
  clearWantedRef: React.MutableRefObject<boolean>;
  summonTrainRef: React.MutableRefObject<TrainType | 'random' | null>;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookAtGoal = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();

function resolveAABBCollision(
  x: number,
  z: number,
  radius: number,
  colliders: AABBCollider[],
): [number, number] {
  let nx = x;
  let nz = z;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const dLeft = Math.abs(nx - c.minX);
        const dRight = Math.abs(c.maxX - nx);
        const dTop = Math.abs(nz - c.minZ);
        const dBot = Math.abs(c.maxZ - nz);
        const minD = Math.min(dLeft, dRight, dTop, dBot);
        if (minD === dLeft) nx = c.minX - radius;
        else if (minD === dRight) nx = c.maxX + radius;
        else if (minD === dTop) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
  }
  nx = THREE.MathUtils.clamp(nx, -2460, 2460);
  nz = THREE.MathUtils.clamp(nz, -2460, 2460);
  return [nx, nz];
}

const _riderPos = new THREE.Vector3();

export const GameCanvas: React.FC<GameCanvasProps> = ({
  activeHeroIndex,
  timeOfDay,
  started,
  audio,
  lanClient,
  touchInputRef,
  selectedWeaponRef,
  onHudUpdate,
  onSelectHero,
  onSelectWeapon,
  onLoadProgress,
  onReady,
  teleportTargetRef,
  clearWantedRef,
  summonTrainRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const activeHeroRef = useRef(activeHeroIndex);
  const timeOfDayRef = useRef(timeOfDay);
  const startedRef = useRef(started);
  const onHudRef = useRef(onHudUpdate);
  const onSelectHeroRef = useRef(onSelectHero);
  const onSelectWeaponRef = useRef(onSelectWeapon);
  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);

  activeHeroRef.current = activeHeroIndex;
  timeOfDayRef.current = timeOfDay;
  startedRef.current = started;
  onHudRef.current = onHudUpdate;
  onSelectHeroRef.current = onSelectHero;
  onSelectWeaponRef.current = onSelectWeapon;
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let outerDisposed = false;
    let cleanupInner: (() => void) | null = null;

    const initTimer = window.setTimeout(() => {
      if (outerDisposed || !container) return;
      onLoadProgressRef.current?.(18);

      const isMobile =
        /Android|webOS|Mobile|Redmi|Xiaomi/i.test(navigator.userAgent || '') ||
        (('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) &&
          Math.min(window.innerWidth, window.innerHeight) < 620);

      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas');
          const gl = probe.getContext('webgl2') || probe.getContext('webgl');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // Bright, vivid, comfortable exposure on both Redmi AMOLED/IPS & desktop displays
      renderer.toneMappingExposure = isMobile ? 1.04 : 0.98;
      const pixelRatio = isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2.25);
      renderer.setPixelRatio(pixelRatio);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      renderer.domElement.addEventListener('webglcontextrestored', onRestored);

      onLoadProgressRef.current?.(36);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#22304d');
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = isMobile ? 0.44 : 0.34;
      roomEnv.dispose();
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        60,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.25,
        3600,
      );

      onLoadProgressRef.current?.(54);
      const maxAniso = Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
      const world = buildDymerkaWorld(scene, maxAniso, { isMobile });
      onLoadProgressRef.current?.(82);

      // ALL 4 main heroes exist and live their own autonomous lives simultaneously!
      const heroRigs: CharacterRig[] = HERO_CHARACTERS.map((def) => {
        const rig = buildCharacterRig(def, world.textures.contactShadow, maxAniso);
        rig.root.visible = true;
        scene.add(rig.root);
        return rig;
      });

    const heroAgents = [
      {
        x: 0,
        y: 0.04,
        z: 30,
        yaw: Math.PI,
        waitTimer: 0,
        wpIdx: 0,
        waypoints: [
          { x: 0, z: 32 },
          { x: 20, z: 50 },
          { x: -12, z: 32 },
          { x: 52, z: 26 },
        ],
        lines: [
          'Гайда до вишки Wi-Fi або на станцію!',
          'У нашій хаті роутер ловить на всі 4 поділки і заряджає телефон.',
        ],
        lineIdx: 0,
      },
      {
        x: 24,
        y: 0.44,
        z: -13,
        yaw: 0,
        waitTimer: 1.5,
        wpIdx: 1,
        waypoints: [
          { x: 24, z: -13 },
          { x: 14, z: -13 },
          { x: 12, z: 22 },
          { x: 20, z: 51 },
        ],
        lines: [
          'Чуєш звук електрички? Це справжній інвертор розганяється!',
          'Сідай на будь-який поїзд прямо на платформі.',
        ],
        lineIdx: 0,
      },
      {
        x: -11,
        y: 0.04,
        z: 32,
        yaw: Math.PI * 0.5,
        waitTimer: 0.8,
        wpIdx: 1,
        waypoints: [
          { x: -11, z: 32 },
          { x: -11, z: 56 },
          { x: 10, z: 52 },
          { x: 26, z: 72 },
        ],
        lines: [
          'Я в Копієчці була, тут так класно можна заходити прямо всередину!',
          'Не заходь у чужі хати — сусіди одразу виженуть!',
        ],
        lineIdx: 0,
      },
      {
        x: 56,
        y: 0.04,
        z: 38,
        yaw: -Math.PI * 0.5,
        waitTimer: 1.2,
        wpIdx: 1,
        waypoints: [
          { x: 56, z: 38 },
          { x: 84, z: 56 },
          { x: 84, z: -56 },
          { x: 52, z: 26 },
        ],
        lines: [
          'Перевіряю сигнал на вишці Wi-Fi — Велика Димерка вся на зв’язку!',
          'Поїхали на завод Coca-Cola або на південну станцію Мономах!',
        ],
        lineIdx: 0,
      },
    ];
    heroAgents.forEach((a, i) => {
      heroRigs[i].root.position.set(a.x, a.y, a.z);
      heroRigs[i].root.rotation.y = a.yaw;
    });

    // Pool for LAN Beta remote player avatars
    const remoteRigs = new Map<string, { rig: CharacterRig; heroIndex: number }>();

    // Mobile-safe Bloom + GLSL Color Grading pipeline (works on Redmi/Android APK & desktop!):
    // Uses UnsignedByteType + samples:0 on mobile + half-res UnrealBloomPass + framebuffer check
    // with automatic zero-black-screen fallback to native renderer.render(scene, camera).
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let fxaaPass: ShaderPass | null = null;
    let gradePass: ShaderPass | null = null;
    let msaaTarget: THREE.WebGLRenderTarget | null = null;

    const applyColorGradePreset = (mode: TimeOfDay) => {
      if (!gradePass) return;
      const u = gradePass.material.uniforms;
      if (mode === 'sunset') {
        u.uShadowTint.value.set(-0.012, 0.002, 0.024);
        u.uHighlightTint.value.set(0.028, 0.012, -0.014);
        u.uVibrance.value = 0.19;
        u.uContrast.value = 1.07;
        u.uSaturation.value = 1.08;
        u.uVignette.value = 0.14;
        if (bloomPass) {
          bloomPass.strength = isMobile ? 0.2 : 0.26;
          bloomPass.threshold = 0.84;
        }
        renderer.toneMappingExposure = isMobile ? 1.05 : 1.0;
      } else if (mode === 'day') {
        u.uShadowTint.value.set(-0.01, 0.006, 0.02);
        u.uHighlightTint.value.set(0.016, 0.014, 0.002);
        u.uVibrance.value = 0.16;
        u.uContrast.value = 1.05;
        u.uSaturation.value = 1.04;
        u.uVignette.value = 0.1;
        if (bloomPass) {
          bloomPass.strength = isMobile ? 0.14 : 0.18;
          bloomPass.threshold = 0.88;
        }
        renderer.toneMappingExposure = isMobile ? 1.03 : 0.98;
      } else {
        u.uShadowTint.value.set(-0.014, 0.008, 0.032);
        u.uHighlightTint.value.set(0.024, 0.018, -0.01);
        u.uVibrance.value = 0.22;
        u.uContrast.value = 1.09;
        u.uSaturation.value = 1.1;
        u.uVignette.value = 0.18;
        if (bloomPass) {
          bloomPass.strength = isMobile ? 0.28 : 0.34;
          bloomPass.threshold = 0.78;
        }
        renderer.toneMappingExposure = isMobile ? 1.1 : 1.04;
      }
    };

    if (!isSoftwareGl) {
      try {
        const initW = Math.max(1, Math.floor(container.clientWidth * pixelRatio));
        const initH = Math.max(1, Math.floor(container.clientHeight * pixelRatio));
        const isWebGL2 = Boolean(renderer.capabilities.isWebGL2);
        // Critical Redmi/Android safety: NEVER use HalfFloatType or MSAA samples on mobile WebViews
        msaaTarget = new THREE.WebGLRenderTarget(initW, initH, {
          type: THREE.UnsignedByteType,
          format: THREE.RGBAFormat,
          samples: !isMobile && isWebGL2 ? 4 : 0,
          depthBuffer: true,
          stencilBuffer: false,
        });

        composer = new EffectComposer(renderer, msaaTarget);
        composer.setPixelRatio(pixelRatio);
        composer.setSize(container.clientWidth, container.clientHeight);
        composer.addPass(new RenderPass(scene, camera));

        // Half-resolution bloom keeps Android/Redmi FPS smooth while delivering crisp light glow
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(
            Math.max(1, Math.floor(container.clientWidth * 0.5)),
            Math.max(1, Math.floor(container.clientHeight * 0.5)),
          ),
          isMobile ? 0.2 : 0.26,
          0.36,
          0.84,
        );
        composer.addPass(bloomPass);

        const CinematicGradeShader = {
          uniforms: {
            tDiffuse: { value: null },
            uResolution: { value: new THREE.Vector2(initW, initH) },
            uSharpen: { value: isMobile ? 0.14 : 0.22 },
            uVibrance: { value: 0.19 },
            uSaturation: { value: 1.08 },
            uContrast: { value: 1.07 },
            uVignette: { value: 0.14 },
            uShadowTint: { value: new THREE.Vector3(-0.012, 0.002, 0.024) },
            uHighlightTint: { value: new THREE.Vector3(0.028, 0.012, -0.014) },
          },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform vec2 uResolution;
            uniform float uSharpen;
            uniform float uVibrance;
            uniform float uSaturation;
            uniform float uContrast;
            uniform float uVignette;
            uniform vec3 uShadowTint;
            uniform vec3 uHighlightTint;
            varying vec2 vUv;

            void main() {
              vec2 px = 1.0 / max(uResolution, vec2(1.0));
              vec3 c = texture2D(tDiffuse, vUv).rgb;
              vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb;
              vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
              vec3 e = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb;
              vec3 w = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;

              // Subtle unsharp-mask clarity
              vec3 blur = (n + s + e + w) * 0.25;
              vec3 detail = clamp(c - blur, vec3(-0.16), vec3(0.16));
              vec3 col = max(vec3(0.0), c + detail * uSharpen);

              // Split-tone color grading (cool winter shadows, warm golden highlights)
              float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
              col += mix(uShadowTint, uHighlightTint, smoothstep(0.18, 0.86, luma));

              // Natural vibrance + global saturation
              float maxC = max(col.r, max(col.g, col.b));
              float minC = min(col.r, min(col.g, col.b));
              float sat = maxC - minC;
              col = mix(vec3(luma), col, uSaturation + uVibrance * (1.0 - sat));

              // Filmic S-curve contrast
              vec3 sCurve = col * col * (3.0 - 2.0 * col);
              col = mix(col, sCurve, 0.16);
              col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 4.0);

              // Gentle cinematic vignette
              vec2 centered = vUv - 0.5;
              float vig = 1.0 - dot(centered, centered) * uVignette * 2.0;
              col *= clamp(vig, 0.82, 1.0);

              gl_FragColor = vec4(col, 1.0);
            }
          `,
        };
        gradePass = new ShaderPass(CinematicGradeShader);
        composer.addPass(gradePass);
        applyColorGradePreset(timeOfDayRef.current);

        if (!isMobile) {
          fxaaPass = new ShaderPass(FXAAShader);
          fxaaPass.material.uniforms.resolution.value.set(1 / initW, 1 / initH);
          composer.addPass(fxaaPass);
        }

        composer.addPass(new OutputPass());

        // Validate both composer & UnrealBloomPass framebuffers to prevent black screen on strict mobile drivers
        const gl = renderer.getContext();
        renderer.setRenderTarget(composer.readBuffer);
        let fbOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        if (fbOk && bloomPass.renderTargetsHorizontal?.length) {
          renderer.setRenderTarget(bloomPass.renderTargetsHorizontal[0]);
          fbOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        }
        renderer.setRenderTarget(null);
        if (!fbOk) {
          composer.dispose();
          composer = null;
          bloomPass = null;
          gradePass = null;
          fxaaPass = null;
          msaaTarget.dispose();
          msaaTarget = null;
        }
      } catch {
        composer = null;
        bloomPass = null;
        gradePass = null;
        fxaaPass = null;
        if (msaaTarget) {
          msaaTarget.dispose();
          msaaTarget = null;
        }
      }
    }

    const player = {
      x: 0,
      y: 0.04,
      z: 30,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI,
      onGround: true,
      stridePhase: 0,
      lastStepIndex: 0,
      drivingCar: null as DriveableCar | null,
      enteringCar: null as DriveableCar | null,
      ridingTrain: false,
      trainRideMode: 'inside' as 'inside' | 'roof',
      ridingWagonIdx: 1,
      enterAnimTimer: 0,
      enterStartX: 0,
      enterStartZ: 0,
      flowersPlaced: false,
      wantedStars: 0,
      wantedClearTimer: 0,
      wantedGraceTimer: 0,
      bustTimer: 0,
      bustedNotice: null as string | null,
      bustedNoticeTimer: 0,
      batteryLevel: 100,
      isCharging: false,
      chargingSource: null as 'router' | 'train' | null,
      chargeSoundTimer: 0,
      strangerHouseId: null as string | null,
      strangerKickTimer: 0,
      scoreKolos: 0,
      cash: 250,
      hp: 100,
      swingTimer: 0,
      attackCooldown: 0,
      stuntTime: 0,
      stuntBonusText: null as string | null,
      stuntBonusTimer: 0,
    };

    const showNotice = (msg: string, dur = 2.8) => {
      player.bustedNotice = msg;
      player.bustedNoticeTimer = dur;
    };
    const WEAPON_ORDER: WeaponKind[] = ['fists', 'club', 'bat', 'blade', 'pistol'];
    const doorCloseTimers = new Map<DriveableCar, number>();
    let lastAppliedWeapon: WeaponKind = selectedWeaponRef.current;
    let lastAppliedWeaponHero = activeHeroRef.current;
    heroRigs[activeHeroRef.current].setWeapon?.(lastAppliedWeapon);

    let camYaw = 0;
    let camPitch = 0.28;
    let lastHeroIdx = activeHeroRef.current;
    let lastTimeMode = timeOfDayRef.current;

    const keys = new Set<string>();
    let jumpQueued = false;
    let actionQueued = false;
    let hornQueued = false;
    let attackQueued = false;
    let trainModeToggleQueued = false;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      audio.unlock();
      const code = e.code;
      keys.add(code);
      if (code === 'Space') {
        jumpQueued = true;
      } else if (code === 'KeyE') {
        actionQueued = true;
      } else if (code === 'KeyH') {
        hornQueued = true;
      } else if (code === 'KeyF') {
        attackQueued = true;
      } else if (code === 'KeyC') {
        trainModeToggleQueued = true;
      } else if (code === 'Digit1') {
        onSelectWeaponRef.current?.(WEAPON_ORDER[0]);
      } else if (code === 'Digit2') {
        onSelectWeaponRef.current?.(WEAPON_ORDER[1]);
      } else if (code === 'Digit3') {
        onSelectWeaponRef.current?.(WEAPON_ORDER[2]);
      } else if (code === 'Digit4') {
        onSelectWeaponRef.current?.(WEAPON_ORDER[3]);
      } else if (code === 'Digit5') {
        onSelectWeaponRef.current?.(WEAPON_ORDER[4]);
      } else if (code === 'KeyQ') {
        onSelectHeroRef.current((activeHeroRef.current + 1) % HERO_CHARACTERS.length);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let mouseDragging = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    const onMouseDown = (e: MouseEvent) => {
      if (e.target !== renderer.domElement) return;
      audio.unlock();
      mouseDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!mouseDragging) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camYaw -= dx * 0.0055;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, 0.06, 1.05);
    };
    const onMouseUp = () => {
      mouseDragging = false;
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2.25);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      if (composer) {
        composer.setPixelRatio(pr);
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(
          Math.max(1, Math.floor(w * 0.5)),
          Math.max(1, Math.floor(h * 0.5)),
        );
      }
      const pw = Math.max(1, Math.floor(w * pr));
      const ph = Math.max(1, Math.floor(h * pr));
      if (fxaaPass) {
        fxaaPass.material.uniforms.resolution.value.set(1 / pw, 1 / ph);
      }
      if (gradePass) {
        gradePass.material.uniforms.uResolution.value.set(pw, ph);
      }
    };
    window.addEventListener('resize', onResize);

    _currentLookAt.set(player.x, player.y + 1.4, player.z);

    let frameId = 0;
    let disposed = false;
    let lastNow = performance.now();
    let elapsed = 0;
    let hudTimer = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const addWanted = (amount: number, minLevel = 1) => {
      if (player.wantedGraceTimer > 0 && amount < 2) return;
      player.wantedStars = Math.min(6, Math.max(minLevel, player.wantedStars + amount));
      player.wantedClearTimer = 0;
      player.wantedGraceTimer = 2.2;
    };

    const finishEnteringCar = (car: DriveableCar) => {
      const isBike = car.kind === 'bike';
      const wasOccupied = !isBike && car.npcDriverActive;
      car.npcDriverActive = false;
      car.policeChasing = false;
      if (!isBike) {
        car.doorOpenTarget = 0;
        doorCloseTimers.delete(car);
        audio.playDoorLatch();
      }
      if (wasOccupied) {
        // Spawn ejected NPC driver right beside the open door (with bat/club!)
        const ejectX = car.x - Math.cos(car.yaw) * 2.3;
        const ejectZ = car.z + Math.sin(car.yaw) * 2.3;
        const ejected = world.spawnEjectedDriver(car, ejectX, ejectZ, car.yaw);
        if (car.kind === 'police') {
          addWanted(2, 3);
          audio.speak('Поліція 102', 'Увага всім постам! Викрадено службове авто поліції!', 0.9, 1.05);
        } else {
          addWanted(1, 1);
          showNotice(`${ejected.name} викинутий із машини й біжить за вами!`, 3.2);
          audio.speak(ejected.name, 'Гей! Мою машину забрали! Ану вилазь!', 1.08, 1.08);
        }
      } else if (isBike) {
        audio.playBikeBell();
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          `Сів на ${car.name}! Тримай [Пробіл] або ВІЛІ, щоб робити трюк!`,
          HERO_CHARACTERS[activeHeroRef.current].voicePitch,
          HERO_CHARACTERS[activeHeroRef.current].voiceRate,
        );
      } else {
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          `Сідаю за кермо! ${car.name}. Вмикаю українське радіо.`,
          HERO_CHARACTERS[activeHeroRef.current].voicePitch,
          HERO_CHARACTERS[activeHeroRef.current].voiceRate,
        );
      }

      player.drivingCar = car;
      player.enteringCar = null;
      player.stuntTime = 0;
      player.vx = 0;
      player.vz = 0;
      if (!isBike && !audio.isRadioPlaying() && !audio.isMuted()) {
        audio.startRadio();
      }
    };

    const performPlayerAttack = () => {
      if (player.drivingCar || player.ridingTrain || player.enteringCar || player.attackCooldown > 0) {
        return;
      }
      const weapon = selectedWeaponRef.current;
      player.swingTimer = 1.0;
      player.attackCooldown = weapon === 'pistol' ? 0.34 : 0.42;
      audio.playHitSound(weapon);

      const range = weapon === 'pistol' ? 18 : weapon === 'bat' || weapon === 'club' ? 3.4 : 2.6;
      const dmg =
        weapon === 'pistol'
          ? 34
          : weapon === 'bat'
          ? 30
          : weapon === 'club'
          ? 26
          : weapon === 'blade'
          ? 24
          : 18;

      if (weapon === 'pistol') {
        const sparkX = player.x + Math.sin(player.yaw) * 4.5;
        const sparkZ = player.z + Math.cos(player.yaw) * 4.5;
        world.spawnHitSparks(sparkX, player.y + 1.25, sparkZ, '#38bdf8');
      }

      let targetNpc: (typeof world.npcs)[number] | null = null;
      let bestDist = range;
      const fwdX = Math.sin(player.yaw);
      const fwdZ = Math.cos(player.yaw);

      for (let i = 0; i < world.npcs.length; i++) {
        const npc = world.npcs[i];
        if (npc.ko) continue;
        const dx = npc.x - player.x;
        const dz = npc.z - player.z;
        const d = Math.hypot(dx, dz);
        if (d > bestDist) continue;
        if (d > 1.2) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          if (dot < (weapon === 'pistol' ? 0.65 : 0.15)) continue;
        }
        bestDist = d;
        targetNpc = npc;
      }

      if (!targetNpc) return;

      // Bloodless arcade sparks only!
      world.spawnHitSparks(
        targetNpc.x,
        1.25,
        targetNpc.z,
        weapon === 'pistol' ? '#38bdf8' : '#fde047',
      );
      targetNpc.hp = Math.max(0, targetNpc.hp - dmg);
      targetNpc.swingTimer = 0;

      // Knockback slightly
      const kdx = targetNpc.x - player.x;
      const kdz = targetNpc.z - player.z;
      const kd = Math.max(0.01, Math.hypot(kdx, kdz));
      targetNpc.x += (kdx / kd) * 0.45;
      targetNpc.z += (kdz / kd) * 0.45;

      if (targetNpc.hp <= 0) {
        targetNpc.ko = true;
        targetNpc.koTimer = 0;
        targetNpc.vengeful = false;
        targetNpc.policeCallActive = false;
        targetNpc.dizzyRing.visible = true;
        const reward = 100 + Math.floor(Math.random() * 250);
        world.spawnCashBundle(targetNpc.x, targetNpc.z, reward);
        showNotice(`Нокаут! ${targetNpc.name} впустив ${reward}₴ · Швидка 103 їде!`, 3.2);
      } else {
        // After 1st hit: 5-second police call countdown + flee or counter-attack
        if (!targetNpc.policeCallActive) {
          targetNpc.policeCallActive = true;
          targetNpc.policeCallTimer = 5.0;
          showNotice(`${targetNpc.name} викликає поліцію 102 (5 сек)!`, 2.6);
        }
        if (targetNpc.weapon !== 'fists' || targetNpc.isPolice) {
          targetNpc.vengeful = true;
          targetNpc.fleeTimer = 0;
        } else {
          targetNpc.fleeTimer = 6.5;
        }
      }
    };

    const performAction = (
      nearestCar: DriveableCar | null,
      nearestNpcIdx: number,
      nearestHeroIdx: number,
      nearestShop: ShopZone | null,
      nearCharger: boolean,
      boardInfo: { canBoard: boolean; wagonIdx: number },
      nearMemorial: boolean,
    ) => {
      if (player.enteringCar) return;
      if (player.ridingTrain) {
        const out = new THREE.Vector3();
        world.train.getExitWorldPos(player.ridingWagonIdx, out);
        player.x = out.x;
        player.z = out.z;
        player.y = world.getSurfaceAt(out.x, out.z).groundY;
        player.ridingTrain = false;
        player.trainRideMode = 'inside';
        heroRigs[activeHeroRef.current].root.visible = true;
        audio.playTrainDoorChime(0, false);
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          'Виходжу з поїзда! Ось ми й приїхали.',
          HERO_CHARACTERS[activeHeroRef.current].voicePitch,
          HERO_CHARACTERS[activeHeroRef.current].voiceRate,
        );
        return;
      }
      if (player.drivingCar) {
        const car = player.drivingCar;
        const isBike = car.kind === 'bike';
        car.speed = 0;
        car.wheeliePitch = 0;
        car.hopY = 0;
        car.hopVy = 0;
        if (!isBike) {
          car.doorOpenTarget = -1.05;
          doorCloseTimers.set(car, 0.75);
          audio.playDoorLatch();
        }
        const sideX = Math.cos(car.yaw) * (isBike ? 1.2 : 2.2);
        const sideZ = -Math.sin(car.yaw) * (isBike ? 1.2 : 2.2);
        const [ex, ez] = resolveAABBCollision(
          car.x + sideX,
          car.z + sideZ,
          0.45,
          world.colliders,
        );
        player.x = ex;
        player.z = ez;
        player.y = world.getSurfaceAt(ex, ez).groundY;
        player.drivingCar = null;
        player.stuntTime = 0;
        heroRigs[activeHeroRef.current].root.visible = true;
        if (!isBike) {
          audio.stopRadio();
        }
        return;
      }
      if (boardInfo.canBoard) {
        player.ridingTrain = true;
        player.trainRideMode = 'inside';
        player.ridingWagonIdx = boardInfo.wagonIdx;
        player.vx = 0;
        player.vz = 0;
        audio.playTrainDoorChime(0, true);
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          `Зайшов у ${world.train.name}! В салоні заряджається телефон, а [C] — зацеп на дах.`,
          HERO_CHARACTERS[activeHeroRef.current].voicePitch,
          HERO_CHARACTERS[activeHeroRef.current].voiceRate,
        );
        return;
      }
      if (nearCharger) {
        player.batteryLevel = Math.min(100, player.batteryLevel + 28);
        audio.playChargeSound();
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          'Поставив телефон Redmi на зарядку біля роутера!',
          HERO_CHARACTERS[activeHeroRef.current].voicePitch,
          HERO_CHARACTERS[activeHeroRef.current].voiceRate,
        );
        return;
      }
      if (nearestCar) {
        nearestCar.speed = 0;
        if (nearestCar.kind !== 'bike') {
          nearestCar.doorOpenTarget = -1.15;
          audio.playDoorLatch();
          audio.playCarStealSound();
        } else {
          audio.playBikeBell();
        }
        player.enteringCar = nearestCar;
        player.enterAnimTimer = nearestCar.kind === 'bike' ? 0.25 : 0.45;
        player.enterStartX = player.x;
        player.enterStartZ = player.z;
        return;
      }
      if (nearestHeroIdx >= 0) {
        const agent = heroAgents[nearestHeroIdx];
        const def = HERO_CHARACTERS[nearestHeroIdx];
        const line = agent.lines[agent.lineIdx % agent.lines.length];
        agent.lineIdx++;
        agent.waitTimer = 4.5;
        agent.yaw = Math.atan2(player.x - agent.x, player.z - agent.z);
        audio.speak(def.name, line, def.voicePitch, def.voiceRate);
        return;
      }
      if (nearestShop) {
        audio.playShopBuyChime();
        if (nearestShop.kind === 'police') {
          player.wantedStars = 0;
          player.wantedClearTimer = 0;
        }
        audio.speak(nearestShop.speaker, nearestShop.line, nearestShop.pitch, 1.0);
        return;
      }
      if (nearestNpcIdx >= 0 && !world.npcs[nearestNpcIdx].ko) {
        const npc = world.npcs[nearestNpcIdx];
        const line = npc.dialogue[npc.dialogueIdx % npc.dialogue.length];
        npc.dialogueIdx++;
        npc.waitTimer = 4.0;
        npc.yaw = Math.atan2(player.x - npc.x, player.z - npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        audio.speak(npc.name, line, npc.pitch, 1.0);
        return;
      }
      if (nearMemorial) {
        player.flowersPlaced = true;
        world.memorialFlowersGroup.visible = true;
        audio.playMemorialChime();
        audio.speak(
          HERO_CHARACTERS[activeHeroRef.current].name,
          'Світла пам’ять. Ми завжди пам’ятаємо тебе.',
          HERO_CHARACTERS[activeHeroRef.current].voicePitch * 0.94,
          0.92,
        );
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastNow) / 1000;
      lastNow = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      if (player.wantedGraceTimer > 0) player.wantedGraceTimer -= dt;
      if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt * 2.6);
      if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
      if (player.stuntBonusTimer > 0) {
        player.stuntBonusTimer -= dt;
        if (player.stuntBonusTimer <= 0) player.stuntBonusText = null;
      }
      if (player.bustedNoticeTimer > 0) {
        player.bustedNoticeTimer -= dt;
        if (player.bustedNoticeTimer <= 0) player.bustedNotice = null;
      }

      // Sync active hero's 3D equipped prop (weapon/gear)
      if (
        selectedWeaponRef.current !== lastAppliedWeapon ||
        activeHeroRef.current !== lastAppliedWeaponHero
      ) {
        lastAppliedWeapon = selectedWeaponRef.current;
        lastAppliedWeaponHero = activeHeroRef.current;
        heroRigs.forEach((r, idx) =>
          r.setWeapon?.(idx === activeHeroRef.current ? lastAppliedWeapon : 'fists'),
        );
      }

      // Decay swinging car doors after exiting
      for (const [dCar, timer] of doorCloseTimers.entries()) {
        const nextT = timer - dt;
        if (nextT <= 0) {
          dCar.doorOpenTarget = 0;
          doorCloseTimers.delete(dCar);
        } else {
          doorCloseTimers.set(dCar, nextT);
        }
      }

      if (clearWantedRef.current) {
        clearWantedRef.current = false;
        player.wantedStars = 0;
        player.wantedClearTimer = 0;
      }

      if (timeOfDayRef.current !== lastTimeMode) {
        lastTimeMode = timeOfDayRef.current;
        world.setTimeOfDay(lastTimeMode, scene);
        applyColorGradePreset(lastTimeMode);
      }

      if (summonTrainRef.current) {
        const req = summonTrainRef.current;
        summonTrainRef.current = null;
        if (player.ridingTrain) {
          player.ridingTrain = false;
          heroRigs[activeHeroRef.current].root.visible = true;
        }
        world.train.summonNearVillage(req === 'random' ? undefined : req);
        audio.playTrainHorn(25, world.train.type);
      }

      if (activeHeroRef.current !== lastHeroIdx) {
        // Save departing hero's live position so they keep living autonomously!
        const prev = heroAgents[lastHeroIdx];
        prev.x = player.x;
        prev.y = Math.max(0.04, player.y);
        prev.z = player.z;
        prev.yaw = player.yaw;
        heroRigs[lastHeroIdx].root.visible = true;

        if (player.drivingCar) {
          player.drivingCar.speed = 0;
          player.drivingCar = null;
          audio.stopRadio();
        }
        player.ridingTrain = false;
        player.enteringCar = null;

        lastHeroIdx = activeHeroRef.current;
        const next = heroAgents[lastHeroIdx];
        player.x = next.x;
        player.y = next.y;
        player.z = next.z;
        player.yaw = next.yaw;
        player.vx = 0;
        player.vz = 0;
        heroRigs[lastHeroIdx].root.visible = true;
      }

      if (teleportTargetRef.current) {
        const tp = teleportTargetRef.current;
        teleportTargetRef.current = null;
        if (player.drivingCar) {
          player.drivingCar.speed = 0;
          player.drivingCar = null;
          audio.stopRadio();
        }
        player.ridingTrain = false;
        player.enteringCar = null;
        player.x = tp.x;
        player.z = tp.z;
        player.y = world.getSurfaceAt(tp.x, tp.z).groundY + 0.1;
        player.vx = 0;
        player.vz = 0;
        heroRigs[activeHeroRef.current].root.visible = true;
      }

      const ti = touchInputRef.current;
      if (ti.lookDeltaX !== 0 || ti.lookDeltaY !== 0) {
        camYaw -= ti.lookDeltaX * 0.0065;
        camPitch = THREE.MathUtils.clamp(
          camPitch + ti.lookDeltaY * 0.005,
          0.06,
          1.05,
        );
        ti.lookDeltaX = 0;
        ti.lookDeltaY = 0;
      }
      if (ti.jumpQueued) {
        jumpQueued = true;
        ti.jumpQueued = false;
      }
      if (ti.actionQueued) {
        actionQueued = true;
        ti.actionQueued = false;
      }
      if (ti.hornQueued) {
        hornQueued = true;
        ti.hornQueued = false;
      }
      if (ti.attackQueued) {
        attackQueued = true;
        ti.attackQueued = false;
      }
      if (ti.trainModeToggleQueued) {
        trainModeToggleQueued = true;
        ti.trainModeToggleQueued = false;
      }

      let nearestCar: DriveableCar | null = null;
      let minCarDist = 4.2;
      for (let i = 0; i < world.cars.length; i++) {
        const c = world.cars[i];
        const d = Math.hypot(c.x - player.x, c.z - player.z);
        if (d < minCarDist) {
          minCarDist = d;
          nearestCar = c;
        }
      }

      let nearestNpcIdx = -1;
      let minNpcDist = 3.4;
      let crowdNearness = 0;
      for (let i = 0; i < world.npcs.length; i++) {
        const n = world.npcs[i];
        if (n.ko) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d < 16) crowdNearness = Math.max(crowdNearness, 1 - d / 16);
        if (d < minNpcDist) {
          minNpcDist = d;
          nearestNpcIdx = i;
        }
      }

      let nearestHeroIdx = -1;
      let minHeroDist = 3.5;
      for (let i = 0; i < heroAgents.length; i++) {
        if (i === activeHeroRef.current) continue;
        const a = heroAgents[i];
        const d = Math.hypot(a.x - player.x, a.z - player.z);
        if (d < minHeroDist) {
          minHeroDist = d;
          nearestHeroIdx = i;
        }
      }

      let nearestShop: ShopZone | null = null;
      let minShopDist = 4.6;
      for (let i = 0; i < world.shopZones.length; i++) {
        const s = world.shopZones[i];
        const d = Math.hypot(s.x - player.x, s.z - player.z);
        if (d < minShopDist) {
          minShopDist = d;
          nearestShop = s;
        }
      }

      const chargerDist = Math.hypot(
        player.x - world.chargingStationPos.x,
        player.z - world.chargingStationPos.z,
      );
      const routerDist = Math.hypot(
        player.x - world.heroRouterPos.x,
        player.z - world.heroRouterPos.z,
      );
      const nearCharger = chargerDist < 3.6 || routerDist < 3.8;
      const boardInfo = world.train.getBoardingPose(player.x, player.z);

      const memDist = Math.hypot(
        world.memorialPos.x + 1.4 - player.x,
        world.memorialPos.z - player.z,
      );
      const nearMemorial = memDist < 4.2;

      if (startedRef.current) {
        if (actionQueued) {
          performAction(
            nearestCar,
            nearestNpcIdx,
            nearestHeroIdx,
            nearestShop,
            nearCharger,
            boardInfo,
            nearMemorial,
          );
        }
        if (hornQueued) {
          if (player.ridingTrain) {
            audio.playTrainHorn(0, world.train.type);
          } else if (player.drivingCar) {
            if (player.drivingCar.kind === 'bike') {
              audio.playBikeBell();
            } else {
              audio.playCarHorn();
            }
          }
        }
        if (trainModeToggleQueued && player.ridingTrain) {
          player.trainRideMode = player.trainRideMode === 'inside' ? 'roof' : 'inside';
          audio.playDoorLatch();
          showNotice(
            player.trainRideMode === 'roof'
              ? 'ЗАЦЕП на даху поїзда! Тримайся міцніше!'
              : 'Повернувся в салон — телефон заряджається!',
            2.4,
          );
        }
        if (attackQueued) {
          performPlayerAttack();
        }
      }
      actionQueued = false;
      hornQueued = false;
      attackQueued = false;
      trainModeToggleQueued = false;

      let inX = ti.moveX;
      let inY = ti.moveY;
      if (startedRef.current) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) inY -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inY += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;
      }
      const inMag = Math.hypot(inX, inY);
      if (inMag > 1) {
        inX /= inMag;
        inY /= inMag;
      }
      const sprinting =
        ti.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight');

      const surf = world.getSurfaceAt(player.x, player.z);

      if (player.ridingTrain) {
        const pose = world.train.getRiderWorldPos(
          player.ridingWagonIdx,
          _riderPos,
          player.trainRideMode,
        );
        player.x = _riderPos.x;
        player.y = _riderPos.y;
        player.z = _riderPos.z;
        player.yaw = Math.atan2(pose.dirX, pose.dirZ);
        const rig = heroRigs[activeHeroRef.current];
        if (player.trainRideMode === 'roof') {
          rig.root.visible = true;
          rig.root.position.set(player.x, player.y, player.z);
          rig.root.rotation.y = player.yaw;
          animateCharacterRig(rig, 0, elapsed * 4, false, false, elapsed);
          rig.bodyGroup.position.y = 0.72;
          rig.leftLeg.rotation.x = -0.35;
          rig.rightLeg.rotation.x = 0.35;
          rig.leftArm.rotation.x = -0.55;
          rig.rightArm.rotation.x = -0.55;
        } else {
          rig.root.visible = false;
        }
        if (!mouseDragging && Math.abs(world.train.speed) > 1.0) {
          const desiredCam = player.yaw + Math.PI;
          let diff = desiredCam - camYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          camYaw += diff * Math.min(1, dt * 1.1);
        }
      } else if (player.enteringCar) {
        // --- CAR STEAL / ENTER ANIMATION ---
        const car = player.enteringCar;
        const isBike = car.kind === 'bike';
        const dur = isBike ? 0.25 : 0.45;
        player.enterAnimTimer -= dt;
        const progress = 1 - Math.max(0, player.enterAnimTimer) / dur;
        const doorX = car.x + Math.cos(car.yaw) * (isBike ? 0.7 : 1.15);
        const doorZ = car.z - Math.sin(car.yaw) * (isBike ? 0.7 : 1.15);
        player.x = THREE.MathUtils.lerp(player.enterStartX, doorX, progress);
        player.z = THREE.MathUtils.lerp(player.enterStartZ, doorZ, progress);
        player.y = 0.04 + Math.sin(progress * Math.PI) * 0.42;
        player.yaw = Math.atan2(car.x - player.enterStartX, car.z - player.enterStartZ);

        const rig = heroRigs[activeHeroRef.current];
        rig.root.position.set(player.x, player.y, player.z);
        rig.root.rotation.y = player.yaw;
        animateCharacterRig(rig, 6.5, progress * 8, true, false, elapsed);

        if (player.enterAnimTimer <= 0) {
          finishEnteringCar(car);
        }
      } else if (player.drivingCar) {
        // --- VEHICLE & BICYCLE DRIVING PHYSICS ---
        const car = player.drivingCar;
        const isBike = car.kind === 'bike';
        const throttle = -inY;
        const steerInput = -inX;
        const topSpeed = isBike ? 17.5 : 26;

        if (throttle > 0.05) {
          car.speed = THREE.MathUtils.damp(car.speed, topSpeed * throttle, isBike ? 3.2 : 2.2, dt);
        } else if (throttle < -0.05) {
          car.speed = THREE.MathUtils.damp(car.speed, (isBike ? 6 : 11) * throttle, 3.0, dt);
        } else {
          car.speed = THREE.MathUtils.damp(car.speed, 0, 2.8, dt);
        }

        const wheelieWanted =
          isBike &&
          (ti.wheelieHeld || keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight')) &&
          car.speed > 2.2;

        if (isBike) {
          if (jumpQueued && (car.hopY ?? 0) <= 0.01) {
            car.hopVy = 6.2;
            audio.playJump();
          }
          jumpQueued = false;

          const curY = car.hopY ?? 0;
          let curVy = (car.hopVy ?? 0) - 18 * dt;
          let nextY = curY + curVy * dt;
          if (nextY <= 0) {
            nextY = 0;
            curVy = 0;
          }
          car.hopY = nextY;
          car.hopVy = curVy;

          const targetPitch = wheelieWanted ? -0.52 : -throttle * 0.03;
          car.wheeliePitch = THREE.MathUtils.damp(car.wheeliePitch ?? 0, targetPitch, 8.5, dt);
          if (car.bodyPitchGroup) {
            car.bodyPitchGroup.rotation.x = car.wheeliePitch;
          }

          if (wheelieWanted) {
            player.stuntTime += dt;
          } else if (player.stuntTime > 0) {
            if (player.stuntTime >= 0.75) {
              const bonus = Math.round(player.stuntTime * 80);
              player.cash += bonus;
              player.stuntBonusText = `Вілі! +${bonus}₴`;
              player.stuntBonusTimer = 2.6;
              audio.playStuntChime();
            }
            player.stuntTime = 0;
          }
        } else {
          if (jumpQueued) {
            car.speed = THREE.MathUtils.damp(car.speed, 0, 9.5, dt);
            jumpQueued = false;
          }
        }

        car.steer = THREE.MathUtils.damp(car.steer, steerInput * (isBike ? 0.7 : 0.55), 8.5, dt);
        if (Math.abs(car.speed) > 0.35) {
          const dirSign = car.speed >= 0 ? 1 : -1;
          car.yaw +=
            car.steer *
            dirSign *
            Math.min(1, Math.abs(car.speed) / (isBike ? 4 : 6)) *
            (isBike ? 3.1 : 2.4) *
            dt;
        }

        const nextX = car.x + Math.sin(car.yaw) * car.speed * dt;
        const nextZ = car.z + Math.cos(car.yaw) * car.speed * dt;
        const [rx, rz] = resolveAABBCollision(
          nextX,
          nextZ,
          isBike ? 0.72 : 1.45,
          world.colliders,
        );
        if (Math.abs(rx - nextX) > 0.05 || Math.abs(rz - nextZ) > 0.05) {
          car.speed *= 0.35;
        }
        car.x = rx;
        car.z = rz;

        // Vehicle / bike collisions with NPCs (bloodless sparks + cash bundle on KO!)
        if (Math.abs(car.speed) > 5.0) {
          for (let i = 0; i < world.npcs.length; i++) {
            const npc = world.npcs[i];
            if (npc.ko) continue;
            if (Math.hypot(car.x - npc.x, car.z - npc.z) < (isBike ? 1.45 : 2.25)) {
              const pushX = npc.x - car.x;
              const pushZ = npc.z - car.z;
              const pd = Math.max(0.01, Math.hypot(pushX, pushZ));
              npc.x += (pushX / pd) * 1.4;
              npc.z += (pushZ / pd) * 1.4;
              world.spawnHitSparks(npc.x, 1.15, npc.z, '#fde047');
              npc.hp = Math.max(0, npc.hp - (isBike ? 22 : 42));
              if (npc.hp <= 0) {
                npc.ko = true;
                npc.koTimer = 0;
                npc.policeCallActive = false;
                npc.dizzyRing.visible = true;
                world.spawnCashBundle(npc.x, npc.z, 100 + Math.floor(Math.random() * 200));
              } else {
                npc.fleeTimer = 6.0;
                if (!npc.policeCallActive) {
                  npc.policeCallActive = true;
                  npc.policeCallTimer = 5.0;
                }
              }
              addWanted(1, 1);
            }
          }
          if (!isBike) {
            for (let i = 0; i < world.cars.length; i++) {
              const oc = world.cars[i];
              if (oc !== car && oc.kind === 'police' && Math.hypot(car.x - oc.x, car.z - oc.z) < 3.6) {
                addWanted(1, 2);
              }
            }
          }
        }

        // Big train collision bump
        if (Math.hypot(car.x - world.train.x, car.z - world.train.z) < 5.5) {
          car.z += car.z >= world.train.z ? 2.8 : -2.8;
          car.speed = -car.speed * 0.3;
        }

        car.group.position.set(car.x, 0.04 + (car.hopY ?? 0), car.z);
        car.group.rotation.y = car.yaw;
        if (!isBike) {
          car.group.rotation.x = THREE.MathUtils.damp(
            car.group.rotation.x,
            -throttle * 0.025,
            6,
            dt,
          );
        }

        const wheelRot = (car.speed / 0.36) * dt;
        for (let w = 0; w < car.wheels.length; w++) {
          car.wheels[w].rotation.x += wheelRot;
        }
        for (let p = 0; p < car.frontPivots.length; p++) {
          car.frontPivots[p].rotation.y = car.steer;
        }

        player.x = car.x;
        player.y = 0.6 + (car.hopY ?? 0);
        player.z = car.z;
        player.yaw = car.yaw;

        const rig = heroRigs[activeHeroRef.current];
        if (isBike) {
          const wp = car.wheeliePitch ?? 0;
          rig.root.visible = true;
          rig.root.position.set(
            car.x - Math.sin(car.yaw) * 0.14,
            0.34 + (car.hopY ?? 0) + Math.abs(wp) * 0.28,
            car.z - Math.cos(car.yaw) * 0.14,
          );
          rig.root.rotation.y = car.yaw;
          animateCharacterRig(rig, 0, elapsed, false, false, elapsed);
          rig.bodyGroup.rotation.x = wp * 0.72;
          rig.leftArm.rotation.x = -1.0;
          rig.rightArm.rotation.x = -1.0;
          const pedalPhase = elapsed * Math.max(1, Math.abs(car.speed) * 1.15);
          rig.leftLeg.rotation.x = -0.85 + Math.sin(pedalPhase) * 0.32;
          rig.rightLeg.rotation.x = -0.85 - Math.sin(pedalPhase) * 0.32;
        } else {
          rig.root.visible = false;
          rig.bodyGroup.rotation.x = 0;
        }

        const autoYaw = car.yaw + Math.PI;
        if (Math.abs(car.speed) > 2.5 && !mouseDragging) {
          let diff = autoYaw - camYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          camYaw += diff * Math.min(1, dt * 1.6);
        }
      } else {
        // --- ON-FOOT CHARACTER PHYSICS ---
        _forward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
        _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));

        const maxSpeed = sprinting ? 9.8 : 5.2;
        const moveWorldX = _forward.x * -inY + _right.x * inX;
        const moveWorldZ = _forward.z * -inY + _right.z * inX;
        const targetVx = moveWorldX * maxSpeed;
        const targetVz = moveWorldZ * maxSpeed;

        const accel = player.onGround ? 14 : 5;
        player.vx = THREE.MathUtils.damp(player.vx, targetVx, accel, dt);
        player.vz = THREE.MathUtils.damp(player.vz, targetVz, accel, dt);

        if (jumpQueued && player.onGround) {
          player.vy = 8.4;
          player.onGround = false;
          audio.playJump();
        }
        jumpQueued = false;

        player.vy -= 22 * dt;

        const nextX = player.x + player.vx * dt;
        const nextZ = player.z + player.vz * dt;
        const [colX, colZ] = resolveAABBCollision(
          nextX,
          nextZ,
          0.42,
          world.colliders,
        );

        let px = colX;
        let pz = colZ;
        for (let i = 0; i < world.cars.length; i++) {
          const c = world.cars[i];
          const dx = px - c.x;
          const dz = pz - c.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.1 && d > 0.001) {
            px = c.x + (dx / d) * 2.1;
            pz = c.z + (dz / d) * 2.1;
          }
        }

        if (
          world.train.speed > 6 &&
          Math.hypot(px - world.train.x, pz - world.train.z) < 3.4
        ) {
          pz += pz >= world.train.z ? 2.4 : -2.4;
          player.vx *= -0.4;
        }

        player.x = px;
        player.z = pz;
        player.y += player.vy * dt;

        const groundY = world.getSurfaceAt(player.x, player.z).groundY;
        if (player.y <= groundY) {
          if (!player.onGround && player.vy < -4) {
            audio.playLand();
          }
          player.y = groundY;
          player.vy = 0;
          player.onGround = true;
        } else {
          player.onGround = false;
        }

        const horizSpeed = Math.hypot(player.vx, player.vz);
        if (horizSpeed > 0.3) {
          const desiredYaw = Math.atan2(player.vx, player.vz);
          let diff = desiredYaw - player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.yaw += diff * Math.min(1, dt * 12);

          if (player.onGround) {
            player.stridePhase += horizSpeed * 1.45 * dt;
            const stepIdx = Math.floor(player.stridePhase / Math.PI);
            if (stepIdx !== player.lastStepIndex) {
              player.lastStepIndex = stepIdx;
              audio.playFootstep(surf.surface, sprinting);
            }
          }
        }

        const rig = heroRigs[activeHeroRef.current];
        rig.root.position.set(player.x, player.y, player.z);
        rig.root.rotation.y = player.yaw;
        rig.bodyGroup.rotation.x = 0;
        animateCharacterRig(
          rig,
          horizSpeed,
          player.stridePhase,
          !player.onGround,
          false,
          elapsed,
          player.swingTimer,
        );
      }

      // Collect dropped cash bundles (₴)
      const pickedCash = world.collectCashNear(player.x, player.z, 2.3);
      if (pickedCash > 0) {
        player.cash += pickedCash;
        audio.playCashPickup();
        showNotice(`+${pickedCash}₴ підібрано!`, 1.8);
      }

      // Simulate the other 3 heroes living their own autonomous lives!
      for (let i = 0; i < heroAgents.length; i++) {
        if (i === activeHeroRef.current) continue;
        const agent = heroAgents[i];
        const rig = heroRigs[i];
        rig.root.visible = true;
        if (agent.waitTimer > 0) {
          agent.waitTimer -= dt;
          animateCharacterRig(rig, 0, elapsed, false, false, elapsed + i * 1.3);
        } else {
          const wp = agent.waypoints[agent.wpIdx];
          const dx = wp.x - agent.x;
          const dz = wp.z - agent.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.7) {
            agent.wpIdx = (agent.wpIdx + 1) % agent.waypoints.length;
            agent.waitTimer = 2.6 + (i % 3) * 1.1;
          } else {
            const spd = 2.05 + (i % 2) * 0.25;
            agent.x += (dx / d) * spd * dt;
            agent.z += (dz / d) * spd * dt;
            agent.y = world.getSurfaceAt(agent.x, agent.z).groundY;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - agent.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            agent.yaw += diff * Math.min(1, dt * 6);
            animateCharacterRig(rig, spd, elapsed * 5.2 + i, false, false, elapsed + i);
          }
        }
        rig.root.position.set(agent.x, agent.y, agent.z);
        rig.root.rotation.y = agent.yaw;
      }

      // Check stranger house entry -> angry resident yells & kicks player out!
      let activeStrangerHouse = null;
      if (!player.drivingCar && !player.ridingTrain) {
        for (let i = 0; i < world.houseZones.length; i++) {
          const hz = world.houseZones[i];
          if (
            !hz.isHeroesHome &&
            player.x >= hz.minX &&
            player.x <= hz.maxX &&
            player.z >= hz.minZ &&
            player.z <= hz.maxZ
          ) {
            activeStrangerHouse = hz;
            break;
          }
        }
      }
      if (activeStrangerHouse) {
        if (player.strangerHouseId !== activeStrangerHouse.id) {
          player.strangerHouseId = activeStrangerHouse.id;
          player.strangerKickTimer = 1.65;
          audio.playKickOutSound();
          audio.speak(
            activeStrangerHouse.ownerName,
            'Ей! Чого ти зайшов у чужу хату? Ану геть звідси!',
            activeStrangerHouse.ownerPitch,
            1.08,
          );
        } else {
          player.strangerKickTimer -= dt;
          if (player.strangerKickTimer <= 0) {
            player.x = activeStrangerHouse.exitX;
            player.z = activeStrangerHouse.exitZ;
            player.y = world.getSurfaceAt(player.x, player.z).groundY;
            player.strangerHouseId = null;
            player.bustedNotice = `${activeStrangerHouse.ownerName} вигнав вас із чужої хати!`;
            player.bustedNoticeTimer = 2.8;
            audio.playKickOutSound();
          }
        }
      } else {
        player.strangerHouseId = null;
        player.strangerKickTimer = 0;
      }

      // Phone Battery & Wi-Fi Tower / Home Router calculation
      const towerDist = Math.hypot(
        player.x - world.wifiTowerPos.x,
        player.z - world.wifiTowerPos.z,
      );
      const nearRouterNow = routerDist < 9.5;
      const wifiBars = nearRouterNow
        ? 4
        : towerDist < 210
        ? 4
        : towerDist < 540
        ? 3
        : towerDist < 1100
        ? 2
        : towerDist < 1900
        ? 1
        : 0;

      const chargingOnTrain = player.ridingTrain && player.trainRideMode === 'inside';
      const chargingAtRouter = !player.drivingCar && !player.ridingTrain && nearCharger;
      player.isCharging = chargingAtRouter || chargingOnTrain;
      player.chargingSource = chargingOnTrain
        ? 'train'
        : chargingAtRouter
        ? 'router'
        : null;
      if (player.isCharging) {
        const rate = chargingOnTrain ? 22 : 24;
        player.batteryLevel = Math.min(100, player.batteryLevel + rate * dt);
        player.chargeSoundTimer -= dt;
        if (player.chargeSoundTimer <= 0 && player.batteryLevel < 99) {
          player.chargeSoundTimer = 2.6;
          audio.playChargeSound();
        }
      } else {
        const drainRate = (audio.isRadioPlaying() ? 0.35 : 0.14) + (lanClient ? 0.04 : 0);
        player.batteryLevel = Math.max(5, player.batteryLevel - drainRate * dt);
      }

      // Update world
      world.update(
        dt,
        elapsed,
        player.x,
        player.z,
        player.drivingCar,
        player.ridingTrain,
        player.wantedStars,
        {
          onHorn: (dist, tType) => audio.playTrainHorn(dist, tType),
          onBrakeHiss: (dist) => audio.playAirBrakeHiss(dist),
          onDoorChime: (dist, closing) => audio.playTrainDoorChime(dist, closing),
        },
        (newScore) => {
          player.scoreKolos = newScore;
          audio.playGoalSound();
          audio.speak('Стадіон «Колос»', `ГОЛ! Рахунок: ${newScore}!`, 1.15, 1.05);
        },
        {
          onPlayerHit: (dmg, attackerName, weapon) => {
            player.hp = Math.max(0, player.hp - dmg);
            audio.playHitSound(weapon);
            world.spawnHitSparks(player.x, player.y + 1.15, player.z, '#fb7185');
            if (player.hp <= 0) {
              player.hp = 100;
              player.wantedStars = 0;
              player.wantedClearTimer = 0;
              if (player.drivingCar) {
                player.drivingCar.speed = 0;
                player.drivingCar = null;
                audio.stopRadio();
              }
              player.x = 20;
              player.z = 56;
              player.y = 0.04;
              heroRigs[activeHeroRef.current].root.visible = true;
              showNotice('Швидка 103 доставила вас додому! Здоров’я відновлено.', 3.6);
            } else {
              showNotice(`${attackerName} вдарив вас (${WEAPON_NAMES[weapon]})!`, 2.0);
            }
          },
          onPoliceCalledByNpc: (npcName) => {
            addWanted(1, 1);
            showNotice(`${npcName} викликав поліцію 102!`, 2.8);
            audio.speak('Поліція 102', `Виклик від громадянина: ${npcName}. Патруль виїжджає!`, 0.92, 1.04);
          },
          onNpcRevived: (npcName) => {
            showNotice(`Швидка 103 привела до тями: ${npcName}`, 2.4);
          },
          onPlayerEjectedByNpc: (npcName, weapon) => {
            const car = player.drivingCar;
            if (car) {
              car.speed = 0;
              car.doorOpenTarget = -1.15;
              doorCloseTimers.set(car, 0.9);
              const ex = car.x - Math.cos(car.yaw) * 2.4;
              const ez = car.z + Math.sin(car.yaw) * 2.4;
              player.x = ex;
              player.z = ez;
              player.y = world.getSurfaceAt(ex, ez).groundY;
              player.drivingCar = null;
              heroRigs[activeHeroRef.current].root.visible = true;
              audio.stopRadio();
            }
            audio.playDoorLatch();
            audio.playHitSound(weapon);
            player.hp = Math.max(10, player.hp - 8);
            world.spawnHitSparks(player.x, player.y + 1.15, player.z, '#fde047');
            showNotice(`${npcName} витяг вас із машини!`, 2.8);
          },
          onAmbulanceSiren: (dist) => audio.playAmbulancePulse(dist),
        },
      );

      // Police Chase & Wanted Clear / Arrest logic
      let nearestPoliceDist = 999;
      for (let i = 0; i < world.cars.length; i++) {
        const c = world.cars[i];
        if (c.kind === 'police' && c !== player.drivingCar && c.npcDriverActive) {
          nearestPoliceDist = Math.min(
            nearestPoliceDist,
            Math.hypot(c.x - player.x, c.z - player.z),
          );
        }
      }
      for (let i = 0; i < world.npcs.length; i++) {
        const n = world.npcs[i];
        if (n.isPolice) {
          nearestPoliceDist = Math.min(
            nearestPoliceDist,
            Math.hypot(n.x - player.x, n.z - player.z),
          );
        }
      }

      if (player.wantedStars > 0) {
        if (nearestPoliceDist > 42) {
          player.wantedClearTimer += dt;
          player.bustTimer = 0;
          if (player.wantedClearTimer >= 13) {
            player.wantedStars = 0;
            player.wantedClearTimer = 0;
          }
        } else {
          player.wantedClearTimer = Math.max(0, player.wantedClearTimer - dt * 0.6);
          const playerSlow = !player.drivingCar || Math.abs(player.drivingCar.speed) < 2.5;
          if (nearestPoliceDist < 3.4 && playerSlow) {
            player.bustTimer += dt;
            if (player.bustTimer >= 2.2) {
              player.wantedStars = 0;
              player.bustTimer = 0;
              player.wantedClearTimer = 0;
              if (player.drivingCar) {
                player.drivingCar.speed = 0;
                player.drivingCar = null;
                audio.stopRadio();
              }
              player.x = -12;
              player.z = 2;
              player.y = 0.04;
              player.bustedNotice = 'ЗАТРИМАНО ПОЛІЦІЄЮ! Вас доставлено до відділку.';
              player.bustedNoticeTimer = 4.0;
              audio.speak('Поліція 102', 'Ви затримані. Штраф сплачено, більше не порушуйте!', 0.9, 1.0);
            }
          } else {
            player.bustTimer = 0;
          }
        }
      }

      // Sync LAN Beta remote players
      const heroSpeed = player.drivingCar
        ? Math.abs(player.drivingCar.speed)
        : Math.hypot(player.vx, player.vz);
      lanClient.sendMove(
        HERO_CHARACTERS[activeHeroRef.current].name,
        activeHeroRef.current,
        player.x,
        player.y,
        player.z,
        player.yaw,
        heroSpeed,
        Boolean(player.drivingCar),
      );
      const remotes = lanClient.getRemotePlayers();
      const activeIds = new Set(remotes.map((r) => r.id));
      for (const [id, entry] of remoteRigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.rig.root);
          entry.rig.textures.forEach((t) => t.dispose());
          remoteRigs.delete(id);
        }
      }
      for (const rp of remotes) {
        let entry = remoteRigs.get(rp.id);
        const targetHeroIdx = Math.max(0, Math.min(HERO_CHARACTERS.length - 1, rp.heroIndex));
        if (!entry || entry.heroIndex !== targetHeroIdx) {
          if (entry) {
            scene.remove(entry.rig.root);
            entry.rig.textures.forEach((t) => t.dispose());
          }
          const rig = buildCharacterRig(
            HERO_CHARACTERS[targetHeroIdx],
            world.textures.contactShadow,
            maxAniso,
          );
          scene.add(rig.root);
          entry = { rig, heroIndex: targetHeroIdx };
          remoteRigs.set(rp.id, entry);
        }
        entry.rig.root.position.set(rp.x, rp.y, rp.z);
        entry.rig.root.rotation.y = rp.yaw;
        animateCharacterRig(entry.rig, rp.speed, elapsed * 6, false, rp.inVehicle, elapsed);
      }

      // Spatial Audio Loop Update
      const trainDist = player.ridingTrain
        ? 0
        : Math.hypot(world.train.x - player.x, world.train.z - player.z);
      const crossingDist = Math.hypot(player.x, -20 - player.z);
      const crossingActive =
        Math.abs(world.train.z + 20) < 28 &&
        world.train.x > -72 &&
        world.train.x < 105;
      const district = world.getDistrictAt(player.x, player.z);

      audio.updateSpatialLoops({
        dt,
        trainDist,
        trainSpeed: world.train.speed,
        trainType: world.train.type,
        trainState: world.train.state,
        ridingTrain: player.ridingTrain,
        crossingActive,
        crossingDist,
        inVehicle: Boolean(player.drivingCar),
        vehicleSpeed: player.drivingCar ? player.drivingCar.speed : 0,
        crowdNearness,
        inCemetery: district.includes('Кладбище'),
        policeActive: player.wantedStars > 0,
        policeDist: nearestPoliceDist,
      });

      // Third-person Camera / Lobby flyover
      if (!startedRef.current) {
        const orbitAngle = elapsed * 0.14;
        _lookAtGoal.set(0, 5.5, 22);
        _currentLookAt.lerp(_lookAtGoal, 1 - Math.exp(-3 * dt));
        _camGoal.set(
          Math.sin(orbitAngle) * 58,
          21 + Math.sin(elapsed * 0.25) * 3.5,
          22 + Math.cos(orbitAngle) * 58,
        );
        camera.position.lerp(_camGoal, 1 - Math.exp(-3 * dt));
        camera.lookAt(_currentLookAt);
      } else {
        const camDist = player.ridingTrain ? 13.5 : player.drivingCar ? 8.6 : 5.2;
        const camHeightOffset = player.ridingTrain ? 2.6 : player.drivingCar ? 2.4 : 1.55;
        _lookAtGoal.set(player.x, player.y + camHeightOffset, player.z);
        _currentLookAt.lerp(_lookAtGoal, 1 - Math.exp(-12 * dt));

        const cosP = Math.cos(camPitch);
        _camGoal.set(
          _currentLookAt.x + Math.sin(camYaw) * cosP * camDist,
          Math.max(0.65, _currentLookAt.y + Math.sin(camPitch) * camDist),
          _currentLookAt.z + Math.cos(camYaw) * cosP * camDist,
        );
        camera.position.lerp(_camGoal, 1 - Math.exp(-14 * dt));
        camera.lookAt(_currentLookAt);
      }

      const speedKmh = player.ridingTrain
        ? Math.abs(world.train.speed) * 3.6
        : player.drivingCar
        ? Math.abs(player.drivingCar.speed) * 3.6
        : Math.hypot(player.vx, player.vz) * 3.6;
      const targetFov = 58 + Math.min(14, speedKmh * 0.16);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
        camera.updateProjectionMatrix();
      }

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        let actionPrompt: string | null = null;
        let actionKind: HudSnapshot['actionKind'] = null;
        if (player.ridingTrain) {
          actionPrompt = 'Вийти з поїзда';
          actionKind = 'train_exit';
        } else if (player.drivingCar) {
          actionPrompt =
            player.drivingCar.kind === 'bike' ? 'Злізти з веліка' : 'Вийти з авто';
          actionKind = player.drivingCar.kind === 'bike' ? 'bike_exit' : 'car_exit';
        } else if (boardInfo.canBoard) {
          actionPrompt = `Зайти в ${world.train.name}`;
          actionKind = 'train_board';
        } else if (nearCharger) {
          actionPrompt = 'Зарядити телефон біля роутера';
          actionKind = 'charge_phone';
        } else if (nearestCar) {
          if (nearestCar.kind === 'bike') {
            actionPrompt = `Сісти на ${nearestCar.name}`;
            actionKind = 'bike_enter';
          } else if (nearestCar.npcDriverActive) {
            actionPrompt = `Викрасти ${nearestCar.name}`;
            actionKind = 'car_steal';
          } else {
            actionPrompt = `Сісти в ${nearestCar.name}`;
            actionKind = 'car_enter';
          }
        } else if (nearestHeroIdx >= 0) {
          actionPrompt = `Поговорити з ${HERO_CHARACTERS[nearestHeroIdx].name}`;
          actionKind = 'hero_talk';
        } else if (nearestShop) {
          actionPrompt = nearestShop.prompt;
          actionKind = nearestShop.kind === 'police' ? 'police_desk' : 'shop_buy';
        } else if (nearestNpcIdx >= 0) {
          actionPrompt = `Поговорити з ${world.npcs[nearestNpcIdx].name}`;
          actionKind = 'npc_talk';
        } else if (nearMemorial) {
          actionPrompt = player.flowersPlaced
            ? 'Вшанувати пам’ять'
            : 'Покласти квіти та вшанувати пам’ять';
          actionKind = 'memorial';
        }

        const onBike = Boolean(player.drivingCar && player.drivingCar.kind === 'bike');
        const wheelieActive =
          onBike && Math.abs(player.drivingCar?.wheeliePitch ?? 0) > 0.25;

        onHudRef.current({
          district,
          playerX: player.x,
          playerZ: player.z,
          playerYaw: player.yaw,
          speedKmh: Math.round(speedKmh),
          inVehicle: Boolean(player.drivingCar),
          onBike,
          wheelieActive,
          vehicleName: player.drivingCar ? player.drivingCar.name : null,
          ridingTrain: player.ridingTrain,
          trainRideMode: player.trainRideMode,
          trainX: world.train.x,
          trainZ: world.train.z,
          trainType: world.train.type,
          trainName: world.train.name,
          trainSpeedKmh: Math.round(Math.abs(world.train.speed) * 3.6),
          trainState: world.train.state,
          actionPrompt,
          actionKind,
          flowersPlaced: player.flowersPlaced,
          wantedStars: player.wantedStars,
          wantedCooldown: player.wantedStars > 0 ? Math.min(1, player.wantedClearTimer / 13) : 0,
          bustedNotice: player.bustedNotice,
          batteryLevel: Math.round(player.batteryLevel),
          isCharging: player.isCharging,
          chargingSource: player.chargingSource,
          wifiBars,
          nearRouter: nearRouterNow,
          inStrangerHouse: Boolean(player.strangerHouseId),
          scoreKolos: player.scoreKolos,
          cash: player.cash,
          playerHp: player.hp,
          weapon: selectedWeaponRef.current,
          stuntBonusText: player.stuntBonusText,
          policeCallAlert: world.getMinPoliceCallTimer(),
          ambulanceActive: world.isAmbulanceActive(),
          heroMarkers: heroAgents.map((a, idx) => ({
            id: HERO_CHARACTERS[idx].id,
            name: HERO_CHARACTERS[idx].name,
            x: idx === activeHeroRef.current ? player.x : a.x,
            z: idx === activeHeroRef.current ? player.z : a.z,
            isActive: idx === activeHeroRef.current,
          })),
          cars: world.cars.map((c) => ({ x: c.x, z: c.z, kind: c.kind })),
        });
      }

      if (composer && !isSoftwareGl) {
        try {
          composer.render();
        } catch {
          composer = null;
          renderer.render(scene, camera);
        }
      } else {
        renderer.render(scene, camera);
      }

      if (!firstFrameSent) {
        firstFrameSent = true;
        onLoadProgressRef.current?.(100);
        onReadyRef.current?.();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    let firstFrameSent = false;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    cleanupInner = () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);

      heroRigs.forEach((rig) => {
        rig.textures.forEach((t) => t.dispose());
      });
      for (const entry of remoteRigs.values()) {
        entry.rig.textures.forEach((t) => t.dispose());
      }
      world.dispose();
      envTex.dispose();
      if (composer) {
        composer.dispose();
      }
      if (msaaTarget) {
        msaaTarget.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    }, 16);

    return () => {
      outerDisposed = true;
      window.clearTimeout(initTimer);
      if (cleanupInner) cleanupInner();
    };
  }, [audio, lanClient, teleportTargetRef, clearWantedRef, summonTrainRef, touchInputRef, selectedWeaponRef]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0b0f19]/90 text-slate-200 z-30">
          <div className="text-center px-6 py-4 rounded-xl bg-slate-900 border border-slate-700">
            <p className="font-display text-lg font-bold">
              Відновлення 3D графіки...
            </p>
            <p className="text-sm text-slate-400 mt-1">
              Зачекайте секунду або оновіть сторінку.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
