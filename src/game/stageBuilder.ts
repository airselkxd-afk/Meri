import * as THREE from 'three';
import { ZoneId } from './types';

export interface StageHandle {
  group: THREE.Group;
  portalPos: THREE.Vector3 | null;
  portalMesh: THREE.Group | null;
  relicPedestalPos: THREE.Vector3 | null;
  relicMesh: THREE.Group | null;
  lanterns: Array<{ pivot: THREE.Group; light: THREE.PointLight; phase: number; baseIntensity: number }>;
  animatedSpinners: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }>;
  waterfalls: THREE.Mesh[];
  rainLines: THREE.LineSegments | null;
  skyUniforms: { uTime: { value: number }; uCrimsonIntensity: { value: number } };
  dispose: () => void;
}

// --- Procedural PBR Material Texture Generators ---
function createPlankTextures(wet: boolean, maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const col = document.createElement('canvas');
  const bump = document.createElement('canvas');
  const rough = document.createElement('canvas');
  col.width = bump.width = rough.width = size;
  col.height = bump.height = rough.height = size;

  const cCtx = col.getContext('2d')!;
  const bCtx = bump.getContext('2d')!;
  const rCtx = rough.getContext('2d')!;

  const plankCount = 8;
  const plankH = size / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const tone = 42 + ((i * 19) % 18);
    cCtx.fillStyle = wet
      ? `rgb(${tone - 4}, ${Math.round(tone * 0.72)}, ${Math.round(tone * 0.56)})`
      : `rgb(${tone + 14}, ${Math.round((tone + 10) * 0.75)}, ${Math.round(tone * 0.5)})`;
    cCtx.fillRect(0, y, size, plankH - 2);
    // Seam gap
    cCtx.fillStyle = '#0D0B0E';
    cCtx.fillRect(0, y + plankH - 2, size, 2);

    bCtx.fillStyle = '#B0B0B0';
    bCtx.fillRect(0, y, size, plankH - 2);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, y + plankH - 2, size, 2);

    // Wet puddles have low roughness (dark) so amber lanterns reflect dramatically
    rCtx.fillStyle = wet ? '#5A5A5A' : '#B8B8B8';
    rCtx.fillRect(0, y, size, plankH - 2);

    // Wood grain streaks & brass nail heads
    for (let g = 0; g < 16; g++) {
      const gy = y + 3 + ((g * 7 + i * 5) % (plankH - 6));
      cCtx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(180,145,100,0.08)';
      cCtx.fillRect(0, gy, size, 1);
      bCtx.fillStyle = 'rgba(255,255,255,0.12)';
      bCtx.fillRect(0, gy, size, 1);
    }
    const nailX = ((i * 89 + 40) % (size - 32)) + 16;
    cCtx.fillStyle = '#9A7B4F';
    cCtx.fillRect(nailX, y + 6, 3, 3);
    cCtx.fillRect(nailX, y + plankH - 9, 3, 3);
    cCtx.fillStyle = '#111015';
    cCtx.fillRect(nailX + 8, y, 2, plankH);
  }

  if (wet) {
    // Specular rain puddles
    for (let p = 0; p < 7; p++) {
      const px = (p * 73 + 30) % size;
      const py = (p * 111 + 20) % size;
      const grad = rCtx.createRadialGradient(px, py, 4, px, py, 36);
      grad.addColorStop(0, '#141414');
      grad.addColorStop(1, 'rgba(90,90,90,0)');
      rCtx.fillStyle = grad;
      rCtx.fillRect(0, 0, size, size);
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 4);
    t.anisotropy = maxAniso;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: configure(col, true),
    bumpMap: configure(bump, false),
    roughnessMap: configure(rough, false),
  };
}

