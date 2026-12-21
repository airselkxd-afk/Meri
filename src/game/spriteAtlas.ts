import * as THREE from 'three';
import { PortraitId } from './types';

export type MaraAnim =
  | 'idle'
  | 'run1'
  | 'run2'
  | 'slash1'
  | 'slash2'
  | 'launch'
  | 'airRave'
  | 'helmBreaker'
  | 'shoot'
  | 'dash'
  | 'hurt'
  | 'execute';

export type EnemyAnim = 'idle' | 'walk' | 'telegraph' | 'attack' | 'hurt' | 'stagger';

export interface SpriteBank {
  mara: Record<MaraAnim, THREE.CanvasTexture>;
  maraResonance: Record<MaraAnim, THREE.CanvasTexture>;
  eli: THREE.CanvasTexture;
  dummy: THREE.CanvasTexture;
  sailor: Record<EnemyAnim, THREE.CanvasTexture>;
  cultist: Record<EnemyAnim, THREE.CanvasTexture>;
  tormentor: Record<EnemyAnim, THREE.CanvasTexture>;
  vaelis: Record<EnemyAnim, THREE.CanvasTexture>;
  slashCrimson: THREE.CanvasTexture;
  slashCyan: THREE.CanvasTexture;
  bloodDecals: THREE.CanvasTexture[];
  gibTextures: THREE.CanvasTexture[];
  portraits: Record<PortraitId, string>;
  dispose: () => void;
}

function makePixelCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toNearestTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawOutline(ctx: CanvasRenderingContext2D, w: number, h: number, color = '#0A0B10') {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const out = new Uint8ClampedArray(d);
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      if (d[idx + 3] === 0) {
        const hasNeighbor =
          d[((y - 1) * w + x) * 4 + 3] > 180 ||
          d[((y + 1) * w + x) * 4 + 3] > 180 ||
          d[(y * w + (x - 1)) * 4 + 3] > 180 ||
          d[(y * w + (x + 1)) * 4 + 3] > 180;
        if (hasNeighbor) {
          out[idx] = r;
          out[idx + 1] = g;
          out[idx + 2] = b;
          out[idx + 3] = 255;
        }
      }
    }
  }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

