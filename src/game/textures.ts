import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  asphaltCrosswalk: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  cemeteryPath: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  sidewalkNormal: THREE.CanvasTexture;
  sidewalkRoughness: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  facadeNormal: THREE.CanvasTexture;
  facadeRoughness: THREE.CanvasTexture;
  gravelNormal: THREE.CanvasTexture;
  snowNormal: THREE.CanvasTexture;
  snowRoughness: THREE.CanvasTexture;
  granite: THREE.CanvasTexture;
  graniteNormal: THREE.CanvasTexture;
  facadeHouseWarm: THREE.CanvasTexture;
  facadeHouseWhite: THREE.CanvasTexture;
  facadeApartment: THREE.CanvasTexture;
  facadeCocaCola: THREE.CanvasTexture;
  facadeWarehouse: THREE.CanvasTexture;
  stationSign: THREE.CanvasTexture;
  cityBillboard: THREE.CanvasTexture;
  cocaColaSign: THREE.CanvasTexture;
  kopiyochkaSign: THREE.CanvasTexture;
  monomakhSign: THREE.CanvasTexture;
  policeSign: THREE.CanvasTexture;
  memorialPlaque: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  avroraSign: THREE.CanvasTexture;
  foraSign: THREE.CanvasTexture;
  lyceumSign: THREE.CanvasTexture;
  kolosSign: THREE.CanvasTexture;
  cafeKalynaSign: THREE.CanvasTexture;
  cafeDymerkaSign: THREE.CanvasTexture;
  bazaarSign: THREE.CanvasTexture;
  technoShopSign: THREE.CanvasTexture;
  soccerBall: THREE.CanvasTexture;
  rugInterior: THREE.CanvasTexture;
  heroHomeSign: THREE.CanvasTexture;
  wifiTowerSign: THREE.CanvasTexture;
  shopShelf: THREE.CanvasTexture;
  stationWestSign: THREE.CanvasTexture;
  stationEastSign: THREE.CanvasTexture;
  stationSouthSign: THREE.CanvasTexture;
  catTextures: THREE.CanvasTexture[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isLinearData = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinearData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(4, anisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a crisp tangent-space RGB normal map
 * using a Sobel 3x3 gradient filter (for MeshStandardMaterial / MeshPhysicalMaterial normalMap).
 */
function heightCanvasToNormalCanvas(src: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d')!;
  const srcData = sCtx.getImageData(0, 0, w, h).data;
  const [outC, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + nz * nz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outC;
}

/**
 * Generates a linear PBR roughness map canvas from a height canvas.
 * Lower areas (cracks/mortar) get rougher; raised polished peaks get slightly smoother.
 */
function heightToRoughnessCanvas(
  src: HTMLCanvasElement,
  lowRough = 0.94,
  highRough = 0.62,
): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const srcData = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [outC, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;
  for (let i = 0; i < w * h; i++) {
    const t = srcData[i * 4] / 255;
    const rVal = Math.round((lowRough + (highRough - lowRough) * t) * 255);
    const idx = i * 4;
    dst[idx] = rVal;
    dst[idx + 1] = rVal;
    dst[idx + 2] = rVal;
    dst[idx + 3] = 255;
  }
  outCtx.putImageData(outImg, 0, 0);
  return outC;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  const textures: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };

  // 1. Ultra-crisp 1024x1024 satin asphalt + aggregate micro-grain + tire wear tracks + bump map
  const [aspC, aspCtx] = makeCanvas(1024, 1024);
  const [aspBC, aspBCtx] = makeCanvas(512, 512);
  aspCtx.fillStyle = '#22262e';
  aspCtx.fillRect(0, 0, 1024, 1024);
  aspBCtx.fillStyle = '#787878';
  aspBCtx.fillRect(0, 0, 512, 512);

  // Subtle darker wheel-rut wear lanes for GTA photorealism
  const wearLeft = aspCtx.createLinearGradient(140, 0, 390, 0);
  wearLeft.addColorStop(0, 'rgba(12,14,18,0)');
  wearLeft.addColorStop(0.5, 'rgba(12,14,18,0.28)');
  wearLeft.addColorStop(1, 'rgba(12,14,18,0)');
  aspCtx.fillStyle = wearLeft;
  aspCtx.fillRect(140, 0, 250, 1024);
  const wearRight = aspCtx.createLinearGradient(634, 0, 884, 0);
  wearRight.addColorStop(0, 'rgba(12,14,18,0)');
  wearRight.addColorStop(0.5, 'rgba(12,14,18,0.28)');
  wearRight.addColorStop(1, 'rgba(12,14,18,0)');
  aspCtx.fillStyle = wearRight;
  aspCtx.fillRect(634, 0, 250, 1024);

  // Crisp stone aggregate speckles
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 26 + Math.floor(Math.random() * 34);
    const sz = Math.random() > 0.85 ? 3 : 2;
    aspCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    aspCtx.fillRect(x, y, sz, sz);
  }
  for (let i = 0; i < 14000; i++) {
    const b = 85 + Math.floor(Math.random() * 88);
    aspBCtx.fillStyle = `rgb(${b},${b},${b})`;
    aspBCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Subtle sealed tar cracks
  aspCtx.strokeStyle = 'rgba(15,17,22,0.55)';
  aspCtx.lineWidth = 2;
  for (let c = 0; c < 6; c++) {
    let cx = 80 + Math.random() * 860;
    let cy = Math.random() * 1024;
    aspCtx.beginPath();
    aspCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += 18 + Math.random() * 30;
      aspCtx.lineTo(cx, cy);
    }
    aspCtx.stroke();
  }
  // Razor-crisp painted double-amber centerlines & white shoulder borders
  aspCtx.fillStyle = '#e5b54a';
  aspCtx.fillRect(496, 0, 10, 1024);
  aspCtx.fillRect(518, 0, 10, 1024);
  aspCtx.fillStyle = 'rgba(240,244,248,0.72)';
  aspCtx.fillRect(34, 0, 12, 1024);
  aspCtx.fillRect(978, 0, 12, 1024);
  const asphalt = reg(finalizeTexture(aspC, maxAniso, 1, 28));
  const asphaltBump = reg(finalizeTexture(aspBC, maxAniso, 1, 28, true));
  const asphaltNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(aspBC, 2.4), maxAniso, 1, 28, true),
  );
  const asphaltRoughC = heightToRoughnessCanvas(aspBC, 0.9, 0.56);
  const arCtx = asphaltRoughC.getContext('2d')!;
  // Tire-wear tracks are slightly smoother for realistic wet-winter sheen
  arCtx.fillStyle = 'rgba(110,110,110,0.28)';
  arCtx.fillRect(70, 0, 125, 512);
  arCtx.fillRect(317, 0, 125, 512);
  const asphaltRoughness = reg(finalizeTexture(asphaltRoughC, maxAniso, 1, 28, true));

  // 2. Crosswalk asphalt (high-res crisp zebra stripes)
  const [cwC, cwCtx] = makeCanvas(1024, 512);
  cwCtx.fillStyle = '#22262e';
  cwCtx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 8000; i++) {
    const v = 26 + Math.floor(Math.random() * 28);
    cwCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    cwCtx.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2);
  }
  cwCtx.fillStyle = '#eef2f6';
  for (let x = 52; x < 968; x += 116) {
    cwCtx.fillRect(x, 42, 68, 428);
    cwCtx.strokeStyle = 'rgba(30,36,46,0.22)';
    cwCtx.lineWidth = 4;
    cwCtx.strokeRect(x, 42, 68, 428);
  }
  const asphaltCrosswalk = reg(finalizeTexture(cwC, maxAniso));

  // 3. Beveled Sidewalk paving tiles (512px) + matching bump map
  const [swC, swCtx] = makeCanvas(512, 512);
  const [swBC, swBCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#525864';
  swCtx.fillRect(0, 0, 512, 512);
  swBCtx.fillStyle = '#282828';
  swBCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    const rowOff = (y / 64) % 2 === 0 ? 0 : 32;
    for (let x = -64; x < 576; x += 64) {
      const shade = 112 + Math.floor(Math.random() * 22);
      const warm = Math.floor(Math.random() * 8) - 2;
      swCtx.fillStyle = `rgb(${shade + warm},${shade + 2},${shade + 5})`;
      swCtx.fillRect(x + rowOff + 3, y + 3, 58, 58);
      // Subtle crisp highlight bevel edge
      swCtx.fillStyle = 'rgba(255,255,255,0.09)';
      swCtx.fillRect(x + rowOff + 3, y + 3, 58, 3);
      swCtx.fillRect(x + rowOff + 3, y + 3, 3, 58);
      // AO shadow lower edge
      swCtx.fillStyle = 'rgba(0,0,0,0.16)';
      swCtx.fillRect(x + rowOff + 3, y + 58, 58, 3);
      swBCtx.fillStyle = `rgb(${180 + Math.floor(Math.random() * 35)},185,185)`;
      swBCtx.fillRect(x + rowOff + 4, y + 4, 56, 56);
    }
  }
  const sidewalk = reg(finalizeTexture(swC, maxAniso, 18, 18));
  const sidewalkBump = reg(finalizeTexture(swBC, maxAniso, 18, 18, true));
  const sidewalkNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(swBC, 2.8), maxAniso, 18, 18, true),
  );
  const sidewalkRoughness = reg(
    finalizeTexture(heightToRoughnessCanvas(swBC, 0.95, 0.68), maxAniso, 18, 18, true),
  );

  // 4. Lush 512x512 Grass with layered blades & subtle wildflowers
  const [grC, grCtx] = makeCanvas(512, 512);
  grCtx.fillStyle = '#33542b';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 70 + Math.floor(Math.random() * 48);
    const warm = Math.random() > 0.65 ? 10 : 0;
    grCtx.fillStyle = `rgb(${Math.floor(g * 0.6) + warm},${g},${Math.floor(g * 0.48)})`;
    grCtx.fillRect(x, y, 2, 4 + Math.random() * 3);
  }
  // Delicate sunlit clover & meadow specks
  for (let i = 0; i < 120; i++) {
    grCtx.fillStyle = i % 3 === 0 ? 'rgba(244,230,150,0.42)' : 'rgba(235,245,235,0.28)';
    grCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const grass = reg(finalizeTexture(grC, maxAniso, 220, 220));

  // 5. Crisp 512x512 Railway crushed granite ballast
  const [gvC, gvCtx] = makeCanvas(512, 512);
  gvCtx.fillStyle = '#484542';
  gvCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const s = 54 + Math.floor(Math.random() * 68);
    const w = 2 + Math.random() * 3;
    gvCtx.fillStyle = `rgb(${s + 4},${s + 1},${s - 3})`;
    gvCtx.fillRect(Math.random() * 512, Math.random() * 512, w, 2 + Math.random() * 2);
  }
  const gravel = reg(finalizeTexture(gvC, maxAniso, 48, 2));
  const gravelNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(gvC, 2.2), maxAniso, 48, 2, true),
  );

  // 5b. Facade stucco/brick micro-bump, normal & roughness maps for crisp sunlight grazing
  const [fbC, fbCtx] = makeCanvas(256, 256);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -32; x < 288; x += 32) {
      const b = 150 + Math.floor(Math.random() * 40);
      fbCtx.fillStyle = `rgb(${b},${b},${b})`;
      fbCtx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  const facadeBump = reg(finalizeTexture(fbC, maxAniso, 2, 2, true));
  const facadeNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(fbC, 2.6), maxAniso, 2, 2, true),
  );
  const facadeRoughness = reg(
    finalizeTexture(heightToRoughnessCanvas(fbC, 0.96, 0.74), maxAniso, 2, 2, true),
  );

  // 5c. Sculpted winter snow ripple normal & sparkle roughness maps
  const [snHC, snHCtx] = makeCanvas(256, 256);
  snHCtx.fillStyle = '#808080';
  snHCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const wave =
        Math.sin(x * 0.049 + Math.sin(y * 0.0245) * 2.2) * 0.5 +
        Math.cos(y * 0.0736 + x * 0.0245) * 0.35 +
        (Math.random() - 0.5) * 0.25;
      const v = Math.max(20, Math.min(240, Math.round(128 + wave * 62)));
      snHCtx.fillStyle = `rgb(${v},${v},${v})`;
      snHCtx.fillRect(x, y, 4, 4);
    }
  }
  const snowNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(snHC, 1.9), maxAniso, 160, 160, true),
  );
  const snowRoughC = heightToRoughnessCanvas(snHC, 0.92, 0.54);
  const snRCtx = snowRoughC.getContext('2d')!;
  // Tiny crystalline snow glints (very smooth specs)
  snRCtx.fillStyle = '#242424';
  for (let i = 0; i < 420; i++) {
    snRCtx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  const snowRoughness = reg(finalizeTexture(snowRoughC, maxAniso, 160, 160, true));

  // 6. Cemetery stone path
  const [cpC, cpCtx] = makeCanvas(512, 512);
  cpCtx.fillStyle = '#484d57';
  cpCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * 16;
    for (let col = -1; col < 16; col++) {
      const shade = 86 + Math.floor(Math.random() * 22);
      cpCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      cpCtx.fillRect(col * 32 + offset + 2, row * 32 + 2, 28, 28);
      cpCtx.fillStyle = 'rgba(255,255,255,0.06)';
      cpCtx.fillRect(col * 32 + offset + 2, row * 32 + 2, 28, 2);
    }
  }
  const cemeteryPath = reg(finalizeTexture(cpC, maxAniso, 3, 12));

  // 7. Polished dark granite + normal map
  const [gnC, gnCtx] = makeCanvas(256, 256);
  gnCtx.fillStyle = '#1b1e24';
  gnCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const v = 18 + Math.floor(Math.random() * 44);
    gnCtx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.6)`;
    gnCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const granite = reg(finalizeTexture(gnC, maxAniso));
  const graniteNormal = reg(
    finalizeTexture(heightCanvasToNormalCanvas(gnC, 1.5), maxAniso, 1, 1, true),
  );

  // 8. Private Village House Facades (warm brick & cozy whitewashed plaster)
  const buildVillageHouseFacade = (wallHex: string, trimHex: string) => {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, 224, 512, 32);

    // 3 cozy village windows + front door
    [52, 344].forEach((wx) => {
      ctx.fillStyle = '#3f2e22';
      ctx.fillRect(wx - 6, 72, 112, 102);
      ctx.fillStyle = '#f8d896';
      ctx.fillRect(wx, 78, 100, 90);
      ctx.fillStyle = '#3f2e22';
      ctx.fillRect(wx + 48, 78, 4, 90);
      ctx.fillRect(wx, 120, 100, 4);
    });
    // Door in middle
    ctx.fillStyle = '#4a2f21';
    ctx.fillRect(216, 72, 80, 160);
    ctx.fillStyle = '#7c4e36';
    ctx.fillRect(224, 80, 64, 150);
    ctx.fillStyle = '#e5b84b';
    ctx.fillRect(274, 154, 8, 8);

    return reg(finalizeTexture(c, maxAniso));
  };

  const facadeHouseWarm = buildVillageHouseFacade('#d6a87c', '#7a5a43');
  const facadeHouseWhite = buildVillageHouseFacade('#e5e3dc', '#6b7280');

  // 9. Apartment building facade (strictly max 2 low-rise apartments in town!)
  const [apC, apCtx] = makeCanvas(512, 512);
  apCtx.fillStyle = '#a89f93';
  apCtx.fillRect(0, 0, 512, 512);
  apCtx.fillStyle = '#736c63';
  for (let y = 0; y < 512; y += 128) {
    apCtx.fillRect(0, y, 512, 10);
  }
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const wx = 26 + col * 124;
      const wy = 24 + r * 128;
      const isLit = (r * 7 + col * 13) % 3 !== 0;
      apCtx.fillStyle = '#1f2937';
      apCtx.fillRect(wx - 4, wy - 4, 80, 92);
      apCtx.fillStyle = isLit ? '#f7cf86' : '#334155';
      apCtx.fillRect(wx, wy, 72, 84);
      apCtx.fillStyle = '#1f2937';
      apCtx.fillRect(wx + 34, wy, 4, 84);
      apCtx.fillRect(wx, wy + 40, 72, 4);
    }
  }
  const facadeApartment = reg(finalizeTexture(apC, maxAniso));

  // 10. Coca-Cola Factory facade (industrial red & glass panels)
  const [ccF, ccFCtx] = makeCanvas(512, 256);
  ccFCtx.fillStyle = '#b91c1c';
  ccFCtx.fillRect(0, 0, 512, 256);
  ccFCtx.fillStyle = '#f8fafc';
  ccFCtx.fillRect(0, 18, 512, 16);
  ccFCtx.fillStyle = '#1e293b';
  for (let x = 32; x < 480; x += 96) {
    ccFCtx.fillRect(x, 64, 68, 140);
    ccFCtx.fillStyle = '#93c5fd';
    ccFCtx.fillRect(x + 6, 70, 56, 48);
    ccFCtx.fillStyle = '#1e293b';
  }
  const facadeCocaCola = reg(finalizeTexture(ccF, maxAniso));

  // 11. Monomakh Warehouse corrugated steel facade
  const [whC, whCtx] = makeCanvas(512, 256);
  whCtx.fillStyle = '#475569';
  whCtx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 16) {
    whCtx.fillStyle = x % 32 === 0 ? '#526278' : '#3b4859';
    whCtx.fillRect(x, 0, 8, 256);
  }
  whCtx.fillStyle = '#eab308';
  whCtx.fillRect(0, 210, 512, 14);
  const facadeWarehouse = reg(finalizeTexture(whC, maxAniso));

  // Helper for sharp readable landmark signs
  const buildBanner = (
    bgHex: string,
    borderHex: string,
    title: string,
    subtitle: string,
    titleColor = '#ffffff',
    subColor = '#fde68a',
  ) => {
    const [c, ctx] = makeCanvas(512, 144);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, 500, 132);
    ctx.fillStyle = titleColor;
    ctx.font = '800 44px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 56);
    ctx.fillStyle = subColor;
    ctx.font = '600 20px sans-serif';
    ctx.fillText(subtitle, 256, 106);
    return reg(finalizeTexture(c, maxAniso));
  };

  const stationSign = buildBanner(
    '#10243e',
    '#f2b84b',
    'ВЕЛИКА ДИМЕРКА',
    'ЗАЛІЗНИЧНА СТАНЦІЯ · КОЛІЯ 1',
  );

  // Welcome Billboard "ВЕЛИКА ДИМЕРКА"
  const [bbC, bbCtx] = makeCanvas(512, 256);
  const grad = bbCtx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#161b2e');
  grad.addColorStop(0.55, '#59335c');
  grad.addColorStop(1, '#cf6b42');
  bbCtx.fillStyle = grad;
  bbCtx.fillRect(0, 0, 512, 256);
  bbCtx.strokeStyle = '#f59e0b';
  bbCtx.lineWidth = 8;
  bbCtx.strokeRect(10, 10, 492, 236);
  bbCtx.fillStyle = '#ffffff';
  bbCtx.font = '800 44px Outfit, sans-serif';
  bbCtx.textAlign = 'center';
  bbCtx.fillText('ВЕЛИКА ДИМЕРКА', 256, 104);
  bbCtx.fillStyle = '#fde68a';
  bbCtx.font = '700 24px sans-serif';
  bbCtx.fillText('СЕЛИЩЕ · ВІДКРИТИЙ СВІТ 3D', 256, 158);
  bbCtx.fillStyle = 'rgba(255,255,255,0.8)';
  bbCtx.font = '500 17px sans-serif';
  bbCtx.fillText('КОПІЄЧКА · COCA-COLA · МОНОМАХ · КЛАДБИЩЕ', 256, 204);
  const cityBillboard = reg(finalizeTexture(bbC, maxAniso));

  // Coca-Cola Sign
  const [ccC, ccCtx] = makeCanvas(512, 160);
  ccCtx.fillStyle = '#d90429';
  ccCtx.fillRect(0, 0, 512, 160);
  ccCtx.strokeStyle = '#ffffff';
  ccCtx.lineWidth = 8;
  ccCtx.strokeRect(8, 8, 496, 144);
  ccCtx.fillStyle = '#ffffff';
  ccCtx.font = 'italic bold 66px Georgia, serif';
  ccCtx.textAlign = 'center';
  ccCtx.textBaseline = 'middle';
  ccCtx.fillText('Coca-Cola', 256, 68);
  ccCtx.font = '600 20px sans-serif';
  ccCtx.fillText('ЗАВОД ВЕЛИКА ДИМЕРКА', 256, 126);
  const cocaColaSign = reg(finalizeTexture(ccC, maxAniso));

  // Kopiyochka Sign
  const kopiyochkaSign = buildBanner(
    '#facc15',
    '#16a34a',
    'КОПІЄЧКА',
    'МАГАЗИН БІЛЯ ДОМУ · ЩОДНЯ',
    '#dc2626',
    '#14532d',
  );

  // Monomakh Sign
  const monomakhSign = buildBanner(
    '#1e293b',
    '#fbbf24',
    'МОНОМАХ',
    'ЛОГІСТИЧНИЙ СКЛАД · ВЕЛИКА ДИМЕРКА',
    '#fbbf24',
    '#e2e8f0',
  );

  // Police Sign
  const policeSign = buildBanner(
    '#0f172a',
    '#38bdf8',
    'ПОЛІЦІЯ',
    'ВІДДІЛЕННЯ ВЕЛИКОЇ ДИМЕРКИ · 102',
    '#ffffff',
    '#38bdf8',
  );

  // Memorial Engraved Plaque
  const [mpC, mpCtx] = makeCanvas(512, 256);
  mpCtx.fillStyle = '#181b22';
  mpCtx.fillRect(0, 0, 512, 256);
  mpCtx.strokeStyle = '#c8a96e';
  mpCtx.lineWidth = 5;
  mpCtx.strokeRect(12, 12, 488, 232);
  mpCtx.fillStyle = '#e6d3a7';
  mpCtx.font = '700 32px Georgia, serif';
  mpCtx.textAlign = 'center';
  mpCtx.fillText('СВІТЛА ПАМ’ЯТЬ', 256, 78);
  mpCtx.fillStyle = '#cbd5e1';
  mpCtx.font = '500 24px Georgia, serif';
  mpCtx.fillText('25 Грудня 2026', 256, 132);
  mpCtx.fillStyle = '#94a3b8';
  mpCtx.font = 'italic 20px Georgia, serif';
  mpCtx.fillText('Назавжди в наших серцях', 256, 184);
  const memorialPlaque = reg(finalizeTexture(mpC, maxAniso));

  // Soft radial contact shadow
  const [shC, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.62)');
  shGrad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = reg(finalizeTexture(shC, maxAniso));

  // Avrora Multimarket Sign
  const avroraSign = buildBanner(
    '#ffde00',
    '#dc2626',
    'АВРОРА',
    'МУЛЬТИМАРКЕТ · ТИСЯЧІ ДРІБНИЦЬ',
    '#dc2626',
    '#991b1b',
  );

  // Fora Supermarket Sign
  const foraSign = buildBanner(
    '#008837',
    '#f97316',
    'ФОРА',
    'СУПЕРМАРКЕТ · ТУТ ЗАВЖДИ СВІЖЕ',
    '#ffffff',
    '#fdba74',
  );

  // Velykodymersky Lyceum Sign
  const lyceumSign = buildBanner(
    '#1e3a8a',
    '#f59e0b',
    'ВЕЛИКОДИМЕРСЬКИЙ ЛІЦЕЙ',
    'ОСВІТА · ЗНАННЯ · МАЙБУТНЄ УКРАЇНИ',
    '#ffffff',
    '#fde68a',
  );

  // Kolos Stadium Sign
  const kolosSign = buildBanner(
    '#15803d',
    '#ffffff',
    'СТАДІОН «КОЛОС»',
    'ВЕЛИКА ДИМЕРКА · ФУТБОЛЬНЕ ПОЛЕ',
    '#ffffff',
    '#bbf7d0',
  );

  // Cafe Kalyna Sign
  const cafeKalynaSign = buildBanner(
    '#881337',
    '#facc15',
    'КАФЕ «КАЛИНА»',
    'ДУХМЯНА КАВА · ДЕСЕРТИ · ЗАТИШОК',
    '#fef08a',
    '#fef9c3',
  );

  // Cafe Dymerke Sign
  const cafeDymerkaSign = buildBanner(
    '#78350f',
    '#fde68a',
    'КАФЕ «ДИМЕРСЬКЕ»',
    'СВІЖА ВИПІЧКА ТА ДОМАШНІ ОБІДИ',
    '#ffffff',
    '#fed7aa',
  );

  // Bazaar / Market Sign
  const bazaarSign = buildBanner(
    '#c2410c',
    '#fde047',
    'ДИМЕРСЬКИЙ БАЗАР',
    'СВІЖІ ОВОЧІ · ФРУКТИ · СИР ТА МЕД',
    '#ffffff',
    '#fef08a',
  );

  // Techno-shop / Charging hub Sign
  const technoShopSign = buildBanner(
    '#0369a1',
    '#38bdf8',
    'ТЕХНОМАРКЕТ',
    'ГАДЖЕТИ · СЕРВІС · ПУНКТ ЗАРЯДКИ СМАРТФОНІВ',
    '#ffffff',
    '#7dd3fc',
  );

  // Classic Soccer Ball Texture
  const [ballC, ballCtx] = makeCanvas(256, 128);
  ballCtx.fillStyle = '#f8fafc';
  ballCtx.fillRect(0, 0, 256, 128);
  ballCtx.strokeStyle = '#0f172a';
  ballCtx.lineWidth = 4;
  ballCtx.fillStyle = '#0f172a';
  const drawPentagon = (cx: number, cy: number, r: number) => {
    ballCtx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ballCtx.moveTo(px, py);
      else ballCtx.lineTo(px, py);
    }
    ballCtx.closePath();
    ballCtx.fill();
    ballCtx.stroke();
  };
  [
    [48, 64],
    [128, 32],
    [128, 96],
    [208, 64],
  ].forEach(([bx, by]) => drawPentagon(bx, by, 18));
  const soccerBall = reg(finalizeTexture(ballC, maxAniso));

  // Traditional Ukrainian Interior Kilim / Rug
  const [rugC, rugCtx] = makeCanvas(256, 256);
  rugCtx.fillStyle = '#7f1d1d';
  rugCtx.fillRect(0, 0, 256, 256);
  rugCtx.fillStyle = '#18181b';
  rugCtx.fillRect(12, 12, 232, 232);
  rugCtx.fillStyle = '#b91c1c';
  rugCtx.fillRect(24, 24, 208, 208);
  // Geometric diamond patterns
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = 50 + c * 78;
      const cy = 50 + r * 78;
      rugCtx.fillStyle = '#f59e0b';
      rugCtx.beginPath();
      rugCtx.moveTo(cx, cy - 24);
      rugCtx.lineTo(cx + 24, cy);
      rugCtx.lineTo(cx, cy + 24);
      rugCtx.lineTo(cx - 24, cy);
      rugCtx.closePath();
      rugCtx.fill();
      rugCtx.fillStyle = '#18181b';
      rugCtx.beginPath();
      rugCtx.moveTo(cx, cy - 14);
      rugCtx.lineTo(cx + 14, cy);
      rugCtx.lineTo(cx, cy + 14);
      rugCtx.lineTo(cx - 14, cy);
      rugCtx.closePath();
      rugCtx.fill();
      rugCtx.fillStyle = '#fef08a';
      rugCtx.fillRect(cx - 4, cy - 4, 8, 8);
    }
  }
  const rugInterior = reg(finalizeTexture(rugC, maxAniso));

  // Stray Cat Textures (Tabby, Ginger, Tuxedo)
  const buildCatTexture = (baseColor: string, stripeColor: string, whitePaws = false) => {
    const [c, ctx] = makeCanvas(128, 128);
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = stripeColor;
    for (let y = 8; y < 128; y += 14) {
      ctx.fillRect(8, y, 112, 4);
    }
    if (whitePaws) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 96, 128, 32);
    }
    // Cute face details at top
    ctx.fillStyle = '#15803d'; // Green cat eyes
    ctx.beginPath();
    ctx.ellipse(42, 38, 7, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(86, 38, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a'; // Slit pupils
    ctx.fillRect(40, 34, 4, 8);
    ctx.fillRect(84, 34, 4, 8);
    ctx.fillStyle = '#f472b6'; // Pink nose
    ctx.beginPath();
    ctx.moveTo(64, 52);
    ctx.lineTo(58, 46);
    ctx.lineTo(70, 46);
    ctx.closePath();
    ctx.fill();
    return reg(finalizeTexture(c, maxAniso));
  };
  const catTextures = [
    buildCatTexture('#ea580c', '#9a3412', true), // Ginger tabby
    buildCatTexture('#64748b', '#334155', false), // Grey mackerel tabby
    buildCatTexture('#1e293b', '#0f172a', true), // Tuxedo cat
  ];

  const heroHomeSign = buildBanner(
    '#1e3a8a',
    '#22d3ee',
    'ДІМ ГЕРОЇВ',
    'WI-FI РОУТЕР · ЗАРЯДКА ТЕЛЕФОНУ',
    '#ffffff',
    '#67e8f9',
  );

  const wifiTowerSign = buildBanner(
    '#0f172a',
    '#38bdf8',
    'ВИШКА WI-FI · 5G',
    'ПОКРИТТЯ ВЕЛИКОЇ ДИМЕРКИ · 5×5 КМ',
    '#38bdf8',
    '#e2e8f0',
  );

  const stationWestSign = buildBanner(
    '#10243e',
    '#f2b84b',
    'ЗАХІДНА',
    'ЗУПИНКА ЕЛЕКТРИЧКИ · 5×5 КМ',
  );
  const stationEastSign = buildBanner(
    '#7f1d1d',
    '#ffffff',
    'ЗАВОД COCA-COLA',
    'ЗАЛІЗНИЧНА ПЛАТФОРМА · СХІД',
  );
  const stationSouthSign = buildBanner(
    '#1e293b',
    '#fbbf24',
    'ПІВДЕННА · МОНОМАХ',
    'ГРУЗОВА ТА ПАСАЖИРСЬКА СТАНЦІЯ',
  );

  // Colorful Grocery Shop Shelf texture for enterable Копієчка / Аврора / Фора
  const [shlC, shlCtx] = makeCanvas(256, 256);
  shlCtx.fillStyle = '#334155';
  shlCtx.fillRect(0, 0, 256, 256);
  const prodPalette = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ec4899', '#a855f7'];
  for (let row = 0; row < 4; row++) {
    const sy = 14 + row * 60;
    shlCtx.fillStyle = '#cbd5e1';
    shlCtx.fillRect(6, sy + 42, 244, 8);
    for (let x = 14; x < 238; x += 26) {
      shlCtx.fillStyle = prodPalette[(row * 5 + Math.floor(x / 26)) % prodPalette.length];
      shlCtx.fillRect(x, sy + 8 + (x % 3) * 4, 20, 34 - (x % 3) * 4);
      shlCtx.fillStyle = 'rgba(255,255,255,0.75)';
      shlCtx.fillRect(x + 3, sy + 18, 14, 6);
    }
  }
  const shopShelf = reg(finalizeTexture(shlC, maxAniso));

  return {
    asphalt,
    asphaltCrosswalk,
    sidewalk,
    grass,
    gravel,
    cemeteryPath,
    asphaltBump,
    asphaltNormal,
    asphaltRoughness,
    sidewalkBump,
    sidewalkNormal,
    sidewalkRoughness,
    facadeBump,
    facadeNormal,
    facadeRoughness,
    gravelNormal,
    snowNormal,
    snowRoughness,
    granite,
    graniteNormal,
    facadeHouseWarm,
    facadeHouseWhite,
    facadeApartment,
    facadeCocaCola,
    facadeWarehouse,
    stationSign,
    cityBillboard,
    cocaColaSign,
    kopiyochkaSign,
    monomakhSign,
    policeSign,
    memorialPlaque,
    contactShadow,
    avroraSign,
    foraSign,
    lyceumSign,
    kolosSign,
    cafeKalynaSign,
    cafeDymerkaSign,
    bazaarSign,
    technoShopSign,
    soccerBall,
    rugInterior,
    heroHomeSign,
    wifiTowerSign,
    shopShelf,
    stationWestSign,
    stationEastSign,
    stationSouthSign,
    catTextures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Loads one of the user-provided photos into a sharp, clear face CanvasTexture
 * blended cleanly onto the front of the hero's 3D head.
 */
export function createCharacterFaceTexture(
  photoUrl: string,
  skinColor: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128, 128, 108, 118, 0, 0, Math.PI * 2);
    ctx.clip();

    const size = Math.min(img.width, img.height);
    const sx = (img.width - size) * 0.5;
    const sy = Math.max(0, (img.height - size) * 0.34);
    ctx.drawImage(img, sx, sy, size, size, 8, 4, 240, 248);
    ctx.restore();

    const vig = ctx.createRadialGradient(128, 128, 86, 128, 128, 120);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.78, 'rgba(0,0,0,0)');
    vig.addColorStop(1, skinColor);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 256, 256);

    tex.needsUpdate = true;
  };
  img.src = photoUrl;
  return tex;
}

/**
 * Generates an expressive stylized 3D face texture for police officers & citizens.
 */
export function createPersonFaceTexture(
  skinColor: string,
  isPolice: boolean,
  variant: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 128, 128);

  // Cheeks / shading
  ctx.fillStyle = isPolice ? 'rgba(180,100,90,0.18)' : 'rgba(210,120,110,0.22)';
  ctx.beginPath();
  ctx.arc(38, 72, 12, 0, Math.PI * 2);
  ctx.arc(90, 72, 12, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = '#271e18';
  ctx.lineWidth = isPolice ? 4.5 : 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(30, 44);
  ctx.lineTo(52, isPolice ? 47 : 42);
  ctx.moveTo(76, isPolice ? 47 : 42);
  ctx.lineTo(98, 44);
  ctx.stroke();

  // Eyes (whites + irises + pupils)
  [42, 86].forEach((ex) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 56, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = variant % 2 === 0 ? '#2b4c7e' : '#3d2817';
    ctx.beginPath();
    ctx.arc(ex, 56, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, 56, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Nose
  ctx.strokeStyle = 'rgba(110,65,50,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 56);
  ctx.lineTo(62, 74);
  ctx.lineTo(69, 75);
  ctx.stroke();

  // Mustache for some police officers
  if (isPolice && variant % 2 === 0) {
    ctx.fillStyle = '#29201b';
    ctx.beginPath();
    ctx.ellipse(64, 83, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth
  ctx.strokeStyle = '#7f3f3a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  if (isPolice) {
    ctx.moveTo(50, 92);
    ctx.lineTo(78, 92);
  } else {
    ctx.arc(64, 86, 12, 0.2, Math.PI - 0.2);
  }
  ctx.stroke();

  return finalizeTexture(canvas, maxAniso);
}

export function createMemorialPortraitTexture(
  photoUrl: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#1f2430';
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = '#1a1d24';
    ctx.fillRect(0, 0, 512, 512);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(256, 256, 210, 236, 0, 0, Math.PI * 2);
    ctx.clip();

    const cropRadius = img.width * 0.34;
    const cx = img.width * 0.48;
    const cy = img.height * 0.615;
    const sx = Math.max(0, cx - cropRadius);
    const sy = Math.max(0, cy - cropRadius);
    const sw = Math.min(img.width - sx, cropRadius * 2);
    const sh = Math.min(img.height - sy, cropRadius * 2);

    ctx.drawImage(img, sx, sy, sw, sh, 38, 16, 436, 480);
    ctx.restore();

    ctx.strokeStyle = '#c8a96e';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(256, 256, 212, 238, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#6f5a33';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(256, 256, 220, 246, 0, 0, Math.PI * 2);
    ctx.stroke();

    tex.needsUpdate = true;
  };
  img.src = photoUrl;
  return tex;
}