function createStoneTextures(obsidian: boolean, maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const col = document.createElement('canvas');
  const bump = document.createElement('canvas');
  const rough = document.createElement('canvas');
  col.width = bump.width = rough.width = size;
  col.height = bump.height = rough.height = size;

  const cCtx = col.getContext('2d')!;
  const bCtx = bump.getContext('2d')!;
  const rCtx = rough.getContext('2d')!;

  cCtx.fillStyle = obsidian ? '#161822' : '#353844';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#A0A0A0';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = obsidian ? '#444444' : '#B4B4B4';
  rCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let row = 0; row < tiles; row++) {
    for (let colIdx = 0; colIdx < tiles; colIdx++) {
      const x = colIdx * step + (row % 2 ? step * 0.5 : 0);
      const y = row * step;
      const shade = ((row * 17 + colIdx * 31) % 16) - 8;
      if (obsidian) {
        cCtx.fillStyle = `rgb(${22 + shade}, ${24 + shade}, ${34 + shade})`;
      } else {
        cCtx.fillStyle = `rgb(${56 + shade}, ${60 + shade}, ${72 + shade})`;
      }
      cCtx.fillRect(x % size, y, step - 3, step - 3);
      bCtx.fillStyle = '#C8C8C8';
      bCtx.fillRect(x % size, y, step - 3, step - 3);
      bCtx.fillStyle = '#1C1C1C';
      bCtx.fillRect(0, y + step - 3, size, 3);
    }
  }

  // Cracked crimson fissures on obsidian boss altar, or corroded gold rune inlays on Sanctum stone
  cCtx.strokeStyle = obsidian ? '#B81D24' : '#9A7B4F';
  cCtx.lineWidth = obsidian ? 2.5 : 1.5;
  for (let k = 0; k < 5; k++) {
    cCtx.beginPath();
    let cx = (k * 61 + 20) % size;
    let cy = (k * 43 + 10) % size;
    cCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += ((k * 13 + s * 29) % 40) - 18;
      cy += 24;
      cCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 3);
    t.anisotropy = maxAniso;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: configure(col, true),
    bumpMap: configure(bump, false),
    roughnessMap: configure(rough, false),
  };
}

// --- Cosmic Nebula + Crimson Reality Incursion Sky Shader ---
function createCosmicSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: { uTime: { value: number }; uCrimsonIntensity: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uCrimsonIntensity: { value: 0.7 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCrimsonIntensity;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float angle = atan(dir.z, dir.x);
        float elev = dir.y;

        // Swirling cosmic nebula (teal, deep violet, and gold core dust)
        vec2 uv = vec2(angle * 1.4 + uTime * 0.04, elev * 2.6 - uTime * 0.02);
        float n1 = fbm(uv * 2.2);
        float n2 = fbm(uv * 4.0 + vec2(n1 * 1.6, -uTime * 0.05));

        vec3 deepVoid = vec3(0.035, 0.045, 0.085);
        vec3 tealNebula = vec3(0.06, 0.34, 0.38);
        vec3 violetNebula = vec3(0.24, 0.09, 0.36);
        vec3 goldDust = vec3(0.68, 0.48, 0.18);

        vec3 col = deepVoid;
        col = mix(col, tealNebula, smoothstep(0.32, 0.78, n1) * 0.65);
        col = mix(col, violetNebula, smoothstep(0.38, 0.82, n2) * 0.55);
        col += goldDust * smoothstep(0.68, 0.92, n1 * n2 * 1.55) * 0.55;

        // Glowing vortex core deep below the floating stage
        float abyssGlow = smoothstep(-0.08, -0.78, elev);
        float swirl = sin(angle * 5.0 + elev * 14.0 - uTime * 0.9) * 0.5 + 0.5;
        col += mix(tealNebula, vec3(0.32, 0.16, 0.45), swirl) * abyssGlow * 0.65;

        // Jagged Crimson Reality Incursion sky cracks sweeping across the northern sky behind the stage
        float northMask = smoothstep(0.15, -0.35, dir.z);
        float crackBand = abs(dir.x * 0.52 + (elev - 0.19) * 1.1 + (n2 - 0.5) * 0.24);
        float crackCore = smoothstep(0.026, 0.004, crackBand) * smoothstep(-0.08, 0.14, elev) * northMask;
        float crackHalo = smoothstep(0.15, 0.015, crackBand) * smoothstep(-0.08, 0.16, elev) * northMask;

        float branchBand = abs(dir.x * 0.85 - (elev - 0.26) * 0.95 + (n1 - 0.5) * 0.22);
        float branchCore = smoothstep(0.018, 0.003, branchBand) * smoothstep(0.02, 0.28, elev) * northMask;

        float pulse = 0.85 + 0.15 * sin(uTime * 3.2);
        col += vec3(0.78, 0.08, 0.12) * crackHalo * 0.6 * uCrimsonIntensity * pulse;
        col += vec3(1.0, 0.22, 0.20) * (crackCore + branchCore * 0.85) * 1.45 * uCrimsonIntensity * pulse;
        col += vec3(1.0, 0.90, 0.78) * smoothstep(0.009, 0.0015, crackBand) * smoothstep(-0.04, 0.15, elev) * northMask * 0.78 * uCrimsonIntensity;

        // Crisp fine pinpoint starfield (tiny circular stars instead of blocky tiles)
        vec2 starGrid = vec2(angle * 165.0, elev * 165.0);
        vec2 sCell = floor(starGrid);
        vec2 sFrac = fract(starGrid) - 0.5;
        float sSeed = hash(sCell);
        float sDist = length(sFrac);
        float star = step(0.985, sSeed) * smoothstep(0.22, 0.04, sDist);
        col += vec3(0.96, 0.92, 0.84) * star * 0.85;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), mat);
  return { mesh, uniforms };
}