function drawMaraFrame(anim: MaraAnim, resonance: boolean): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(48, 48);

  const coatMain = resonance ? '#B44CFF' : '#D9A434';
  const coatLight = resonance ? '#E0A8FF' : '#F6CA5E';
  const coatDark = resonance ? '#621B9E' : '#966617';
  const scarf = resonance ? '#2EE6D6' : '#B81D24';
  const hair = resonance ? '#E6FFFF' : '#1E1B24';
  const skin = '#E8BE9E';
  const boots = '#1D1A21';
  const steel = resonance ? '#2EE6D6' : '#E2E8F0';
  const brass = '#D4A244';

  // Resonance aura glow behind sprite
  if (resonance) {
    ctx.fillStyle = 'rgba(180, 76, 255, 0.28)';
    ctx.fillRect(10, 6, 28, 38);
    ctx.fillStyle = 'rgba(46, 230, 214, 0.45)';
    px(ctx, 11, 10, 2, 10, '#2EE6D6');
    px(ctx, 35, 14, 2, 12, '#2EE6D6');
    px(ctx, 16, 4, 16, 2, '#B44CFF');
  }

  let bodyY = 18;
  let leanX = 0;
  let legSpread = 0;

  if (anim === 'run1') {
    bodyY = 17;
    leanX = 2;
    legSpread = 3;
  } else if (anim === 'run2') {
    bodyY = 19;
    leanX = 2;
    legSpread = -2;
  } else if (anim === 'slash1' || anim === 'slash2' || anim === 'airRave') {
    bodyY = 17;
    leanX = 3;
    legSpread = 3;
  } else if (anim === 'launch') {
    bodyY = 14;
    leanX = 1;
    legSpread = 2;
  } else if (anim === 'helmBreaker') {
    bodyY = 13;
    leanX = 2;
    legSpread = -1;
  } else if (anim === 'dash') {
    bodyY = 19;
    leanX = 5;
    legSpread = 4;
  } else if (anim === 'hurt') {
    bodyY = 19;
    leanX = -3;
  }

  const cx = 22 + leanX;

  // Flowing ochre oilskin coat tail
  px(ctx, cx - 7, bodyY + 12, 14, 9, coatDark);
  px(ctx, cx - 9, bodyY + 14, 5, 8, coatMain);
  px(ctx, cx - 5, bodyY + 12, 11, 7, coatMain);

  // Legs / sea boots
  px(ctx, cx - 4 - legSpread, bodyY + 17, 4, 9, boots);
  px(ctx, cx + 1 + legSpread, bodyY + 17, 4, 9, boots);
  px(ctx, cx - 4 - legSpread, bodyY + 17, 4, 2, '#3D3542');
  px(ctx, cx + 1 + legSpread, bodyY + 17, 4, 2, '#3D3542');

  // Torso coat (ochre-yellow oilskin #D9A434)
  px(ctx, cx - 6, bodyY + 1, 12, 14, coatMain);
  px(ctx, cx - 5, bodyY + 2, 4, 12, coatLight);
  px(ctx, cx + 3, bodyY + 3, 3, 11, coatDark);

  // Dark vest & brass belt buckle
  px(ctx, cx - 2, bodyY + 2, 5, 10, '#22202B');
  px(ctx, cx - 6, bodyY + 11, 12, 2, '#2B1F18');
  px(ctx, cx - 1, bodyY + 11, 3, 2, brass);

  // Crimson scarf
  px(ctx, cx - 5, bodyY, 10, 3, scarf);
  px(ctx, cx - 9, bodyY + 2, 5, 3, scarf);
  px(ctx, cx - 12, bodyY + 4, 4, 2, scarf);

  // Head & windswept dark hair
  px(ctx, cx - 4, bodyY - 8, 8, 8, skin);
  px(ctx, cx - 5, bodyY - 10, 10, 4, hair);
  px(ctx, cx - 6, bodyY - 8, 3, 7, hair);
  px(ctx, cx - 8, bodyY - 5, 3, 3, hair);
  // Fierce eyes
  px(ctx, cx + 1, bodyY - 5, 2, 2, resonance ? '#2EE6D6' : '#14161D');
  px(ctx, cx - 2, bodyY - 5, 2, 2, resonance ? '#2EE6D6' : '#14161D');

  // Weapons & arms per animation
  if (anim === 'shoot') {
    // Dual brass revolvers extended forward
    px(ctx, cx + 4, bodyY + 4, 7, 3, coatMain);
    px(ctx, cx + 10, bodyY + 3, 6, 2, brass);
    px(ctx, cx + 10, bodyY + 5, 2, 2, '#4A311D');
    // Muzzle flash spark
    px(ctx, cx + 17, bodyY + 1, 5, 6, '#FFB347');
    px(ctx, cx + 18, bodyY + 2, 3, 4, '#FFF6D6');
  } else if (anim === 'slash1' || anim === 'airRave') {
    // Wide forward crimson-gold slash arc
    px(ctx, cx + 4, bodyY + 4, 6, 3, coatMain);
    px(ctx, cx + 9, bodyY - 4, 3, 14, steel);
    px(ctx, cx + 11, bodyY - 8, 4, 22, '#FF2E38');
    px(ctx, cx + 14, bodyY - 6, 3, 18, '#FFB347');
  } else if (anim === 'slash2') {
    // Reverse cleave arc
    px(ctx, cx + 3, bodyY + 2, 6, 3, coatMain);
    px(ctx, cx + 7, bodyY - 8, 3, 16, steel);
    px(ctx, cx + 10, bodyY - 10, 5, 24, '#B81D24');
    px(ctx, cx + 13, bodyY - 7, 3, 18, '#FFE18C');
  } else if (anim === 'launch') {
    // Upward Propeller Launch crimson spire
    px(ctx, cx + 3, bodyY - 2, 4, 6, coatMain);
    px(ctx, cx + 5, bodyY - 15, 3, 16, steel);
    px(ctx, cx + 3, bodyY - 16, 7, 14, '#FF2E38');
    px(ctx, cx + 5, bodyY - 14, 3, 10, '#FFD26A');
  } else if (anim === 'helmBreaker') {
    // Overhead downward slam blade
    px(ctx, cx + 2, bodyY + 5, 4, 6, coatMain);
    px(ctx, cx + 4, bodyY + 6, 4, 18, steel);
    px(ctx, cx + 1, bodyY + 10, 10, 14, '#FF2E38');
    px(ctx, cx + 3, bodyY + 12, 6, 10, '#FFB347');
  } else if (anim === 'execute') {
    // Crossed blade + revolver glowing crimson-cyan
    px(ctx, cx + 4, bodyY + 2, 8, 3, coatMain);
    px(ctx, cx + 9, bodyY - 10, 4, 24, '#FF2E38');
    px(ctx, cx + 10, bodyY - 8, 2, 20, '#FFFFFF');
    px(ctx, cx - 10, bodyY + 4, 6, 3, brass);
  } else if (anim === 'dash') {
    // Cyan chrono-streak
    px(ctx, cx - 16, bodyY + 2, 12, 3, '#2EE6D6');
    px(ctx, cx - 14, bodyY + 9, 10, 2, '#2EE6D6');
    px(ctx, cx + 5, bodyY + 6, 10, 2, steel);
  } else {
    // Ready combat stance holding Boarding Blade + holstered brass revolver
    px(ctx, cx + 4, bodyY + 5, 5, 3, coatMain);
    px(ctx, cx + 8, bodyY - 2, 2, 11, steel);
    px(ctx, cx + 7, bodyY + 7, 4, 2, brass);
    px(ctx, cx - 7, bodyY + 6, 4, 3, coatMain);
    px(ctx, cx - 8, bodyY + 8, 4, 2, brass);
  }

  drawOutline(ctx, 48, 48, resonance ? '#1F0B38' : '#0B0C12');
  return toNearestTexture(c);
}

