import * as THREE from 'three';
import { TimeOfDay } from './types';

export interface WorldExtrasHandle {
  update: (elapsed: number, playerX: number, playerZ: number) => void;
  setTimeOfDay: (mode: TimeOfDay) => void;
  dispose: () => void;
}

export interface WorldExtrasConfig {
  scene: THREE.Scene;
  isMobile: boolean;
  lampCoords: [number, number, number][];
  wifiTowerPos: THREE.Vector3;
  memorialPos: THREE.Vector3;
  chimneyOrigins: [number, number, number][];
  cityBillboardTex: THREE.Texture;
  snowNormalTex: THREE.Texture;
  graniteNormalTex: THREE.Texture;
}

/**
 * Builds high-craft procedural geometry (ExtrudeGeometry arch & shelters,
 * LatheGeometry ornate lamp finials & urns, displaced snow-topped boulders,
 * icicle clusters), Fresnel-faded volumetric light cones & sunbeams, and
 * 100% GPU-driven ShaderMaterial particle systems (snowstorm, frost sparkles,
 * chimney smoke & lantern embers). Zero CPU per-frame vertex loops!
 */
export function buildWorldExtras(cfg: WorldExtrasConfig): WorldExtrasHandle {
  const {
    scene,
    isMobile,
    lampCoords,
    wifiTowerPos,
    memorialPos,
    chimneyOrigins,
    cityBillboardTex,
    snowNormalTex,
    graniteNormalTex,
  } = cfg;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // =========================================================================
  // 1. PROCEDURAL GEOMETRY
  // =========================================================================

  const darkIronMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.72,
      roughness: 0.34,
    }),
  );
  // Clone snow normal map with 2x2 repeat so boulders & arch snow caps stay crisp (not 160x160 terrain scale)
  const localSnowNormal = snowNormalTex.clone();
  localSnowNormal.repeat.set(2, 2);
  localSnowNormal.wrapS = THREE.RepeatWrapping;
  localSnowNormal.wrapT = THREE.RepeatWrapping;
  localSnowNormal.needsUpdate = true;

  const snowMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#eef5fc',
      normalMap: localSnowNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.8,
      metalness: 0.02,
    }),
  );
  const graniteMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#334155',
      normalMap: graniteNormalTex,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  const icicleMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#dbeafe',
      roughness: 0.12,
      metalness: 0.05,
      transmission: 0.45,
      transparent: true,
      opacity: 0.82,
      ior: 1.31,
    }),
  );
  const portalGlowMat = regMat(
    new THREE.MeshBasicMaterial({
      color: '#fde68a',
    }),
  );

  // 1A) Extruded & beveled grand arched welcome portal «ВЕЛИКА ДИМЕРКА» at z = 78
  {
    const portalShape = new THREE.Shape();
    portalShape.moveTo(-10.5, 0);
    portalShape.lineTo(-10.5, 6.2);
    portalShape.quadraticCurveTo(-10.5, 11.4, 0, 11.6);
    portalShape.quadraticCurveTo(10.5, 11.4, 10.5, 6.2);
    portalShape.lineTo(10.5, 0);
    portalShape.lineTo(7.8, 0);
    portalShape.lineTo(7.8, 5.9);
    portalShape.quadraticCurveTo(7.8, 9.1, 0, 9.2);
    portalShape.quadraticCurveTo(-7.8, 9.1, -7.8, 5.9);
    portalShape.lineTo(-7.8, 0);
    portalShape.closePath();

    const archGeo = regGeo(
      new THREE.ExtrudeGeometry(portalShape, {
        depth: 1.35,
        bevelEnabled: true,
        bevelThickness: 0.22,
        bevelSize: 0.18,
        bevelSegments: 3,
        curveSegments: 18,
      }),
    );
    archGeo.translate(0, 0, -0.675);

    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, 78);

    const archMesh = new THREE.Mesh(archGeo, graniteMat);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    archGroup.add(archMesh);

    // Warm LED strip outlining the arch crest
    const rimMesh = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(8.5, 0.11, 8, 28, Math.PI)),
      portalGlowMat,
    );
    rimMesh.position.set(0, 5.85, 0.92);
    rimMesh.scale.set(0.95, 0.42, 1);
    archGroup.add(rimMesh);

    const rimMeshBack = rimMesh.clone();
    rimMeshBack.position.z = -0.92;
    archGroup.add(rimMeshBack);

    // Sculpted snow cap draped on top of the arch
    const capGeo = regGeo(new THREE.CapsuleGeometry(0.65, 11.2, 6, 12));
    const capMesh = new THREE.Mesh(capGeo, snowMat);
    capMesh.rotation.z = Math.PI / 2;
    capMesh.position.set(0, 11.55, 0);
    capMesh.scale.set(1, 0.45, 1.35);
    archGroup.add(capMesh);

    // Crown signboard plaque
    const signMat = regMat(
      new THREE.MeshStandardMaterial({
        map: cityBillboardTex,
        roughness: 0.45,
        emissive: new THREE.Color('#f59e0b'),
        emissiveMap: cityBillboardTex,
        emissiveIntensity: 0.35,
      }),
    );
    const signFront = new THREE.Mesh(regGeo(new THREE.BoxGeometry(7.2, 2.2, 0.16)), signMat);
    signFront.position.set(0, 10.3, 0.98);
    archGroup.add(signFront);
    const signBack = signFront.clone();
    signBack.position.z = -0.98;
    signBack.rotation.y = Math.PI;
    archGroup.add(signBack);

    // Hanging icicles underneath the arch
    const icicleGeo = regGeo(new THREE.ConeGeometry(0.08, 0.65, 5));
    icicleGeo.rotateX(Math.PI);
    for (let i = -6; i <= 6; i++) {
      const t = i / 6;
      const iy = 9.1 - t * t * 1.15;
      const ic = new THREE.Mesh(icicleGeo, icicleMat);
      const len = 0.55 + Math.abs(Math.sin(i * 2.1)) * 0.75;
      ic.scale.set(0.85, len, 0.85);
      ic.position.set(i * 1.02, iy - len * 0.25, 0.62);
      archGroup.add(ic);
    }

    scene.add(archGroup);
  }

  // 1B) Extruded curved-roof winter bus stop shelters (station plaza & avenue)
  {
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-1.35, 0);
    roofShape.quadraticCurveTo(0, 0.65, 1.35, 0);
    roofShape.lineTo(1.35, 0.16);
    roofShape.quadraticCurveTo(0, 0.82, -1.35, 0.16);
    roofShape.closePath();
    const shelterRoofGeo = regGeo(
      new THREE.ExtrudeGeometry(roofShape, {
        depth: 5.2,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
        curveSegments: 12,
      }),
    );
    shelterRoofGeo.translate(0, 0, -2.6);

    const glassMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        roughness: 0.14,
        metalness: 0.05,
        transparent: true,
        opacity: 0.42,
      }),
    );
    const benchWoodMat = regMat(
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.84 }),
    );
    const shelterPostGeo = regGeo(new THREE.CylinderGeometry(0.06, 0.07, 2.5, 8));
    const benchGeo = regGeo(new THREE.BoxGeometry(0.55, 0.09, 3.6));
    const glassBackGeo = regGeo(new THREE.BoxGeometry(0.08, 2.15, 4.9));
    const icGeo = regGeo(new THREE.ConeGeometry(0.045, 0.38, 4));
    icGeo.rotateX(Math.PI);

    const shelterSpots: [number, number, number][] = [
      [-9.5, 22, 0],
      [9.5, 22, Math.PI],
      [14.5, -2.5, -Math.PI / 2],
    ];
    shelterSpots.forEach(([sx, sz, sYaw]) => {
      const sg = new THREE.Group();
      sg.position.set(sx, 0.04, sz);
      sg.rotation.y = sYaw;

      const roof = new THREE.Mesh(shelterRoofGeo, darkIronMat);
      roof.position.set(0, 2.5, 0);
      roof.castShadow = true;
      sg.add(roof);

      const snowCap = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(2.15, 0.16, 4.95)),
        snowMat,
      );
      snowCap.position.set(0, 2.95, 0);
      sg.add(snowCap);

      [-2.35, 2.35].forEach((pz) => {
        [-0.9, 0.9].forEach((px) => {
          const post = new THREE.Mesh(shelterPostGeo, darkIronMat);
          post.position.set(px, 1.25, pz);
          post.castShadow = true;
          sg.add(post);
        });
      });

      const glass = new THREE.Mesh(glassBackGeo, glassMat);
      glass.position.set(-0.92, 1.32, 0);
      sg.add(glass);

      const bench = new THREE.Mesh(benchGeo, benchWoodMat);
      bench.position.set(-0.55, 0.52, 0);
      bench.castShadow = true;
      sg.add(bench);

      // Tiny icicles along front lip
      for (let k = -4; k <= 4; k++) {
        const ic = new THREE.Mesh(icGeo, icicleMat);
        ic.position.set(1.22, 2.38, k * 0.56);
        ic.scale.y = 0.65 + (Math.abs(k) % 3) * 0.3;
        sg.add(ic);
      }

      scene.add(sg);
    });
  }

  // 1C) LatheGeometry ornate cast-iron bases for streetlamps & granite memorial urns
  {
    const basePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.3, 0.14),
      new THREE.Vector2(0.22, 0.24),
      new THREE.Vector2(0.25, 0.34),
      new THREE.Vector2(0.16, 0.52),
      new THREE.Vector2(0.19, 0.68),
      new THREE.Vector2(0.13, 0.92),
      new THREE.Vector2(0.0, 0.92),
    ];
    const lampBaseGeo = regGeo(new THREE.LatheGeometry(basePts, 10));
    const lampBaseInst = new THREE.InstancedMesh(lampBaseGeo, darkIronMat, lampCoords.length);
    const dummy = new THREE.Object3D();
    lampCoords.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 0, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampBaseInst.setMatrixAt(i, dummy.matrix);
    });
    lampBaseInst.instanceMatrix.needsUpdate = true;
    lampBaseInst.castShadow = !isMobile;
    scene.add(lampBaseInst);

    // Ornate lathed memorial urns flanking the monument
    const urnPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.22, 0.0),
      new THREE.Vector2(0.14, 0.14),
      new THREE.Vector2(0.1, 0.28),
      new THREE.Vector2(0.28, 0.52),
      new THREE.Vector2(0.31, 0.72),
      new THREE.Vector2(0.22, 0.88),
      new THREE.Vector2(0.27, 0.96),
      new THREE.Vector2(0.18, 0.96),
    ];
    const urnGeo = regGeo(new THREE.LatheGeometry(urnPts, 12));
    [-1.7, 1.7].forEach((offsetZ) => {
      const urn = new THREE.Mesh(urnGeo, graniteMat);
      urn.position.set(memorialPos.x + 1.0, 0.02, memorialPos.z + offsetZ);
      urn.castShadow = true;
      scene.add(urn);
    });
  }

  // 1D) Procedural vertex-displaced boulders with snow-capped vertex colors (InstancedMesh)
  {
    const boulderGeo = regGeo(new THREE.IcosahedronGeometry(1.0, isMobile ? 1 : 2));
    const pos = boulderGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      const n =
        1.0 +
        Math.sin(tmp.x * 3.1 + tmp.z * 2.4) * 0.16 +
        Math.cos(tmp.y * 4.2 - tmp.x * 2.7) * 0.12 +
        Math.sin(tmp.z * 5.0 + tmp.y * 1.9) * 0.08;
      tmp.multiplyScalar(n);
      tmp.y *= 0.68;
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z);

      const snowAmt = THREE.MathUtils.clamp((tmp.y + 0.05) * 1.65, 0, 1);
      const rockR = 0.28;
      const rockG = 0.31;
      const rockB = 0.36;
      colors[i * 3] = THREE.MathUtils.lerp(rockR, 0.92, snowAmt);
      colors[i * 3 + 1] = THREE.MathUtils.lerp(rockG, 0.95, snowAmt);
      colors[i * 3 + 2] = THREE.MathUtils.lerp(rockB, 1.0, snowAmt);
    }
    boulderGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    boulderGeo.computeVertexNormals();

    const boulderMat = regMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        normalMap: snowNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.84,
        metalness: 0.04,
      }),
    );
    const boulderCount = isMobile ? 65 : 110;
    const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < boulderCount * 3 && placed < boulderCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const dist = 56 + ((i * 73.13) % 190);
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;
      // Avoid roads & center plaza
      if (Math.abs(bx) < 16 || Math.abs(bz + 20) < 14 || Math.abs(bz - 10) < 12) continue;
      if (Math.abs(bx - 70) < 14) continue;
      const s = 0.65 + ((i * 0.47) % 1.45);
      dummy.position.set(bx, s * 0.24, bz);
      dummy.rotation.set(0, (i * 1.13) % (Math.PI * 2), 0);
      dummy.scale.set(s * 1.25, s * 0.78, s * 0.95);
      dummy.updateMatrix();
      boulders.setMatrixAt(placed++, dummy.matrix);
    }
    boulders.count = placed;
    boulders.instanceMatrix.needsUpdate = true;
    boulders.receiveShadow = true;
    scene.add(boulders);
  }

  // =========================================================================
  // 2. VOLUMETRIC LIGHT (Fresnel-faded additive GLSL shafts & cones)
  // =========================================================================

  const volSharedTime = { value: 0 };
  const lampConeIntensity = { value: 0.34 };
  const sunShaftIntensity = { value: 0.14 };
  const sunShaftColor = { value: new THREE.Color('#ffd39e') };
  const lampConeColor = { value: new THREE.Color('#ffd584') };

  const makeVolumetricMaterial = (
    uColor: { value: THREE.Color },
    uIntensity: { value: number },
    topFade: number,
  ) =>
    regMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor,
          uIntensity,
          uTime: volSharedTime,
          uTopFade: { value: topFade },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          uniform float uTime;
          uniform float uTopFade;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vec3 viewDir = normalize(vViewPos);
            // Smooth Fresnel edge fade so cone never looks like a hard geometry shell
            float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
            // Soft bottom & top vertical gradients
            float vFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, uTopFade, vUv.y);
            // Subtle floating winter dust shimmer
            float shimmer = 0.9 + 0.1 * sin(vUv.y * 14.0 - uTime * 0.9 + vUv.x * 6.283);
            float alpha = edge * vFade * uIntensity * shimmer;
            gl_FragColor = vec4(uColor * alpha, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );

  // 2A) Volumetric streetlamp cones
  const lampVolMat = makeVolumetricMaterial(lampConeColor, lampConeIntensity, 0.98);
  const lampConeGeo = regGeo(new THREE.CylinderGeometry(0.18, 2.9, 5.2, 16, 1, true));
  lampCoords.forEach(([lx, lz, dir]) => {
    const cone = new THREE.Mesh(lampConeGeo, lampVolMat);
    cone.position.set(lx + dir * 0.85, 2.42, lz);
    cone.raycast = () => {};
    scene.add(cone);
  });

  // 2B) Dramatic angled winter sun god-ray shafts drifting over central square & portal
  const sunVolMat = makeVolumetricMaterial(sunShaftColor, sunShaftIntensity, 0.88);
  const shaftGeo = regGeo(new THREE.CylinderGeometry(2.6, 8.8, 42, 14, 1, true));
  const shaftSpots: [number, number, number, number][] = [
    [0, 17, 46, 0.42],
    [18, 18, 20, 0.38],
    [-16, 17, 36, 0.44],
    [0, 19, 76, 0.36],
  ];
  const sunShafts: THREE.Mesh[] = [];
  shaftSpots.forEach(([sx, sy, sz, tilt]) => {
    const shaft = new THREE.Mesh(shaftGeo, sunVolMat);
    shaft.position.set(sx, sy, sz);
    shaft.rotation.set(0.28, 0.45, tilt);
    shaft.raycast = () => {};
    scene.add(shaft);
    sunShafts.push(shaft);
  });

  // 2C) Rotating volumetric Wi-Fi tower aviation beacon beam
  const beaconBeamColor = { value: new THREE.Color('#38bdf8') };
  const beaconBeamIntensity = { value: 0.28 };
  const beaconBeamMat = makeVolumetricMaterial(beaconBeamColor, beaconBeamIntensity, 0.92);
  const beaconBeamGeo = regGeo(new THREE.CylinderGeometry(0.25, 3.8, 28, 12, 1, true));
  beaconBeamGeo.translate(0, -14, 0);
  const wifiBeaconPivot = new THREE.Group();
  wifiBeaconPivot.position.set(wifiTowerPos.x, 34.4, wifiTowerPos.z);
  const beaconBeamA = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
  beaconBeamA.rotation.z = Math.PI * 0.44;
  wifiBeaconPivot.add(beaconBeamA);
  const beaconBeamB = new THREE.Mesh(beaconBeamGeo, beaconBeamMat);
  beaconBeamB.rotation.z = -Math.PI * 0.44;
  wifiBeaconPivot.add(beaconBeamB);
  scene.add(wifiBeaconPivot);

  // =========================================================================
  // 3. GPU PARTICLE SYSTEMS (100% vertex-shader driven, 0 CPU updates!)
  // =========================================================================

  const gpuTime = { value: 0 };
  const gpuPlayerPos = { value: new THREE.Vector3(0, 0, 30) };
  const snowTint = { value: new THREE.Color('#ffffff') };
  const snowOpacity = { value: 0.9 };

  // 3A) Swirling GPU Winter Snowstorm (mod-wrapped around player in vertex shader!)
  const snowCount = isMobile ? 2600 : 4200;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount * 3); // x: speed, y: size, z: phase
  const boxW = 92;
  const boxH = 28;
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = Math.random() * boxW;
    snowPos[i * 3 + 1] = Math.random() * boxH;
    snowPos[i * 3 + 2] = Math.random() * boxW;
    snowSeed[i * 3] = 2.6 + Math.random() * 2.8;
    snowSeed[i * 3 + 1] = 0.7 + Math.random() * 1.15;
    snowSeed[i * 3 + 2] = Math.random() * Math.PI * 2;
  }
  const gpuSnowGeo = regGeo(new THREE.BufferGeometry());
  gpuSnowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  gpuSnowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 3));

  const gpuSnowMat = regMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: gpuTime,
        uPlayerPos: gpuPlayerPos,
        uColor: snowTint,
        uOpacity: snowOpacity,
        uBoxSize: { value: new THREE.Vector3(boxW, boxH, boxW) },
      },
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform vec3 uPlayerPos;
        uniform vec3 uBoxSize;
        varying float vAlpha;
        varying float vGlint;
        void main() {
          float fall = uTime * aSeed.x;
          float windX = uTime * 1.15 + sin(uTime * 0.75 + aSeed.z) * 2.2;
          float windZ = uTime * 0.45 + cos(uTime * 0.62 + aSeed.z * 1.3) * 1.8;

          vec3 rel = vec3(
            mod(position.x + windX - uPlayerPos.x + uBoxSize.x * 0.5, uBoxSize.x) - uBoxSize.x * 0.5,
            mod(position.y - fall, uBoxSize.y),
            mod(position.z + windZ - uPlayerPos.z + uBoxSize.z * 0.5, uBoxSize.z) - uBoxSize.z * 0.5
          );
          vec3 worldPos = vec3(uPlayerPos.x + rel.x, rel.y, uPlayerPos.z + rel.z);
          vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
          float dist = max(1.0, -mvPos.z);

          gl_PointSize = clamp((175.0 * aSeed.y) / dist, 1.6, 16.0);
          float hFade = smoothstep(0.0, 2.5, rel.y) * smoothstep(uBoxSize.y, uBoxSize.y - 3.5, rel.y);
          float dFade = smoothstep(uBoxSize.x * 0.52, uBoxSize.x * 0.24, length(rel.xz));
          vAlpha = hFade * dFade;
          vGlint = 0.72 + 0.28 * sin(uTime * 3.8 + aSeed.z * 5.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vGlint;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv);
          if (r > 0.5) discard;
          float soft = pow(1.0 - r * 2.0, 1.55);
          float a = soft * vAlpha * vGlint * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
    }),
  );
  const gpuSnow = new THREE.Points(gpuSnowGeo, gpuSnowMat);
  gpuSnow.frustumCulled = false;
  gpuSnow.raycast = () => {};
  scene.add(gpuSnow);

  // 3B) GPU Twinkling Frost Diamond Sparkles on the ground
  const sparkleCount = isMobile ? 650 : 1100;
  const spPos = new Float32Array(sparkleCount * 3);
  const spPhase = new Float32Array(sparkleCount);
  for (let i = 0; i < sparkleCount; i++) {
    spPos[i * 3] = Math.random() * 76;
    spPos[i * 3 + 1] = 0.08 + Math.random() * 0.14;
    spPos[i * 3 + 2] = Math.random() * 76;
    spPhase[i] = Math.random() * Math.PI * 2;
  }
  const spGeo = regGeo(new THREE.BufferGeometry());
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('aPhase', new THREE.BufferAttribute(spPhase, 1));
  const spMat = regMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: gpuTime,
        uPlayerPos: gpuPlayerPos,
        uColor: { value: new THREE.Color('#e0f2fe') },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform vec3 uPlayerPos;
        varying float vTwinkle;
        void main() {
          vec3 rel = vec3(
            mod(position.x - uPlayerPos.x + 38.0, 76.0) - 38.0,
            position.y,
            mod(position.z - uPlayerPos.z + 38.0, 76.0) - 38.0
          );
          vec3 wp = vec3(uPlayerPos.x + rel.x, rel.y, uPlayerPos.z + rel.z);
          vec4 mvPos = modelViewMatrix * vec4(wp, 1.0);
          float pulse = max(0.0, sin(uTime * 2.4 + aPhase * 3.1));
          vTwinkle = pow(pulse, 5.0) * smoothstep(38.0, 14.0, length(rel.xz));
          gl_PointSize = clamp((190.0 * (0.4 + vTwinkle)) / max(1.0, -mvPos.z), 1.0, 12.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vTwinkle;
        void main() {
          if (vTwinkle < 0.04) discard;
          vec2 uv = abs(gl_PointCoord - 0.5);
          // Crisp 4-point ice diamond glint
          float star = max(0.0, 1.0 - (uv.x + uv.y) * 2.6);
          float core = max(0.0, 1.0 - length(uv) * 2.2);
          float a = clamp(star * 0.9 + core * 0.6, 0.0, 1.0) * vTwinkle;
          gl_FragColor = vec4(uColor * 1.4, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const frostSparkles = new THREE.Points(spGeo, spMat);
  frostSparkles.frustumCulled = false;
  frostSparkles.raycast = () => {};
  scene.add(frostSparkles);

  // 3C) GPU Chimney Smoke Plumes + Warm Memorial Candle Embers
  const puffsPerChimney = isMobile ? 22 : 30;
  const totalSmoke = chimneyOrigins.length * puffsPerChimney;
  const smOrigin = new Float32Array(totalSmoke * 3);
  const smSeed = new Float32Array(totalSmoke * 2); // x: phase, y: scale
  let si = 0;
  chimneyOrigins.forEach(([cx, cy, cz]) => {
    for (let k = 0; k < puffsPerChimney; k++) {
      smOrigin[si * 3] = cx;
      smOrigin[si * 3 + 1] = cy;
      smOrigin[si * 3 + 2] = cz;
      smSeed[si * 2] = k / puffsPerChimney + Math.random() * 0.04;
      smSeed[si * 2 + 1] = 0.75 + Math.random() * 0.65;
      si++;
    }
  });
  const smGeo = regGeo(new THREE.BufferGeometry());
  smGeo.setAttribute('position', new THREE.BufferAttribute(smOrigin, 3));
  smGeo.setAttribute('aSeed', new THREE.BufferAttribute(smSeed, 2));
  const smMat = regMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: gpuTime,
        uColor: { value: new THREE.Color('#dbe4f0') },
      },
      vertexShader: `
        attribute vec2 aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float life = fract(uTime * 0.14 + aSeed.x);
          vec3 wp = position + vec3(
            life * 3.8 + sin(uTime * 0.8 + aSeed.x * 16.0) * (0.25 + life * 0.9),
            life * 8.6,
            life * 1.9 + cos(uTime * 0.65 + aSeed.x * 12.0) * (0.2 + life * 0.5)
          );
          vec4 mvPos = modelViewMatrix * vec4(wp, 1.0);
          float sz = (0.7 + life * 2.8) * aSeed.y;
          gl_PointSize = clamp((sz * 340.0) / max(1.0, -mvPos.z), 2.0, 56.0);
          vAlpha = smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.25, life) * 0.34;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float soft = pow(1.0 - r * 2.0, 1.8);
          gl_FragColor = vec4(uColor, soft * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    }),
  );
  const gpuSmoke = new THREE.Points(smGeo, smMat);
  gpuSmoke.frustumCulled = false;
  gpuSmoke.raycast = () => {};
  scene.add(gpuSmoke);

  // Warm floating embers rising near memorial candles
  const emberCount = 48;
  const embPos = new Float32Array(emberCount * 3);
  const embPhase = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    embPos[i * 3] = memorialPos.x + 1.0 + (Math.random() - 0.5) * 1.8;
    embPos[i * 3 + 1] = 0.45;
    embPos[i * 3 + 2] = memorialPos.z + (Math.random() - 0.5) * 2.2;
    embPhase[i] = Math.random();
  }
  const embGeo = regGeo(new THREE.BufferGeometry());
  embGeo.setAttribute('position', new THREE.BufferAttribute(embPos, 3));
  embGeo.setAttribute('aPhase', new THREE.BufferAttribute(embPhase, 1));
  const embMat = regMat(
    new THREE.ShaderMaterial({
      uniforms: { uTime: gpuTime },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          float life = fract(uTime * 0.28 + aPhase);
          vec3 wp = position + vec3(
            sin(uTime * 2.0 + aPhase * 20.0) * 0.22 * life,
            life * 2.6,
            cos(uTime * 1.7 + aPhase * 18.0) * 0.22 * life
          );
          vec4 mvPos = modelViewMatrix * vec4(wp, 1.0);
          gl_PointSize = clamp(52.0 / max(1.0, -mvPos.z), 1.5, 8.0);
          vAlpha = smoothstep(0.0, 0.2, life) * (1.0 - life);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          float glow = pow(1.0 - r * 2.0, 2.0);
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.28) * 1.5, glow * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const embers = new THREE.Points(embGeo, embMat);
  embers.raycast = () => {};
  scene.add(embers);

  // =========================================================================
  // 4. TIME-OF-DAY & UPDATE HANDLES
  // =========================================================================

  const setTimeOfDay = (mode: TimeOfDay) => {
    if (mode === 'sunset') {
      lampConeColor.value.set('#ffd27d');
      lampConeIntensity.value = 0.34;
      sunShaftColor.value.set('#ffd096');
      sunShaftIntensity.value = 0.14;
      beaconBeamColor.value.set('#38bdf8');
      beaconBeamIntensity.value = 0.24;
      portalGlowMat.color.set('#fde68a');
      snowTint.value.set('#fff1f2');
      snowOpacity.value = 0.88;
      smMat.uniforms.uColor.value.set('#e5d8e2');
      spMat.uniforms.uColor.value.set('#ffe4c4');
    } else if (mode === 'day') {
      lampConeIntensity.value = 0.0;
      sunShaftColor.value.set('#fff8e6');
      sunShaftIntensity.value = 0.11;
      beaconBeamColor.value.set('#38bdf8');
      beaconBeamIntensity.value = 0.12;
      portalGlowMat.color.set('#cbd5e1');
      snowTint.value.set('#ffffff');
      snowOpacity.value = 0.92;
      smMat.uniforms.uColor.value.set('#e2e8f0');
      spMat.uniforms.uColor.value.set('#ffffff');
    } else {
      lampConeColor.value.set('#ffe499');
      lampConeIntensity.value = 0.5;
      sunShaftColor.value.set('#93c5fd');
      sunShaftIntensity.value = 0.07;
      beaconBeamColor.value.set('#ff4d4d');
      beaconBeamIntensity.value = 0.34;
      portalGlowMat.color.set('#fef08a');
      snowTint.value.set('#dbeafe');
      snowOpacity.value = 0.78;
      smMat.uniforms.uColor.value.set('#64748b');
      spMat.uniforms.uColor.value.set('#bae6fd');
    }
  };

  const update = (elapsed: number, playerX: number, playerZ: number) => {
    volSharedTime.value = elapsed;
    gpuTime.value = elapsed;
    gpuPlayerPos.value.set(playerX, 0, playerZ);
    wifiBeaconPivot.rotation.y = elapsed * 0.85;
    for (let i = 0; i < sunShafts.length; i++) {
      sunShafts[i].rotation.z = 0.36 + (i % 2) * 0.06 + Math.sin(elapsed * 0.18 + i) * 0.03;
    }
  };

  const dispose = () => {
    localSnowNormal.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return { update, setTimeOfDay, dispose };
}