// --- Composite 3-12 Part Procedural Diorama Props ---
function createBrassLanternPost(
  x: number,
  z: number,
  addLight: boolean,
): { group: THREE.Group; pivot: THREE.Group; light: THREE.PointLight | null } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.85, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.32, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffd58a,
    emissive: 0xff9b2f,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Base pedestal + vertical beam + cross-arm + iron brace
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.55), brassMat);
  base.position.y = 0.125;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.2, 8), woodMat);
  post.position.y = 1.65;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), woodMat);
  arm.position.set(0.38, 3.05, 0);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), brassMat);
  brace.position.set(0.25, 2.75, 0);
  brace.rotation.z = Math.PI * 0.24;

  // Swinging lantern pivot
  const pivot = new THREE.Group();
  pivot.position.set(0.78, 2.98, 0);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), brassMat);
  chain.position.y = -0.21;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 6), brassMat);
  cap.position.y = -0.45;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 6), glowMat);
  glass.position.y = -0.7;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.1, 6), brassMat);
  foot.position.y = -0.9;
  pivot.add(chain, cap, glass, foot);

  let light: THREE.PointLight | null = null;
  if (addLight) {
    light = new THREE.PointLight(0xffb347, 7.5, 14, 1.8);
    light.position.set(0, -0.7, 0);
    pivot.add(light);
  }

  group.add(base, post, arm, brace, pivot);
  return { group, pivot, light };
}

function createWreckedGalleonHull(): THREE.Group {
  const hull = new THREE.Group();
  const darkTimber = new THREE.MeshStandardMaterial({ color: 0x33241a, roughness: 0.82, metalness: 0.06 });
  const trimBrass = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.34, metalness: 0.82 });
  const sailCanvas = document.createElement('canvas');
  sailCanvas.width = 64;
  sailCanvas.height = 64;
  const sCtx = sailCanvas.getContext('2d')!;
  sCtx.fillStyle = '#8F826C';
  sCtx.fillRect(0, 0, 64, 52);
  sCtx.fillStyle = '#6E614E';
  for (let y = 0; y < 52; y += 8) sCtx.fillRect(0, y, 64, 2);
  // Tattered jagged bottom edge & crimson meridian cross emblem
  sCtx.fillStyle = '#7A161E';
  sCtx.fillRect(28, 12, 8, 28);
  sCtx.fillRect(18, 22, 28, 7);
  sCtx.clearRect(6, 46, 10, 18);
  sCtx.clearRect(24, 48, 12, 16);
  sCtx.clearRect(46, 44, 12, 20);
  const sailTex = new THREE.CanvasTexture(sailCanvas);
  sailTex.magFilter = THREE.NearestFilter;
  sailTex.colorSpace = THREE.SRGBColorSpace;
  const tatteredSail = new THREE.MeshStandardMaterial({
    map: sailTex,
    transparent: true,
    alphaTest: 0.2,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });

  // Main angled hull body + bowsprit + broken mast + ribs + crow's nest
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 2.6), darkTimber);
  body.position.set(0, 1.4, 0);
  const prow = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 4), darkTimber);
  prow.rotation.z = -Math.PI * 0.5;
  prow.rotation.x = Math.PI * 0.25;
  prow.position.set(4.1, 1.7, 0);
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 4.4, 8), darkTimber);
  bowsprit.rotation.z = -Math.PI * 0.36;
  bowsprit.position.set(5.4, 3.4, 0);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.28, 2.85), trimBrass);
  rail.position.set(0, 3.05, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 7.6, 8), darkTimber);
  mast.position.set(-0.6, 4.4, 0);
  mast.rotation.z = 0.14;
  const yardarm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.6, 8), darkTimber);
  yardarm.rotation.x = Math.PI * 0.5;
  yardarm.position.set(-1.1, 6.2, 0);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.6), tatteredSail);
  sail.position.set(-1.1, 4.9, 0.35);
  sail.rotation.y = 0.25;

  hull.add(body, prow, bowsprit, rail, mast, yardarm, sail);
  return hull;
}