function drawSailorFrame(anim: EnemyAnim): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(48, 48);
  const skin = '#5D7466';
  const skinDark = '#3A4A41';
  const barnacle = '#9AA88A';
  const coat = '#2A3338';
  const eye = '#FF3038';
  const rust = '#8C5230';
  const blade = '#9BA6AD';

  const crouch = anim === 'stagger' ? 6 : anim === 'hurt' ? -2 : 0;
  const lunge = anim === 'attack' ? 4 : anim === 'telegraph' ? -3 : 0;
  const cx = 23 + lunge;
  const cy = 19 + crouch;

  // Legs
  px(ctx, cx - 5, cy + 16, 4, 10 - crouch / 2, '#1F2428');
  px(ctx, cx + 2, cy + 16, 4, 10 - crouch / 2, '#1F2428');

  // Rotted tattered pirate coat
  px(ctx, cx - 7, cy + 2, 14, 15, coat);
  px(ctx, cx - 5, cy + 4, 10, 11, skinDark);
  // Barnacles & ribs
  px(ctx, cx - 4, cy + 5, 3, 2, barnacle);
  px(ctx, cx + 2, cy + 8, 3, 2, barnacle);
  px(ctx, cx - 2, cy + 10, 4, 2, '#C8C2AE');

  // Head & tattered bandana/tricorn
  px(ctx, cx - 4, cy - 8, 9, 9, skin);
  px(ctx, cx - 6, cy - 11, 13, 4, '#23282E');
  px(ctx, cx - 2, cy - 12, 6, 2, barnacle);
  // Glowing red eyes
  px(ctx, cx - 2, cy - 5, 2, 2, eye);
  px(ctx, cx + 2, cy - 5, 2, 2, eye);

  // Rusted cutlass
  if (anim === 'telegraph') {
    px(ctx, cx - 10, cy - 12, 4, 16, '#FF4444');
    px(ctx, cx - 9, cy - 11, 2, 14, '#FFE588');
  } else if (anim === 'attack') {
    px(ctx, cx + 6, cy + 2, 12, 3, blade);
    px(ctx, cx + 10, cy - 2, 6, 10, '#B81D24');
  } else {
    px(ctx, cx + 6, cy + 4, 4, 3, skin);
    px(ctx, cx + 9, cy - 3, 3, 12, blade);
    px(ctx, cx + 8, cy + 7, 4, 2, rust);
  }

  if (anim === 'stagger') {
    // Staggered red execute aura marks
    px(ctx, cx - 8, cy - 13, 16, 2, '#FF2E38');
  }

  drawOutline(ctx, 48, 48);
  return toNearestTexture(c);
}