function createFlight19Wreckage(): THREE.Group {
  const wreck = new THREE.Group();
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0x5c6e7a, roughness: 0.38, metalness: 0.78 });
  const navyStripe = new THREE.MeshStandardMaterial({ color: 0xd9a434, roughness: 0.45, metalness: 0.35 });
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.48, metalness: 0.88 });
  const starMat = new THREE.MeshStandardMaterial({ color: 0xece4d4, roughness: 0.5, metalness: 0.1 });

  // Crashed WWII Avenger wing jutting diagonally out of splintered Spanish planks
  const wing = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.36, 2.4), alloyMat);
  wing.position.set(0, 1.8, 0);
  wing.rotation.z = 0.48;
  wing.rotation.y = -0.25;

  const wingTip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, 2.1), navyStripe);
  wingTip.position.set(2.9, 3.15, 0.55);
  wingTip.rotation.z = 0.48;
  wingTip.rotation.y = -0.25;

  const insignia = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 16), starMat);
  insignia.position.set(0.6, 2.08, 0.12);
  insignia.rotation.z = 0.48;

  // Radial engine cowling & bent 3-blade propeller
  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.35, 14), engineMat);
  cowling.rotation.z = Math.PI * 0.5;
  cowling.position.set(-2.9, 0.85, 0.85);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 10), alloyMat);
  hub.rotation.z = Math.PI * 0.5;
  hub.position.set(-3.75, 0.85, 0.85);

  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.22), engineMat);
    const a = (i * Math.PI * 2) / 3 + 0.3;
    blade.position.set(-3.65, 0.85 + Math.cos(a) * 0.72, 0.85 + Math.sin(a) * 0.72);
    blade.rotation.x = a;
    wreck.add(blade);
  }

  wreck.add(wing, wingTip, insignia, cowling, hub);
  return wreck;
}

function createClockworkGear(radius: number, thickness: number, teeth: number): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.32, metalness: 0.86 });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x453520, roughness: 0.55, metalness: 0.7 });

  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness * 0.42, 8, 24), brassMat);
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, thickness, 12), innerMat);
  hub.rotation.x = Math.PI * 0.5;
  g.add(hub);

  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.9, thickness * 0.35, thickness * 0.5), innerMat);
    spoke.rotation.z = (i * Math.PI) / 4;
    g.add(spoke);
  }
  for (let t = 0; t < teeth; t++) {
    const a = (t * Math.PI * 2) / teeth;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.16, radius * 0.22, thickness * 0.8), brassMat);
    tooth.position.set(Math.cos(a) * (radius + radius * 0.1), Math.sin(a) * (radius + radius * 0.1), 0);
    tooth.rotation.z = a;
    g.add(tooth);
  }
  return g;
}

function createPortalArch(colorHex: number): THREE.Group {
  const arch = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.75, metalness: 0.18 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.3, metalness: 0.86 });
  const swirlMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.75), stoneMat);
  leftPillar.position.set(-1.55, 2.1, 0);
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.2, 0.75), stoneMat);
  rightPillar.position.set(1.55, 2.1, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.55, 0.9), brassMat);
  lintel.position.set(0, 4.35, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 24), brassMat);
  ring.position.set(0, 2.2, 0);
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), swirlMat);
  vortex.position.set(0, 2.2, 0);
  vortex.name = 'portalVortex';

  arch.add(leftPillar, rightPillar, lintel, ring, vortex);
  return arch;
}

function createRelicPedestal(relicType: 'astrolabe' | 'sextant'): { pedestal: THREE.Group; relicObj: THREE.Group } {
  const pedestal = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x242733, roughness: 0.72, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b852,
    emissive: 0x704d10,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.92,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: relicType === 'astrolabe' ? 0x2ee6d6 : 0xff2e38,
    emissive: relicType === 'astrolabe' ? 0x2ee6d6 : 0xff2e38,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });

  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.35, 8), stoneMat);
  step1.position.y = 0.175;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 1.25, 8), stoneMat);
  plinth.position.y = 0.95;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 6, 16), goldMat);
  trim.rotation.x = Math.PI * 0.5;
  trim.position.y = 1.56;

  const relicObj = new THREE.Group();
  relicObj.position.y = 2.45;
  if (relicType === 'astrolabe') {
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 8, 24), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 20), goldMat);
    r2.rotation.x = Math.PI * 0.38;
    const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 16), goldMat);
    r3.rotation.y = Math.PI * 0.4;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), coreMat);
    relicObj.add(r1, r2, r3, core);
  } else {
    // Sextant of Severance
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 18, Math.PI * 0.65), goldMat);
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), goldMat);
    arm1.position.set(0.22, 0.25, 0);
    arm1.rotation.z = -0.45;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), goldMat);
    arm2.position.set(-0.22, 0.25, 0);
    arm2.rotation.z = 0.45;
    const bladeEdge = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.95, 4), coreMat);
    bladeEdge.rotation.z = Math.PI * 0.5;
    bladeEdge.position.set(0.15, -0.1, 0);
    relicObj.add(arc, arm1, arm2, bladeEdge);
  }

  pedestal.add(step1, plinth, trim, relicObj);
  return { pedestal, relicObj };
}

function createCrateCluster(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x5c4128, roughness: 0.85, metalness: 0.08 });
  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x383a44, roughness: 0.42, metalness: 0.8 });

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), crateMat);
  c1.position.set(0, 0.525, 0);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), crateMat);
  c2.position.set(0.85, 0.375, 0.3);
  c2.rotation.y = 0.35;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 10), crateMat);
  barrel.position.set(-0.85, 0.525, 0.35);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 6, 12), hoopMat);
  hoop.rotation.x = Math.PI * 0.5;
  hoop.position.set(-0.85, 0.75, 0.35);

  g.add(c1, c2, barrel, hoop);
  return g;
}