function drawCultistFrame(anim: EnemyAnim): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(48, 48);
  const robe = '#6B121B';
  const robeDark = '#290C12';
  const trim = '#C99B42';
  const glow = anim === 'telegraph' ? '#FF3A44' : '#B44CFF';

  const hover = anim === 'stagger' ? 5 : Math.sin(anim === 'walk' ? 1.5 : 0) * 2;
  const cx = 24;
  const cy = 16 + hover;

  // Flowing crimson void cloak
  px(ctx, cx - 7, cy + 2, 14, 22, robe);
  px(ctx, cx - 9, cy + 12, 18, 12, robeDark);
  px(ctx, cx - 5, cy + 4, 10, 18, robe);
  // Gold occult trim
  px(ctx, cx - 1, cy + 3, 2, 19, trim);
  px(ctx, cx - 6, cy + 10, 12, 2, trim);

  // Pointed hood
  px(ctx, cx - 5, cy - 8, 10, 10, robe);
  px(ctx, cx - 3, cy - 12, 6, 4, robe);
  px(ctx, cx - 3, cy - 6, 6, 6, '#0E0A12');
  // Glowing void eyes
  px(ctx, cx - 2, cy - 4, 2, 2, '#2EE6D6');
  px(ctx, cx + 1, cy - 4, 2, 2, '#2EE6D6');

  // Occult staff + floating orb
  const staffX = anim === 'attack' ? cx + 10 : cx + 8;
  px(ctx, staffX, cy - 8, 2, 26, '#5A442C');
  px(ctx, staffX - 2, cy - 12, 6, 6, trim);
  px(ctx, staffX - 1, cy - 11, 4, 4, glow);

  if (anim === 'telegraph' || anim === 'attack') {
    px(ctx, staffX - 4, cy - 14, 10, 10, 'rgba(255,46,56,0.45)');
    px(ctx, staffX - 2, cy - 12, 6, 6, '#FFF0B8');
  }

  drawOutline(ctx, 48, 48);
  return toNearestTexture(c);
}

function drawTormentorFrame(anim: EnemyAnim): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(64, 64);
  const flesh = '#4B5C54';
  const armor = '#2A2F38';
  const rust = '#7D4628';
  const barnacle = '#9AA684';
  const crimson = '#D4222A';

  const cy = anim === 'stagger' ? 24 : 18;
  const cx = anim === 'attack' ? 34 : 30;

  // Massive legs
  px(ctx, cx - 11, cy + 26, 8, 14, '#1B1E24');
  px(ctx, cx + 3, cy + 26, 8, 14, '#1B1E24');

  // Hulking torso & rusted diving-bell pauldrons
  px(ctx, cx - 14, cy + 2, 28, 25, armor);
  px(ctx, cx - 11, cy + 5, 22, 18, flesh);
  // Huge pauldrons
  px(ctx, cx - 18, cy, 10, 11, rust);
  px(ctx, cx + 8, cy, 10, 11, rust);
  px(ctx, cx - 16, cy + 2, 4, 3, barnacle);
  px(ctx, cx + 11, cy + 3, 4, 3, barnacle);

  // Glowing cursed ribcage maw
  px(ctx, cx - 6, cy + 10, 12, 6, '#14080B');
  px(ctx, cx - 4, cy + 12, 8, 2, crimson);

  // Iron cage helm
  px(ctx, cx - 7, cy - 11, 14, 13, armor);
  px(ctx, cx - 5, cy - 7, 10, 3, '#10080C');
  px(ctx, cx - 4, cy - 6, 3, 2, '#FF3840');
  px(ctx, cx + 1, cy - 6, 3, 2, '#FF3840');

  // Colossal anchor-cleaver
  if (anim === 'telegraph') {
    px(ctx, cx - 6, cy - 22, 14, 16, '#FF3A44');
    px(ctx, cx - 3, cy - 19, 8, 10, '#FFE082');
  } else if (anim === 'attack') {
    px(ctx, cx + 12, cy + 10, 18, 6, '#8B95A1');
    px(ctx, cx + 18, cy + 4, 10, 18, '#B81D24');
  } else {
    px(ctx, cx + 13, cy + 4, 4, 28, '#5E6873');
    px(ctx, cx + 9, cy + 22, 13, 8, '#7A8591');
    px(ctx, cx + 12, cy + 26, 7, 6, rust);
  }

  drawOutline(ctx, 64, 64);
  return toNearestTexture(c);
}

function drawVaelisFrame(anim: EnemyAnim): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(64, 64);
  const armor = '#1A1E2B';
  const armorHi = '#39425C';
  const gold = '#D9A434';
  const goldHi = '#FFE48C';
  const cloak = '#A81720';
  const cloakDark = '#520B10';
  const rift = '#FF2E38';

  const hover = anim === 'attack' ? -2 : anim === 'stagger' ? 6 : 0;
  const cx = 30;
  const cy = 20 + hover;

  // Cracked golden astrolabe halo behind head
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 13, 0, Math.PI * 2);
  ctx.stroke();
  px(ctx, cx - 1, cy - 21, 2, 4, goldHi);
  px(ctx, cx - 14, cy - 7, 3, 2, goldHi);
  px(ctx, cx + 12, cy - 7, 3, 2, goldHi);
  // Reality crack through halo
  px(ctx, cx + 6, cy - 18, 3, 7, '#0B0D14');

  // Tattered crimson sovereign cloak
  px(ctx, cx - 14, cy + 3, 28, 28, cloakDark);
  px(ctx, cx - 11, cy + 4, 22, 24, cloak);
  px(ctx, cx - 15, cy + 26, 6, 8, cloak);
  px(ctx, cx + 10, cy + 25, 6, 9, cloak);

  // Armored greaves
  px(ctx, cx - 7, cy + 24, 5, 13, armor);
  px(ctx, cx + 2, cy + 24, 5, 13, armor);
  px(ctx, cx - 6, cy + 26, 2, 8, armorHi);
  px(ctx, cx + 3, cy + 26, 2, 8, armorHi);

  // Horned obsidian breastplate + gold filigree
  px(ctx, cx - 9, cy + 3, 18, 21, armor);
  px(ctx, cx - 7, cy + 5, 14, 15, armorHi);
  px(ctx, cx - 3, cy + 6, 6, 12, armor);
  px(ctx, cx - 1, cy + 7, 2, 10, rift);
  px(ctx, cx - 12, cy + 2, 7, 6, armor);
  px(ctx, cx + 5, cy + 2, 7, 6, armor);
  px(ctx, cx - 12, cy + 2, 7, 2, gold);
  px(ctx, cx + 5, cy + 2, 7, 2, gold);

  // Horned Sovereign Helm
  px(ctx, cx - 5, cy - 10, 10, 11, armor);
  px(ctx, cx - 9, cy - 16, 4, 8, gold);
  px(ctx, cx + 5, cy - 16, 4, 8, gold);
  px(ctx, cx - 10, cy - 18, 3, 4, goldHi);
  px(ctx, cx + 7, cy - 18, 3, 4, goldHi);
  // Burning crimson visor
  px(ctx, cx - 3, cy - 5, 6, 2, '#FF3840');

  // Jagged Crimson Rift-Greatsword
  if (anim === 'telegraph') {
    // Blazing white-gold PARRY FLASH on blade!
    px(ctx, cx + 10, cy - 18, 6, 36, '#FF2E38');
    px(ctx, cx + 11, cy - 16, 4, 32, '#FFFFFF');
    // Starburst glint
    px(ctx, cx + 4, cy - 8, 18, 3, '#FFE88A');
    px(ctx, cx + 11, cy - 22, 4, 24, '#FFFFFF');
  } else if (anim === 'attack') {
    px(ctx, cx + 10, cy + 2, 22, 6, '#14080C');
    px(ctx, cx + 12, cy + 3, 20, 4, rift);
    px(ctx, cx + 15, cy - 6, 14, 22, 'rgba(255,46,56,0.7)');
  } else {
    px(ctx, cx + 11, cy - 10, 5, 36, '#1B0B10');
    px(ctx, cx + 12, cy - 8, 3, 32, rift);
    px(ctx, cx + 13, cy - 6, 1, 28, '#FFD0D4');
    px(ctx, cx + 8, cy + 14, 11, 3, gold);
  }

  drawOutline(ctx, 64, 64, '#090910');
  return toNearestTexture(c);
}