export function buildZoneStage(zoneId: ZoneId, maxAniso: number, isSoftwareGl: boolean): StageHandle {
  const group = new THREE.Group();
  const lanterns: StageHandle['lanterns'] = [];
  const animatedSpinners: StageHandle['animatedSpinners'] = [];
  const waterfalls: THREE.Mesh[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // 1. Cosmic Nebula + Reality Incursion Sky Dome
  const sky = createCosmicSkyDome();
  sky.uniforms.uCrimsonIntensity.value = zoneId === 4 ? 1.25 : zoneId === 3 ? 0.95 : 0.72;
  group.add(sky.mesh);

  // 2. Main Floating Diorama Platform + Tapered Underside Rock/Timber Keel
  let floorW = 24;
  let floorD = 18;
  let floorMat: THREE.MeshStandardMaterial;

  if (zoneId === 1 || zoneId === 3) {
    const tex = createPlankTextures(zoneId === 3, maxAniso);
    disposableTextures.push(tex.map, tex.bumpMap, tex.roughnessMap);
    floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.08,
      roughnessMap: tex.roughnessMap,
      roughness: zoneId === 3 ? 0.42 : 0.78,
      metalness: zoneId === 3 ? 0.18 : 0.06,
    });
    floorW = zoneId === 3 ? 28 : 23;
    floorD = zoneId === 3 ? 20 : 17;
  } else {
    const tex = createStoneTextures(zoneId === 4, maxAniso);
    disposableTextures.push(tex.map, tex.bumpMap, tex.roughnessMap);
    floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.1,
      roughnessMap: tex.roughnessMap,
      roughness: zoneId === 4 ? 0.38 : 0.72,
      metalness: zoneId === 4 ? 0.25 : 0.12,
    });
    floorW = zoneId === 4 ? 29 : 26;
    floorD = zoneId === 4 ? 22 : 19;
  }

  const deckGeo =
    zoneId === 2 || zoneId === 4
      ? new THREE.CylinderGeometry(floorW * 0.54, floorW * 0.48, 1.4, 8)
      : new THREE.BoxGeometry(floorW, 1.3, floorD);
  const deck = new THREE.Mesh(deckGeo, floorMat);
  deck.position.y = -0.65;
  deck.receiveShadow = !isSoftwareGl;
  group.add(deck);

  // Sculpted tapered rock/wreck underside so floating island feels anchored in the cosmic void
  const undersideMat = new THREE.MeshStandardMaterial({
    color: zoneId === 4 ? 0x12131c : 0x252834,
    roughness: 0.9,
    metalness: 0.08,
  });
  const underside = new THREE.Mesh(new THREE.ConeGeometry(floorW * 0.42, 9.5, 7), undersideMat);
  underside.rotation.x = Math.PI;
  underside.position.y = -6.0;
  group.add(underside);

  // Brass / obsidian perimeter trim border posts
  const brassTrimMat = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 0.35, metalness: 0.82 });

  let portalPos: THREE.Vector3 | null = null;
  let portalMesh: THREE.Group | null = null;
  let relicPedestalPos: THREE.Vector3 | null = null;
  let relicMesh: THREE.Group | null = null;
  let rainLines: THREE.LineSegments | null = null;

  // --- Zone-Specific Architectural Storytelling ---
  if (zoneId === 1) {
    // Zone 1: Coreworld Haven — Floating wrecked-ship dock + galleon hull + abyssal waterfalls + Meridian portal
    const hull = createWreckedGalleonHull();
    hull.position.set(-9.5, 0, -5.8);
    hull.rotation.y = 0.42;
    group.add(hull);

    group.add(createCrateCluster(-8.5, 5.2));
    group.add(createCrateCluster(6.5, -5.8));

    // Abyssal waterfalls cascading off the back edge into the cosmic void
    const wfMat = new THREE.MeshBasicMaterial({
      color: 0x2ee6d6,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    for (const wx of [-5.5, 0.5, 5.8]) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 18), wfMat);
      wf.position.set(wx, -9.2, -9.2);
      group.add(wf);
      waterfalls.push(wf);
    }

    // Swinging warm amber brass lanterns (3 PointLights)
    const lpCoords: Array<[number, number, boolean]> = [
      [-6.2, -5.8, true],
      [2.8, -6.2, true],
      [7.8, 4.8, true],
      [-7.5, 5.2, false],
    ];
    lpCoords.forEach(([lx, lz, hasLight], i) => {
      const l = createBrassLanternPost(lx, lz, hasLight);
      group.add(l.group);
      if (l.light) lanterns.push({ pivot: l.pivot, light: l.light, phase: i * 1.4, baseIntensity: 7.5 });
    });

    portalPos = new THREE.Vector3(8.5, 0, -1.5);
    portalMesh = createPortalArch(0x2ee6d6);
    portalMesh.position.copy(portalPos);
    portalMesh.rotation.y = -Math.PI * 0.45;
    group.add(portalMesh);
  } else if (zoneId === 2) {
    // Zone 2: The Artifact Sanctum — Clockwork ruins, rotating floating gears, stone shrine pillars, Astrolabe pedestal
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b3f4d, roughness: 0.78, metalness: 0.14 });
    // Sanctum stone pillars positioned around the back & side perimeter (never blocking camera foreground)
    const pillarAngles = [-2.65, -2.15, -1.65, -1.15, -0.65, -0.15];
    for (let i = 0; i < pillarAngles.length; i++) {
      const a = pillarAngles[i];
      const r = 10.8;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r * 0.78;
      const h = i % 2 === 0 ? 5.6 : 3.6;
      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0, pz);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 8), pillarMat);
      shaft.position.y = h * 0.5;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 6, 12), brassTrimMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = h * 0.7;
      pGroup.add(shaft, band);
      group.add(pGroup);
    }

    // Colossal floating clockwork gears orbiting in the abyss
    const gearSpecs: Array<[number, number, number, number, number]> = [
      [-14, 3.5, -10, 4.2, 0.22],
      [14.5, 5.2, -9.5, 3.6, -0.3],
      [0, -2.8, -14.5, 5.2, 0.16],
    ];
    for (const [gx, gy, gz, rad, spd] of gearSpecs) {
      const gear = createClockworkGear(rad, 0.5, 14);
      gear.position.set(gx, gy, gz);
      gear.rotation.y = gx * 0.04;
      group.add(gear);
      animatedSpinners.push({ obj: gear, axis: 'z', speed: spd });
    }

    const lpCoords: Array<[number, number, boolean]> = [
      [-6.8, -5.2, true],
      [6.8, -5.2, true],
      [0, 5.8, true],
    ];
    lpCoords.forEach(([lx, lz, hasLight], i) => {
      const l = createBrassLanternPost(lx, lz, hasLight);
      group.add(l.group);
      if (l.light) lanterns.push({ pivot: l.pivot, light: l.light, phase: i * 1.9, baseIntensity: 8.0 });
    });

    relicPedestalPos = new THREE.Vector3(0, 0, -3.2);
    const { pedestal, relicObj } = createRelicPedestal('astrolabe');
    pedestal.position.copy(relicPedestalPos);
    group.add(pedestal);
    relicMesh = relicObj;
    animatedSpinners.push({ obj: relicObj, axis: 'y', speed: 1.4 });

    portalPos = new THREE.Vector3(10.2, 0, -1.0);
    portalMesh = createPortalArch(0xffb347);
    portalMesh.position.copy(portalPos);
    portalMesh.rotation.y = -Math.PI * 0.45;
    portalMesh.visible = false; // Unlocks once Sanctum wave is cleared
    group.add(portalMesh);
  } else if (zoneId === 3) {
    // Zone 3: Shattered Flight Deck — Rain-slicked Spanish galleon + WWII Flight 19 wing collision
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2e2118, roughness: 0.75, metalness: 0.12 });
    const backBulwark = new THREE.Mesh(new THREE.BoxGeometry(27, 1.35, 0.55), railMat);
    backBulwark.position.set(0, 0.675, -9.6);
    group.add(backBulwark);

    // Crashed WWII Flight 19 TBM Avenger wing sticking through the quarterdeck
    const wreck = createFlight19Wreckage();
    wreck.position.set(-7.5, 0, -6.5);
    group.add(wreck);

    // Spanish galleon broken mast & brass deck cannons on right flank
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 9.2, 10), railMat);
    mast.position.set(8.8, 4.2, -6.8);
    mast.rotation.z = -0.18;
    group.add(mast);

    const cannonMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.42, metalness: 0.85 });
    for (const cx of [-2.2, 4.4]) {
      const cannon = new THREE.Group();
      cannon.position.set(cx, 0, -8.4);
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.2), railMat);
      carriage.position.y = 0.275;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.9, 10), cannonMat);
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.65, -0.3);
      cannon.add(carriage, barrel);
      group.add(cannon);
    }

    const lpCoords: Array<[number, number, boolean]> = [
      [-9.5, 4.5, true],
      [0.5, -7.8, true],
      [9.5, 4.5, true],
    ];
    lpCoords.forEach(([lx, lz, hasLight], i) => {
      const l = createBrassLanternPost(lx, lz, hasLight);
      group.add(l.group);
      if (l.light) lanterns.push({ pivot: l.pivot, light: l.light, phase: i * 1.1, baseIntensity: 9.0 });
    });

    // Rain streaks across the shattered flight deck
    const rainCount = isSoftwareGl ? 70 : 180;
    const positions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 32;
      const ry = Math.random() * 14;
      const rz = (Math.random() - 0.5) * 24;
      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.25;
      positions[i * 6 + 4] = ry - 1.1;
      positions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({ color: 0x8cc7d8, transparent: true, opacity: 0.34 });
    rainLines = new THREE.LineSegments(rainGeo, rainMat);
    group.add(rainLines);

    relicPedestalPos = new THREE.Vector3(0, 0, -4.5);
    const { pedestal, relicObj } = createRelicPedestal('sextant');
    pedestal.position.copy(relicPedestalPos);
    pedestal.visible = false; // Materializes when Unbound Tormentor falls
    pedestal.name = 'sextantPedestal';
    group.add(pedestal);
    relicMesh = relicObj;
    animatedSpinners.push({ obj: relicObj, axis: 'y', speed: 1.6 });

    portalPos = new THREE.Vector3(11.2, 0, -1.0);
    portalMesh = createPortalArch(0xb81d24);
    portalMesh.position.copy(portalPos);
    portalMesh.rotation.y = -Math.PI * 0.45;
    portalMesh.visible = false;
    group.add(portalMesh);
  } else {
    // Zone 4: The Heart of the Fracture — Cracked obsidian altar, towering obelisks, crimson rift sigil
    const obeliskMat = new THREE.MeshStandardMaterial({ color: 0x161822, roughness: 0.42, metalness: 0.35 });
    const riftMat = new THREE.MeshStandardMaterial({
      color: 0xff2e38,
      emissive: 0xd91820,
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });

    // Runic glowing crimson floor sigil (offset Y >= 0.025 + polygonOffset to avoid Z-fighting)
    const sigilRing = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 6.0, 36),
      new THREE.MeshBasicMaterial({
        color: 0xb81d24,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    sigilRing.rotation.x = -Math.PI * 0.5;
    sigilRing.position.y = 0.025;
    group.add(sigilRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.85, 24),
      new THREE.MeshBasicMaterial({
        color: 0xd9a434,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    innerRing.rotation.x = -Math.PI * 0.5;
    innerRing.position.y = 0.03;
    group.add(innerRing);

    // Towering jagged obsidian obelisks framing the northern & lateral arc (never blocking foreground view)
    const obeliskAngles = [-2.75, -2.25, -1.75, -1.25, -0.75, -0.25];
    for (let i = 0; i < obeliskAngles.length; i++) {
      const a = obeliskAngles[i];
      const r = 12.8;
      const ob = new THREE.Group();
      ob.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.78);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 8.8, 4), obeliskMat);
      spire.position.y = 4.3;
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.8, 0.18), riftMat);
      vein.position.y = 3.6;
      ob.add(spire, vein);
      ob.rotation.z = Math.cos(a) * 0.16;
      group.add(ob);
    }

    // Colossal glowing crimson Fracture Tear behind the boss altar
    const riftTear = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), riftMat);
    riftTear.scale.set(0.35, 3.2, 0.2);
    riftTear.position.set(0, 8.2, -13.5);
    group.add(riftTear);
    animatedSpinners.push({ obj: riftTear, axis: 'y', speed: 0.55 });

    // 2 Dramatic crimson/amber PointLights on the altar
    const bossLightL = new THREE.PointLight(0xff2e38, 12, 24, 1.5);
    bossLightL.position.set(-8, 5, -5);
    const bossLightR = new THREE.PointLight(0xffb347, 9, 24, 1.5);
    bossLightR.position.set(8, 5, 4);
    group.add(bossLightL, bossLightR);
  }

  return {
    group,
    portalPos,
    portalMesh,
    relicPedestalPos,
    relicMesh,
    lanterns,
    animatedSpinners,
    waterfalls,
    rainLines,
    skyUniforms: sky.uniforms,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      disposableTextures.forEach((t) => t.dispose());
    },
  };
}