function drawEliTexture(): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(48, 48);
  const cx = 24;
  const cy = 19;
  px(ctx, cx - 4, cy + 16, 4, 10, '#22202A');
  px(ctx, cx + 1, cy + 16, 4, 10, '#22202A');
  px(ctx, cx - 6, cy + 2, 12, 15, '#594833');
  px(ctx, cx - 3, cy + 3, 6, 12, '#8F7B5B');
  px(ctx, cx - 4, cy - 8, 8, 9, '#DFB493');
  px(ctx, cx - 5, cy - 10, 10, 4, '#5E5B66');
  // Brass goggles
  px(ctx, cx - 4, cy - 7, 8, 3, '#9A7B4F');
  px(ctx, cx - 3, cy - 6, 2, 2, '#2EE6D6');
  px(ctx, cx + 1, cy - 6, 2, 2, '#2EE6D6');
  // Lantern held in hand
  px(ctx, cx + 7, cy + 6, 4, 6, '#FFB347');
  px(ctx, cx + 7, cy + 5, 4, 2, '#9A7B4F');
  drawOutline(ctx, 48, 48);
  return toNearestTexture(c);
}

function drawDummyTexture(): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(48, 48);
  // Wooden nautical spar post + straw sack torso + crimson bullseye
  px(ctx, 22, 14, 4, 30, '#5E4229');
  px(ctx, 13, 18, 22, 4, '#6E4D30');
  px(ctx, 16, 15, 16, 17, '#A68859');
  px(ctx, 18, 17, 12, 13, '#C2A370');
  // Crimson painted target
  px(ctx, 20, 20, 8, 7, '#B81D24');
  px(ctx, 22, 22, 4, 3, '#ECE4D4');
  // Head burlap + pirate bandana
  px(ctx, 19, 6, 10, 9, '#B59663');
  px(ctx, 18, 6, 12, 3, '#8F1920');
  drawOutline(ctx, 48, 48);
  return toNearestTexture(c);
}

function drawSlashArc(primary: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(64, 64);
  ctx.save();
  ctx.translate(32, 32);
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i < 2 ? '#FFFFFF' : i < 4 ? accent : primary;
    ctx.lineWidth = 10 - i * 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 20 + i * 1.4, -Math.PI * 0.72, Math.PI * 0.45);
    ctx.stroke();
  }
  ctx.restore();
  return toNearestTexture(c);
}

function drawBloodDecal(seed: number): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(64, 64);
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  // Dark arterial center + spatter droplets
  for (let i = 0; i < 28; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.7) * 24;
    const rad = i < 6 ? 6 + rand() * 8 : 1.5 + rand() * 4;
    ctx.fillStyle = i % 3 === 0 ? '#6E0A10' : i % 3 === 1 ? '#991119' : '#4C060A';
    ctx.beginPath();
    ctx.arc(32 + Math.cos(ang) * dist, 32 + Math.sin(ang) * dist, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wet sheen highlight pixel
  px(ctx, 29, 28, 3, 2, 'rgba(255, 120, 120, 0.35)');
  px(ctx, 35, 33, 2, 2, 'rgba(255, 160, 140, 0.25)');
  return toNearestTexture(c);
}

function drawGibTexture(variant: number): THREE.CanvasTexture {
  const [c, ctx] = makePixelCanvas(16, 16);
  if (variant === 0) {
    // Severed bloody bone/limb chunk
    px(ctx, 3, 5, 10, 5, '#D8CEBA');
    px(ctx, 2, 4, 3, 7, '#ECE4D4');
    px(ctx, 10, 5, 4, 5, '#B81D24');
  } else if (variant === 1) {
    // Torn crimson flesh/cloth chunk
    px(ctx, 3, 4, 9, 8, '#8F1118');
    px(ctx, 5, 5, 5, 5, '#C91D26');
    px(ctx, 7, 7, 3, 2, '#4A080C');
  } else {
    // Barnacle iron armor shard
    px(ctx, 3, 3, 10, 9, '#3A424E');
    px(ctx, 5, 4, 6, 4, '#9A7B4F');
    px(ctx, 4, 9, 8, 3, '#9E151C');
  }
  drawOutline(ctx, 16, 16);
  return toNearestTexture(c);
}

function drawPortraitDataUrl(id: PortraitId): string {
  const [c, ctx] = makePixelCanvas(48, 48);

  // Background mood
  const bg = ctx.createLinearGradient(0, 0, 0, 48);
  if (id === 'mara') {
    bg.addColorStop(0, '#1B2534');
    bg.addColorStop(1, '#0F1118');
  } else if (id === 'eli') {
    bg.addColorStop(0, '#2B2219');
    bg.addColorStop(1, '#120F0E');
  } else {
    bg.addColorStop(0, '#360D14');
    bg.addColorStop(1, '#0D0910');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 48, 48);

  if (id === 'mara') {
    // Ochre oilskin coat shoulders + crimson scarf + dark windswept hair
    px(ctx, 6, 33, 36, 15, '#D9A434');
    px(ctx, 10, 35, 12, 13, '#F2C65A');
    px(ctx, 13, 32, 22, 6, '#B81D24');
    // Neck & face
    px(ctx, 20, 27, 8, 6, '#CFA07E');
    px(ctx, 15, 11, 18, 18, '#E8BE9E');
    px(ctx, 15, 25, 18, 4, '#D6A684');
    // Dark windswept hair
    px(ctx, 12, 6, 24, 9, '#191720');
    px(ctx, 10, 10, 6, 20, '#191720');
    px(ctx, 31, 11, 6, 16, '#191720');
    px(ctx, 14, 8, 12, 3, '#2E2A3B');
    // Intense eyes & scar
    px(ctx, 18, 18, 4, 3, '#12131A');
    px(ctx, 26, 18, 4, 3, '#12131A');
    px(ctx, 19, 18, 2, 2, '#2EE6D6');
    px(ctx, 27, 18, 2, 2, '#2EE6D6');
    px(ctx, 21, 24, 6, 2, '#995D52');
  } else if (id === 'eli') {
    // Quartermaster vest + weathered face + brass goggles on forehead
    px(ctx, 7, 34, 34, 14, '#594833');
    px(ctx, 15, 34, 18, 14, '#8A7352');
    px(ctx, 15, 12, 18, 20, '#DCAC89');
    px(ctx, 13, 7, 22, 8, '#5E5B66');
    px(ctx, 15, 26, 18, 6, '#5A555E'); // stubble beard
    // Brass goggles
    px(ctx, 13, 12, 22, 5, '#9A7B4F');
    px(ctx, 15, 13, 6, 4, '#2EE6D6');
    px(ctx, 27, 13, 6, 4, '#2EE6D6');
    // Eyes
    px(ctx, 18, 20, 3, 2, '#1A181D');
    px(ctx, 27, 20, 3, 2, '#1A181D');
  } else {
    // Lord Vaelis portrait: cracked gold astrolabe halo, horned obsidian helm, glowing crimson visor
    ctx.strokeStyle = '#D9A434';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(24, 22, 18, 0, Math.PI * 2);
    ctx.stroke();
    px(ctx, 32, 5, 4, 8, '#1A0A0E'); // halo crack
    // Crimson cloak shoulders
    px(ctx, 5, 33, 38, 15, '#8F1219');
    px(ctx, 10, 34, 28, 14, '#1A1E2B');
    px(ctx, 12, 34, 24, 3, '#D9A434');
    // Horned obsidian helm
    px(ctx, 14, 11, 20, 22, '#1B202E');
    px(ctx, 17, 13, 14, 18, '#2D354A');
    // Gold horns
    px(ctx, 8, 4, 6, 12, '#D9A434');
    px(ctx, 34, 4, 6, 12, '#D9A434');
    px(ctx, 9, 3, 3, 6, '#FFE38E');
    px(ctx, 36, 3, 3, 6, '#FFE38E');
    // Burning crimson visor
    px(ctx, 16, 20, 16, 4, '#0B0609');
    px(ctx, 17, 21, 14, 2, '#FF2E38');
    px(ctx, 21, 21, 6, 2, '#FFE0B0');
  }

  return c.toDataURL('image/png');
}

export function createSpriteBank(): SpriteBank {
  const maraAnims: MaraAnim[] = [
    'idle',
    'run1',
    'run2',
    'slash1',
    'slash2',
    'launch',
    'airRave',
    'helmBreaker',
    'shoot',
    'dash',
    'hurt',
    'execute',
  ];
  const enemyAnims: EnemyAnim[] = ['idle', 'walk', 'telegraph', 'attack', 'hurt', 'stagger'];

  const mara = {} as Record<MaraAnim, THREE.CanvasTexture>;
  const maraResonance = {} as Record<MaraAnim, THREE.CanvasTexture>;
  for (const a of maraAnims) {
    mara[a] = drawMaraFrame(a, false);
    maraResonance[a] = drawMaraFrame(a, true);
  }

  const sailor = {} as Record<EnemyAnim, THREE.CanvasTexture>;
  const cultist = {} as Record<EnemyAnim, THREE.CanvasTexture>;
  const tormentor = {} as Record<EnemyAnim, THREE.CanvasTexture>;
  const vaelis = {} as Record<EnemyAnim, THREE.CanvasTexture>;
  for (const a of enemyAnims) {
    sailor[a] = drawSailorFrame(a);
    cultist[a] = drawCultistFrame(a);
    tormentor[a] = drawTormentorFrame(a);
    vaelis[a] = drawVaelisFrame(a);
  }

  const eli = drawEliTexture();
  const dummy = drawDummyTexture();
  const slashCrimson = drawSlashArc('#B81D24', '#FFB347');
  const slashCyan = drawSlashArc('#2EE6D6', '#B44CFF');
  const bloodDecals = [drawBloodDecal(1), drawBloodDecal(2), drawBloodDecal(3)];
  const gibTextures = [drawGibTexture(0), drawGibTexture(1), drawGibTexture(2)];

  const portraits: Record<PortraitId, string> = {
    mara: drawPortraitDataUrl('mara'),
    eli: drawPortraitDataUrl('eli'),
    vaelis: drawPortraitDataUrl('vaelis'),
  };

  const allTextures: THREE.CanvasTexture[] = [
    ...Object.values(mara),
    ...Object.values(maraResonance),
    ...Object.values(sailor),
    ...Object.values(cultist),
    ...Object.values(tormentor),
    ...Object.values(vaelis),
    eli,
    dummy,
    slashCrimson,
    slashCyan,
    ...bloodDecals,
    ...gibTextures,
  ];

  return {
    mara,
    maraResonance,
    eli,
    dummy,
    sailor,
    cultist,
    tormentor,
    vaelis,
    slashCrimson,
    slashCyan,
    bloodDecals,
    gibTextures,
    portraits,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
