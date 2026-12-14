import * as THREE from 'three';
import type {
  CharacterVisualHandle,
  ClassCustomisation,
  ClassId,
  EquipSlot,
  EquipmentStatBonus,
  FaceStyleId,
  FacialHairId,
  HairStyleId,
} from '../types';
import { disposeObject3D, ITEM_RARITY_META, PALETTE } from '../data/artDirection';
import { STUDENT_CLASSES } from '../data/config';
import { GEAR_CATALOG, HAIR_COLORS, SKIN_TONES, type GearItemDef } from '../data/items';
import {
  EQUIP_SLOTS,
  computeEquipmentBonuses,
  equipCosmeticGear,
  equipStatGear,
  getClassCustomisation,
  ownsGear,
  updateClassAppearance,
} from '../game/EconomySystem';
import { GameEngine } from '../game/GameEngine';
import { hydrateDetailedModelImages } from '../assets/DetailedModelManager';
import { createStudentMesh, disposeCharacterVisual } from '../scene/CharacterMeshes';

export interface CustomiseViewerCleanup {
  dispose: () => void;
}

type CustomiseSubTab = 'appearance' | 'stat' | 'cosmetic';

const HAIR_STYLE_OPTIONS: ReadonlyArray<{ id: HairStyleId; label: string }> = [
  { id: 'short', label: 'Short' },
  { id: 'curly', label: 'Curly' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'buzz', label: 'Buzz Cut' },
  { id: 'mohawk', label: 'Mohawk' },
  { id: 'afro', label: 'Afro' },
  { id: 'wavy', label: 'Wavy' },
];

const FACE_STYLE_OPTIONS: ReadonlyArray<{ id: FaceStyleId; label: string; icon: string }> = [
  { id: 'determined', label: 'Determined', icon: '😤' },
  { id: 'happy', label: 'Happy', icon: '😄' },
  { id: 'cheeky', label: 'Cheeky', icon: '😏' },
  { id: 'cool', label: 'Cool', icon: '😎' },
];

const FACIAL_HAIR_OPTIONS: ReadonlyArray<{ id: FacialHairId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'moustache', label: 'Moustache' },
  { id: 'full_beard', label: 'Full Beard' },
];

const SLOT_META: Record<EquipSlot, { label: string; icon: string }> = {
  hat: { label: 'Hat', icon: '🧢' },
  glasses: { label: 'Glasses', icon: '🕶️' },
  outfit: { label: 'Outfit', icon: '🧥' },
  backpack: { label: 'Backpack', icon: '🎒' },
  footwear: { label: 'Footwear', icon: '👟' },
  jewelry: { label: 'Jewelry', icon: '📿' },
};

const STAT_LABELS: ReadonlyArray<{
  key: keyof EquipmentStatBonus;
  label: string;
  isPct?: boolean;
  lowerIsBetter?: boolean;
  suffix?: string;
}> = [
  { key: 'maxHp', label: 'Max Ħajja' },
  { key: 'damageMult', label: 'Damage', isPct: true },
  { key: 'speed', label: 'Speed', isPct: true },
  { key: 'critChance', label: 'Crit Chance', isPct: true },
  { key: 'critMult', label: 'Crit Damage', isPct: true },
  { key: 'armor', label: 'Armor' },
  { key: 'hpRegen', label: 'Ħajja Regen', suffix: '/s' },
  { key: 'cooldownMult', label: 'Cooldown', isPct: true, lowerIsBetter: true },
  { key: 'pickupRadius', label: 'Pickup Range', isPct: true },
  { key: 'luck', label: 'Luck', isPct: true },
  { key: 'powerupFreq', label: 'Powerup Freq', isPct: true },
];

// Persistent UI view state across re-renders so mutations keep scroll/tab/angle smooth
let activeTargetClass: ClassId | null = null;
let lastKnownSelectedClass: ClassId | null = null;
let activeSubTab: CustomiseSubTab = 'appearance';
let activeSlotFilter: EquipSlot | 'all' = 'all';
let previewGearId: string | null = null;
let savedYaw = 0.42;

export function resetCustomiseUiState(): void {
  activeTargetClass = null;
  lastKnownSelectedClass = null;
  activeSubTab = 'appearance';
  activeSlotFilter = 'all';
  previewGearId = null;
  savedYaw = 0.42;
}

function ensureCustomiseStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('customise-ui-styles')) return;

  const style = document.createElement('style');
  style.id = 'customise-ui-styles';
  style.textContent = `
    .cust-shell {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .cust-class-strip {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 2px 2px 6px;
      scrollbar-width: thin;
    }
    .cust-class-pill {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.16);
      background: rgba(15, 31, 49, 0.84);
      color: #d7e4f2;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s, transform 0.12s;
    }
    .cust-class-pill:hover {
      border-color: rgba(245, 198, 68, 0.65);
      transform: translateY(-1px);
    }
    .cust-class-pill.selected {
      background: rgba(16, 86, 94, 0.78);
      border-color: #f5c644;
      color: #ffffff;
      box-shadow: 0 0 0 2px rgba(245, 198, 68, 0.22);
    }
    .cust-class-pill.locked {
      opacity: 0.66;
      border-style: dashed;
    }
    .cust-class-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
      border: 1px solid rgba(255, 255, 255, 0.45);
    }
    .cust-active-tag {
      font-size: 10px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(245, 198, 68, 0.2);
      color: #ffd94a;
      border: 1px solid rgba(245, 198, 68, 0.45);
    }
    .cust-main-grid {
      display: grid;
      grid-template-columns: 310px minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }
    @media (max-width: 860px) {
      .cust-main-grid {
        grid-template-columns: 1fr;
      }
    }
    .cust-left-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .cust-stage-card {
      position: relative;
      border-radius: 16px;
      border: 1.5px solid rgba(245, 198, 68, 0.48);
      background: radial-gradient(circle at 50% 30%, rgba(49, 124, 156, 0.45), rgba(11, 22, 38, 0.96));
      overflow: hidden;
      padding: 10px 10px 8px;
    }
    .cust-canvas-wrap {
      width: 100%;
      height: 290px;
      cursor: grab;
      touch-action: none;
      position: relative;
    }
    .cust-canvas-wrap:active {
      cursor: grabbing;
    }
    @media (max-width: 860px) {
      .cust-canvas-wrap {
        height: 250px;
      }
    }
    .cust-stage-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 4px;
    }
    .cust-preview-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 10px;
      background: rgba(223, 175, 57, 0.18);
      border: 1px solid rgba(245, 198, 68, 0.5);
      font-size: 11.5px;
      font-weight: 700;
      color: #ffe28a;
      margin-top: 6px;
    }
    .cust-stat-box {
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(13, 28, 46, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.14);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cust-stat-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .cust-right-col {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }
    .cust-subtab-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .cust-panel-box {
      padding: 14px;
      border-radius: 14px;
      background: rgba(12, 26, 43, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.13);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .cust-option-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .cust-choice-btn {
      padding: 7px 12px;
      border-radius: 10px;
      border: 1.5px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.05);
      color: #d7e4f2;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      transition: border-color 0.14s, background 0.14s;
    }
    .cust-choice-btn:hover:not(:disabled) {
      border-color: rgba(245, 198, 68, 0.65);
    }
    .cust-choice-btn.active {
      background: rgba(25, 118, 122, 0.65);
      border-color: #f5c644;
      color: #ffffff;
    }
    .cust-choice-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .cust-swatch-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 10px 5px 6px;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.05);
      color: #e6f2ff;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .cust-swatch-btn:hover:not(:disabled) {
      border-color: rgba(245, 198, 68, 0.7);
    }
    .cust-swatch-btn.active {
      border-color: #f5c644;
      background: rgba(25, 118, 122, 0.48);
      box-shadow: 0 0 0 2px rgba(245, 198, 68, 0.22);
    }
    .cust-swatch-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1.5px solid rgba(255, 255, 255, 0.6);
      flex-shrink: 0;
    }
    .cust-slot-summary-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    @media (max-width: 640px) {
      .cust-slot-summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .cust-slot-mini {
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .cust-slot-mini.has-item {
      border-color: rgba(76, 201, 167, 0.45);
      background: rgba(50, 102, 90, 0.2);
    }
    .cust-gear-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    @media (max-width: 680px) {
      .cust-gear-grid {
        grid-template-columns: 1fr;
      }
    }
    .cust-gear-card {
      padding: 11px 12px;
      border-radius: 12px;
      background: rgba(16, 33, 52, 0.9);
      border: 1.5px solid rgba(255, 255, 255, 0.14);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .cust-gear-card.equipped {
      border-color: #f5c644;
      box-shadow: 0 0 0 2px rgba(245, 198, 68, 0.18);
    }
    .cust-gear-card.locked {
      background: rgba(11, 22, 36, 0.85);
      border-style: dashed;
    }
    .cust-rarity-pill {
      font-size: 10.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      border: 1px solid currentColor;
      white-space: nowrap;
    }
    .cust-diff-pos {
      color: #4cc9a7;
      font-weight: 800;
    }
    .cust-diff-neg {
      color: #ff7b72;
      font-weight: 800;
    }
    .cust-info-banner {
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(49, 124, 156, 0.2);
      border: 1px solid rgba(93, 184, 230, 0.4);
      font-size: 12.5px;
      line-height: 1.4;
      color: #d9eeff;
    }
  `;
  document.head.appendChild(style);
}

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function hexCss(num: number): string {
  return `#${(num & 0xffffff).toString(16).padStart(6, '0')}`;
}

function formatBonusValue(
  key: keyof EquipmentStatBonus,
  value: number,
  signed = true
): string {
  const meta = STAT_LABELS.find((s) => s.key === key);
  if (!meta) return `${value}`;
  if (meta.isPct) {
    const pct = Math.round(value * 100);
    const prefix = signed && pct > 0 ? '+' : '';
    return `${prefix}${pct}% ${meta.label}`;
  }
  const rounded = Number.isInteger(value) ? `${value}` : value.toFixed(2).replace(/\.?0+$/, '');
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${rounded}${meta.suffix ?? ''} ${meta.label}`;
}

function renderStatChips(stats?: EquipmentStatBonus): string {
  if (!stats) return '';
  const chips: string[] = [];
  for (const def of STAT_LABELS) {
    const val = stats[def.key];
    if (typeof val !== 'number' || Math.abs(val) < 0.0001) continue;
    const beneficial = def.lowerIsBetter ? val < 0 : val > 0;
    const color = beneficial ? '#4cc9a7' : '#ff7b72';
    chips.push(
      `<span class="stat-chip" style="color:${color};border-color:${color}55">${esc(
        formatBonusValue(def.key, val)
      )}</span>`
    );
  }
  return chips.join('');
}

function renderSlotDeltaSummary(
  candidateStats: EquipmentStatBonus | undefined,
  equippedItem: GearItemDef | undefined
): string {
  if (!equippedItem?.stats) {
    return `<div style="font-size:11px;color:#9db4cc">Slot empty — gaining full stats above</div>`;
  }
  const diffs: string[] = [];
  for (const def of STAT_LABELS) {
    const nextVal = candidateStats?.[def.key] ?? 0;
    const prevVal = equippedItem.stats[def.key] ?? 0;
    const delta = nextVal - prevVal;
    if (Math.abs(delta) < 0.0001) continue;
    const improved = def.lowerIsBetter ? delta < 0 : delta > 0;
    const cls = improved ? 'cust-diff-pos' : 'cust-diff-neg';
    diffs.push(`<span class="${cls}">${esc(formatBonusValue(def.key, delta))}</span>`);
  }
  if (diffs.length === 0) {
    return `<div style="font-size:11px;color:#9db4cc">Identical stat profile to ${esc(equippedItem.name)}</div>`;
  }
  return `<div style="font-size:11px;color:#c2d4e8">vs ${esc(equippedItem.name)}: ${diffs.join(' • ')}</div>`;
}

function buildEffectivePreviewCustomisation(
  base: ClassCustomisation,
  overrideGearId: string | null
): ClassCustomisation {
  if (!overrideGearId) return base;
  const gear = GEAR_CATALOG[overrideGearId];
  if (!gear) return base;
  return {
    ...base,
    statEquipment: { ...base.statEquipment },
    cosmeticEquipment: {
      ...base.cosmeticEquipment,
      [gear.slot]: gear.id,
    },
  };
}

interface StageController {
  updateCharacter: (classId: ClassId, customisation: ClassCustomisation) => void;
  dispose: () => void;
}

function createCharacterStage(
  host: HTMLDivElement,
  initialClassId: ClassId,
  initialCustomisation: ClassCustomisation
): StageController {
  const rect = host.getBoundingClientRect();
  const width = Math.max(180, Math.round(rect.width || 270));
  const height = Math.max(180, Math.round(rect.height || 270));

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    host.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:center;height:100%;padding:16px;text-align:center;color:#b6c7d9;font-size:12px;">3D Preview unavailable (WebGL context limit). Appearance &amp; gear changes still apply.</div>';
    return {
      updateCharacter: () => {},
      dispose: () => {},
    };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 30);
  camera.position.set(0, 1.55, 3.9);
  camera.lookAt(0, 1.04, 0);

  const hemiLight = new THREE.HemisphereLight(0xfff6dc, 0x3b6e8c, 1.05);
  scene.add(hemiLight);

  // Warm Mediterranean key light
  const keyLight = new THREE.DirectionalLight(0xfff1cc, 1.55);
  keyLight.position.set(3.2, 5.2, 4.2);
  scene.add(keyLight);

  // Warm rim light
  const rimLight = new THREE.DirectionalLight(0xffcf88, 0.85);
  rimLight.position.set(-3.4, 3.0, -3.6);
  scene.add(rimLight);

  // Rotating pedestal + golden accent ring
  const pedestalGroup = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.18, 28);
  const baseMat = new THREE.MeshStandardMaterial({
    color: PALETTE.LIMESTONE_WARM,
    roughness: 0.78,
    metalness: 0.08,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = -0.09;

  const ringGeo = new THREE.TorusGeometry(0.97, 0.028, 10, 36);
  const ringMat = new THREE.MeshStandardMaterial({
    color: PALETTE.EURO_GOLD,
    emissive: 0x5c420c,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.65,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.015;

  // Subtle tick markers on ring so rotation is clearly visible
  const tickGeo = new THREE.BoxGeometry(0.08, 0.035, 0.08);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const tick = new THREE.Mesh(tickGeo, ringMat);
    tick.position.set(Math.cos(angle) * 0.97, 0.02, Math.sin(angle) * 0.97);
    pedestalGroup.add(tick);
  }

  pedestalGroup.add(baseMesh, ringMesh);
  scene.add(pedestalGroup);

  let studentVisual: CharacterVisualHandle = createStudentMesh(initialClassId, initialCustomisation);
  if (studentVisual.aimIndicator) studentVisual.aimIndicator.visible = false;
  scene.add(studentVisual.root);

  let dragging = false;
  let lastX = 0;
  let idleTimer = 0;
  let disposed = false;
  let rafId = 0;
  let contextLost = false;

  const canvas = renderer.domElement;

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
  };
  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    idleTimer = 0;
    lastX = e.clientX;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    savedYaw += dx * 0.014;
  };
  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(160, Math.round(entry.contentRect.width));
      const h = Math.max(160, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(host);
  }

  let lastT = performance.now();
  const animate = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    if (!dragging) {
      idleTimer += dt;
      if (idleTimer > 1.2) {
        savedYaw += dt * 0.58;
      }
    }

    studentVisual.bodyGroup.rotation.y = savedYaw;
    pedestalGroup.rotation.y += dt * 0.42;

    if (!contextLost) {
      renderer.render(scene, camera);
    }
    rafId = requestAnimationFrame(animate);
  };
  rafId = requestAnimationFrame(animate);

  return {
    updateCharacter: (classId: ClassId, customisation: ClassCustomisation) => {
      if (disposed) return;
      scene.remove(studentVisual.root);
      disposeCharacterVisual(studentVisual);
      studentVisual = createStudentMesh(classId, customisation);
      if (studentVisual.aimIndicator) studentVisual.aimIndicator.visible = false;
      studentVisual.bodyGroup.rotation.y = savedYaw;
      scene.add(studentVisual.root);
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      scene.remove(studentVisual.root);
      disposeCharacterVisual(studentVisual);
      disposeObject3D(pedestalGroup, true);
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // ignore
      }
      canvas.remove();
    },
  };
}

export function renderCustomiseTab(
  container: HTMLDivElement,
  engine: GameEngine,
  onRerender: () => void
): CustomiseViewerCleanup | null {
  ensureCustomiseStyles();

  // Default cleanly to engine.selectedClass on first open or when Play tab changed it
  if (
    activeTargetClass === null ||
    !(activeTargetClass in STUDENT_CLASSES) ||
    lastKnownSelectedClass !== engine.selectedClass
  ) {
    activeTargetClass = engine.selectedClass;
    previewGearId = null;
  }
  lastKnownSelectedClass = engine.selectedClass;

  const targetClassId: ClassId = activeTargetClass;
  const classCfg = STUDENT_CLASSES[targetClassId];
  const isTargetUnlocked = engine.saveData.unlockedClasses.includes(targetClassId);
  const allGear = Object.values(GEAR_CATALOG);

  const getPreviewCustom = (): ClassCustomisation => {
    const base = getClassCustomisation(engine.saveData, targetClassId);
    return buildEffectivePreviewCustomisation(base, previewGearId);
  };

  const classPillsHtml = (Object.keys(STUDENT_CLASSES) as ClassId[])
    .map((id) => {
      const cfg = STUDENT_CLASSES[id];
      const unlocked = engine.saveData.unlockedClasses.includes(id);
      const isSelected = id === targetClassId;
      const isActiveStudent = id === engine.selectedClass;
      return `
        <button
          class="cust-class-pill ${isSelected ? 'selected' : ''} ${unlocked ? '' : 'locked'}"
          data-target-class="${id}"
          title="${esc(unlocked ? cfg.name : cfg.unlockRequirement && cfg.unlockCost <= 0 ? `${cfg.name} — Locked (${cfg.unlockRequirement})` : `${cfg.name} — Locked (${cfg.unlockCost} 🎓)`)}">
          <span class="cust-class-dot" style="background:${hexCss(cfg.primaryColor)}"></span>
          <span>${unlocked ? '' : '🔒 '}${esc(cfg.name.replace(' Student', ''))}</span>
          ${isActiveStudent ? '<span class="cust-active-tag">ACTIVE</span>' : ''}
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="cust-shell">
      <div>
        <div class="section-label" style="margin-bottom:6px">Student Wardrobe & Equipment (Per-Class Independent)</div>
        <div class="cust-class-strip" id="cust-class-strip">${classPillsHtml}</div>
      </div>

      <div class="cust-main-grid">
        <div class="cust-left-col">
          <div class="cust-stage-card">
            <div class="cust-stage-header">
              <div>
                <div class="card-title" style="font-size:15px">${esc(classCfg.name)}</div>
                <div class="card-sub" style="font-size:11px">${esc(classCfg.institute)}</div>
              </div>
              <span class="card-tag">${isTargetUnlocked ? 'Unlocked' : classCfg.unlockRequirement && classCfg.unlockCost <= 0 ? '🔒 Challenge' : `🔒 ${classCfg.unlockCost} 🎓`}</span>
            </div>
            <div class="cust-canvas-wrap" id="cust-3d-stage" title="Drag to rotate character"></div>
            <div style="text-align:center;font-size:11px;color:#b6c7d9;margin-top:2px">
              Drag or swipe to rotate in 3D • Auto-spins when idle
            </div>
            <div id="cust-preview-banner-slot"></div>
          </div>

          <div class="cust-stat-box" id="cust-stat-summary-box"></div>

          <div id="cust-select-active-wrap"></div>
        </div>

        <div class="cust-right-col">
          <div class="cust-subtab-bar" id="cust-subtab-bar">
            <button class="tab-btn ${activeSubTab === 'appearance' ? 'active' : ''}" data-cust-subtab="appearance">💇 Appearance</button>
            <button class="tab-btn ${activeSubTab === 'stat' ? 'active' : ''}" data-cust-subtab="stat">🛡️ Stat Equipment</button>
            <button class="tab-btn ${activeSubTab === 'cosmetic' ? 'active' : ''}" data-cust-subtab="cosmetic">✨ Cosmetic Override</button>
          </div>
          ${
            !isTargetUnlocked
              ? `<div class="cust-info-banner" style="border-color:rgba(245,198,68,0.45);background:rgba(164,71,53,0.22);color:#ffe4be">
                  🔒 <strong>${esc(classCfg.name)}</strong> is currently locked. You can preview their 3D model and gear here — ${
                    classCfg.unlockRequirement && classCfg.unlockCost <= 0
                      ? `unlock them via <strong>${esc(classCfg.unlockRequirement)}</strong>`
                      : `unlock them in the <strong>Play</strong> tab for <strong>${classCfg.unlockCost} 🎓</strong>`
                  } to customise & deploy!
                </div>`
              : ''
          }
          <div class="cust-panel-box" id="cust-right-panel"></div>
        </div>
      </div>
    </div>
  `;

  const stageHost = container.querySelector('#cust-3d-stage') as HTMLDivElement;
  const stage = createCharacterStage(stageHost, targetClassId, getPreviewCustom());

  const previewBannerSlot = container.querySelector('#cust-preview-banner-slot') as HTMLDivElement;
  const statSummaryBox = container.querySelector('#cust-stat-summary-box') as HTMLDivElement;
  const selectActiveWrap = container.querySelector('#cust-select-active-wrap') as HTMLDivElement;
  const rightPanel = container.querySelector('#cust-right-panel') as HTMLDivElement;
  const subtabBar = container.querySelector('#cust-subtab-bar') as HTMLDivElement;

  const refreshPreviewBanner = (): void => {
    const previewItem = previewGearId ? GEAR_CATALOG[previewGearId] : undefined;
    if (!previewItem) {
      previewBannerSlot.innerHTML = '';
      return;
    }
    previewBannerSlot.innerHTML = `
      <div class="cust-preview-banner">
        <span>👁 Previewing: <strong>${esc(previewItem.name)}</strong></span>
        <button class="btn-secondary" id="cust-clear-preview" style="padding:3px 9px;font-size:11px">Clear</button>
      </div>
    `;
    previewBannerSlot.querySelector('#cust-clear-preview')?.addEventListener('click', () => {
      engine.sound.playMenuClick();
      previewGearId = null;
      stage.updateCharacter(targetClassId, getPreviewCustom());
      refreshDynamicSections();
    });
  };

  const refreshStatSummary = (): void => {
    const bonuses = computeEquipmentBonuses(engine.saveData, targetClassId);
    const chipsHtml = renderStatChips(bonuses);
    statSummaryBox.innerHTML = `
      <div class="card-title-row">
        <span class="section-label" style="margin-bottom:0">Combined Equipment Stats</span>
        <span class="card-tag">Stat Layer</span>
      </div>
      <div class="cust-stat-chips">
        ${
          chipsHtml ||
          '<span class="card-desc">No stat equipment equipped for this student yet. Equip gear or visit Terranova Shop!</span>'
        }
      </div>
    `;

    if (targetClassId === engine.selectedClass) {
      selectActiveWrap.innerHTML = `
        <button class="btn-secondary" disabled style="width:100%;opacity:0.9;border-color:rgba(76,201,167,0.55);color:#4cc9a7">
          ✓ Currently Selected Active Student
        </button>
      `;
    } else if (!isTargetUnlocked) {
      selectActiveWrap.innerHTML = `
        <button class="btn-secondary" disabled style="width:100%">
          🔒 Unlock in Play Tab (${classCfg.unlockCost} 🎓)
        </button>
      `;
    } else {
      selectActiveWrap.innerHTML = `
        <button class="btn-gold" id="cust-btn-select-active" style="width:100%">
          Select as Active Student
        </button>
      `;
      selectActiveWrap.querySelector('#cust-btn-select-active')?.addEventListener('click', () => {
        engine.sound.playMenuClick();
        engine.setSelectedClass(targetClassId);
        lastKnownSelectedClass = targetClassId;
        onRerender();
      });
    }
  };

  const renderSlotFilterRow = (slotsWithCounts: Record<EquipSlot, number>): string => {
    const allCount = Object.values(slotsWithCounts).reduce((a, b) => a + b, 0);
    const pills = [
      `<button class="cust-choice-btn ${activeSlotFilter === 'all' ? 'active' : ''}" data-slot-filter="all">All (${allCount})</button>`,
      ...EQUIP_SLOTS.map((slot) => {
        const meta = SLOT_META[slot];
        return `<button class="cust-choice-btn ${activeSlotFilter === slot ? 'active' : ''}" data-slot-filter="${slot}">${meta.icon} ${meta.label} (${slotsWithCounts[slot] ?? 0})</button>`;
      }),
    ];
    return `<div class="cust-option-row">${pills.join('')}</div>`;
  };

  const bindSlotFilterHandlers = (): void => {
    rightPanel.querySelectorAll('[data-slot-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.sound.playMenuClick();
        activeSlotFilter = ((btn as HTMLElement).dataset.slotFilter as EquipSlot | 'all') ?? 'all';
        refreshRightPanel();
      });
    });
  };

  const bindPreviewHandlers = (): void => {
    rightPanel.querySelectorAll('[data-preview-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gearId = (btn as HTMLElement).dataset.previewGear!;
        engine.sound.playMenuClick();
        previewGearId = previewGearId === gearId ? null : gearId;
        stage.updateCharacter(targetClassId, getPreviewCustom());
        refreshDynamicSections();
      });
    });
  };

  const renderAppearanceSection = (custom: ClassCustomisation): void => {
    const disabledAttr = isTargetUnlocked ? '' : 'disabled';
    const currentGender = custom.gender === 'female' ? 'female' : 'male';

    const genderButtons = `
      <button class="cust-choice-btn ${currentGender === 'male' ? 'active' : ''}" data-gender="male" ${disabledAttr}>♂️ Male</button>
      <button class="cust-choice-btn ${currentGender === 'female' ? 'active' : ''}" data-gender="female" ${disabledAttr}>♀️ Female</button>
    `;

    const hairButtons = HAIR_STYLE_OPTIONS.map(
      (opt) => `
        <button class="cust-choice-btn ${custom.hairStyle === opt.id ? 'active' : ''}" data-hair-style="${opt.id}" ${disabledAttr}>
          ${esc(opt.label)}
        </button>
      `
    ).join('');

    const hairColorButtons = HAIR_COLORS.map(
      (c) => `
        <button class="cust-swatch-btn ${custom.hairColor === c.hex ? 'active' : ''}" data-hair-color="${c.hex}" ${disabledAttr} title="${esc(c.name)}">
          <span class="cust-swatch-dot" style="background:${hexCss(c.hex)}"></span>
          <span>${esc(c.name)}</span>
        </button>
      `
    ).join('');

    const skinButtons = SKIN_TONES.map(
      (s) => `
        <button class="cust-swatch-btn ${custom.skinTone === s.hex ? 'active' : ''}" data-skin-tone="${s.hex}" ${disabledAttr} title="${esc(s.name)}">
          <span class="cust-swatch-dot" style="background:${hexCss(s.hex)}"></span>
          <span>${esc(s.name)}</span>
        </button>
      `
    ).join('');

    const faceButtons = FACE_STYLE_OPTIONS.map(
      (f) => `
        <button class="cust-choice-btn ${custom.faceStyle === f.id ? 'active' : ''}" data-face-style="${f.id}" ${disabledAttr}>
          ${f.icon} ${esc(f.label)}
        </button>
      `
    ).join('');

    const facialHairButtons = FACIAL_HAIR_OPTIONS.map(
      (fh) => `
        <button class="cust-choice-btn ${custom.facialHair === fh.id ? 'active' : ''}" data-facial-hair="${fh.id}" ${disabledAttr}>
          ${esc(fh.label)}
        </button>
      `
    ).join('');

    rightPanel.innerHTML = `
      <div>
        <div class="section-label" style="margin-bottom:8px">Body Type</div>
        <div class="cust-option-row">${genderButtons}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px">Hairstyle</div>
        <div class="cust-option-row">${hairButtons}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px">Hair Color</div>
        <div class="cust-option-row">${hairColorButtons}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px">Skin Tone</div>
        <div class="cust-option-row">${skinButtons}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px">Facial Expression</div>
        <div class="cust-option-row">${faceButtons}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:8px">Facial Hair</div>
        <div class="cust-option-row">${facialHairButtons}</div>
      </div>
    `;

    const applyAppearance = (patch: Parameters<typeof updateClassAppearance>[2]) => {
      if (!isTargetUnlocked) return;
      updateClassAppearance(engine.saveData, targetClassId, patch);
      engine.sound.playMenuClick();
      engine.notifySaveMutated(true);
      if (stageHost.isConnected) {
        stage.updateCharacter(targetClassId, getPreviewCustom());
        refreshDynamicSections();
      }
    };

    rightPanel.querySelectorAll('[data-gender]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ gender: (btn as HTMLElement).dataset.gender as 'male' | 'female' });
      });
    });
    rightPanel.querySelectorAll('[data-hair-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ hairStyle: (btn as HTMLElement).dataset.hairStyle as HairStyleId });
      });
    });
    rightPanel.querySelectorAll('[data-hair-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ hairColor: Number((btn as HTMLElement).dataset.hairColor) });
      });
    });
    rightPanel.querySelectorAll('[data-skin-tone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ skinTone: Number((btn as HTMLElement).dataset.skinTone) });
      });
    });
    rightPanel.querySelectorAll('[data-face-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ faceStyle: (btn as HTMLElement).dataset.faceStyle as FaceStyleId });
      });
    });
    rightPanel.querySelectorAll('[data-facial-hair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAppearance({ facialHair: (btn as HTMLElement).dataset.facialHair as FacialHairId });
      });
    });
  };

  const renderStatEquipmentSection = (custom: ClassCustomisation): void => {
    const statItems = allGear.filter((g) => g.category === 'equipment');
    const slotCounts = {} as Record<EquipSlot, number>;
    for (const slot of EQUIP_SLOTS) {
      slotCounts[slot] = statItems.filter((g) => g.slot === slot).length;
    }

    const slotOverviewHtml = EQUIP_SLOTS.map((slot) => {
      const meta = SLOT_META[slot];
      const equippedId = custom.statEquipment[slot];
      const equippedGear = equippedId && ownsGear(engine.saveData, equippedId) ? GEAR_CATALOG[equippedId] : undefined;
      return `
        <div class="cust-slot-mini ${equippedGear ? 'has-item' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
            <span style="font-size:11px;font-weight:800;color:#b6c7d9">${meta.icon} ${meta.label}</span>
            ${
              equippedGear && isTargetUnlocked
                ? `<button class="btn-secondary" data-unequip-stat="${slot}" style="padding:1px 6px;font-size:10px">Unequip</button>`
                : ''
            }
          </div>
          <div style="font-size:12px;font-weight:700;color:${equippedGear ? '#ffffff' : '#7f95ad'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${equippedGear ? esc(equippedGear.name) : 'Empty'}
          </div>
        </div>
      `;
    }).join('');

    const filteredItems = statItems
      .filter((g) => activeSlotFilter === 'all' || g.slot === activeSlotFilter)
      .sort((a, b) => {
        const aOwned = ownsGear(engine.saveData, a.id) ? 1 : 0;
        const bOwned = ownsGear(engine.saveData, b.id) ? 1 : 0;
        return bOwned - aOwned;
      });

    const cardsHtml = filteredItems
      .map((gear) => {
        const owned = ownsGear(engine.saveData, gear.id);
        const currentSlotGearId = custom.statEquipment[gear.slot];
        const currentSlotGear =
          currentSlotGearId && ownsGear(engine.saveData, currentSlotGearId)
            ? GEAR_CATALOG[currentSlotGearId]
            : undefined;
        const isEquipped = owned && currentSlotGearId === gear.id;
        const isPreviewing = previewGearId === gear.id;
        const rarity = ITEM_RARITY_META[gear.rarity];
        const slotMeta = SLOT_META[gear.slot];
        const statsHtml = renderStatChips(gear.stats);
        const comparisonHtml = isEquipped
          ? `<div style="font-size:11px;color:#4cc9a7;font-weight:700">✓ Active in ${slotMeta.label} slot</div>`
          : renderSlotDeltaSummary(gear.stats, currentSlotGear);

        return `
          <div class="cust-gear-card ${isEquipped ? 'equipped' : ''} ${owned ? '' : 'locked'}">
            <div style="display:flex;align-items:center;gap:9px">
              <img class="shop-icon-img" style="width:36px;height:36px;flex-shrink:0" src="${gear.icon}" data-model-key="${esc(gear.id)}" alt="${esc(gear.name)}" />
              <div style="min-width:0;flex:1">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <span class="card-title" style="font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(gear.name)}</span>
                  <span class="cust-rarity-pill" style="color:${rarity.color};background:${rarity.bgTint}">${esc(rarity.label)}</span>
                </div>
                <div class="card-sub" style="font-size:11px">${slotMeta.icon} ${slotMeta.label} • ${esc(gear.malteseName)}</div>
              </div>
            </div>
            <div class="card-desc" style="font-size:11.5px">${esc(gear.description)}</div>
            <div class="cust-stat-chips">${statsHtml}</div>
            ${comparisonHtml}
            ${
              !owned
                ? `<div style="font-size:11.5px;color:#ffd94a;font-weight:700">🔒 Unlock: ${esc(gear.unlockHint)}${typeof gear.shopPrice === 'number' ? ` (${gear.shopPrice} 🎓)` : ''}</div>`
                : ''
            }
            <div style="display:flex;gap:6px;margin-top:auto;padding-top:4px;flex-wrap:wrap">
              ${
                owned
                  ? `<button class="${isEquipped ? 'btn-secondary' : 'btn-gold'}" data-equip-stat="${gear.id}" data-gear-slot="${gear.slot}" style="flex:1;padding:6px 10px;font-size:12px" ${isTargetUnlocked ? '' : 'disabled'}>
                      ${isEquipped ? '✓ Equipped (Unequip)' : 'Equip'}
                    </button>`
                  : `<button class="btn-secondary" data-preview-gear="${gear.id}" style="flex:1;padding:6px 10px;font-size:12px;${isPreviewing ? 'border-color:#f5c644;color:#ffd94a' : ''}">
                      ${isPreviewing ? '👁 Previewing (Clear)' : '👁 Preview on Model'}
                    </button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    rightPanel.innerHTML = `
      <div class="cust-info-banner">
        🛡️ <strong>Stat Equipment</strong> grants real gameplay bonuses to <strong>${esc(classCfg.name)}</strong>. Equipping a Cosmetic Override on the same slot changes looks only without losing these stats.
      </div>
      <div>
        <div class="section-label" style="margin-bottom:6px">Equipped Stat Slots</div>
        <div class="cust-slot-summary-grid">${slotOverviewHtml}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:6px">Filter by Slot</div>
        ${renderSlotFilterRow(slotCounts)}
      </div>
      <div class="cust-gear-grid">${cardsHtml}</div>
    `;

    bindSlotFilterHandlers();
    bindPreviewHandlers();
    hydrateDetailedModelImages(rightPanel);

    rightPanel.querySelectorAll('[data-unequip-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isTargetUnlocked) return;
        const slot = (btn as HTMLElement).dataset.unequipStat as EquipSlot;
        equipStatGear(engine.saveData, targetClassId, slot, null);
        engine.sound.playMenuClick();
        engine.notifySaveMutated(true);
        if (stageHost.isConnected) {
          stage.updateCharacter(targetClassId, getPreviewCustom());
          refreshDynamicSections();
        }
      });
    });

    rightPanel.querySelectorAll('[data-equip-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isTargetUnlocked) return;
        const el = btn as HTMLElement;
        const gearId = el.dataset.equipStat!;
        const slot = el.dataset.gearSlot as EquipSlot;
        const current = getClassCustomisation(engine.saveData, targetClassId).statEquipment[slot];
        const nextId = current === gearId ? null : gearId;
        const res = equipStatGear(engine.saveData, targetClassId, slot, nextId);
        if (!res.ok) return;
        if (nextId !== null && previewGearId && GEAR_CATALOG[previewGearId]?.slot === slot) {
          previewGearId = null;
        }
        engine.sound.playMenuClick();
        engine.notifySaveMutated(true);
        if (stageHost.isConnected) {
          stage.updateCharacter(targetClassId, getPreviewCustom());
          refreshDynamicSections();
        }
      });
    });
  };

  const renderCosmeticOverrideSection = (custom: ClassCustomisation): void => {
    // equipCosmeticGear accepts both category === 'cosmetic' and owned category === 'equipment' (transmog)
    const cosmeticEligible = allGear;
    const slotCounts = {} as Record<EquipSlot, number>;
    for (const slot of EQUIP_SLOTS) {
      slotCounts[slot] = cosmeticEligible.filter((g) => g.slot === slot).length;
    }

    const slotStateHtml = EQUIP_SLOTS.map((slot) => {
      const meta = SLOT_META[slot];
      const cosId = custom.cosmeticEquipment[slot];
      const cosGear = cosId && ownsGear(engine.saveData, cosId) ? GEAR_CATALOG[cosId] : undefined;
      const statId = custom.statEquipment[slot];
      const statGear = statId && ownsGear(engine.saveData, statId) ? GEAR_CATALOG[statId] : undefined;

      const stateText = cosGear
        ? esc(cosGear.name)
        : statGear
          ? `Using Stat Visual (${esc(statGear.name)})`
          : 'Using Stat Equipment Visual';

      return `
        <div class="cust-slot-mini ${cosGear ? 'has-item' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
            <span style="font-size:11px;font-weight:800;color:#b6c7d9">${meta.icon} ${meta.label}</span>
            ${
              cosGear && isTargetUnlocked
                ? `<button class="btn-secondary" data-clear-cosmetic="${slot}" style="padding:1px 6px;font-size:10px">Clear</button>`
                : ''
            }
          </div>
          <div style="font-size:11.5px;font-weight:700;color:${cosGear ? '#ffd94a' : '#9db4cc'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${stateText}">
            ${stateText}
          </div>
        </div>
      `;
    }).join('');

    const filteredItems = cosmeticEligible
      .filter((g) => activeSlotFilter === 'all' || g.slot === activeSlotFilter)
      .sort((a, b) => {
        const aOwned = ownsGear(engine.saveData, a.id) ? 1 : 0;
        const bOwned = ownsGear(engine.saveData, b.id) ? 1 : 0;
        if (bOwned !== aOwned) return bOwned - aOwned;
        return (a.category === 'cosmetic' ? 0 : 1) - (b.category === 'cosmetic' ? 0 : 1);
      });

    const cardsHtml = filteredItems
      .map((gear) => {
        const owned = ownsGear(engine.saveData, gear.id);
        const activeOverrideId = custom.cosmeticEquipment[gear.slot];
        const isActive = owned && activeOverrideId === gear.id;
        const isPreviewing = previewGearId === gear.id;
        const rarity = ITEM_RARITY_META[gear.rarity];
        const slotMeta = SLOT_META[gear.slot];
        const layerBadge = gear.category === 'cosmetic' ? 'Pure Cosmetic' : 'Gear Transmog (0 Stats here)';

        return `
          <div class="cust-gear-card ${isActive ? 'equipped' : ''} ${owned ? '' : 'locked'}">
            <div style="display:flex;align-items:center;gap:9px">
              <img class="shop-icon-img" style="width:36px;height:36px;flex-shrink:0" src="${gear.icon}" data-model-key="${esc(gear.id)}" alt="${esc(gear.name)}" />
              <div style="min-width:0;flex:1">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <span class="card-title" style="font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(gear.name)}</span>
                  <span class="cust-rarity-pill" style="color:${rarity.color};background:${rarity.bgTint}">${esc(rarity.label)}</span>
                </div>
                <div class="card-sub" style="font-size:11px">${slotMeta.icon} ${slotMeta.label} • ${layerBadge}</div>
              </div>
            </div>
            <div class="card-desc" style="font-size:11.5px">${esc(gear.description)}</div>
            ${
              !owned
                ? `<div style="font-size:11.5px;color:#ffd94a;font-weight:700">🔒 Unlock: ${esc(gear.unlockHint)}${typeof gear.shopPrice === 'number' ? ` (${gear.shopPrice} 🎓)` : ''}</div>`
                : ''
            }
            <div style="display:flex;gap:6px;margin-top:auto;padding-top:4px;flex-wrap:wrap">
              ${
                owned
                  ? `<button class="${isActive ? 'btn-secondary' : 'btn-gold'}" data-equip-cosmetic="${gear.id}" data-gear-slot="${gear.slot}" style="flex:1;padding:6px 10px;font-size:12px" ${isTargetUnlocked ? '' : 'disabled'}>
                      ${isActive ? '✓ Active Override (Clear)' : 'Apply Visual Override'}
                    </button>`
                  : `<button class="btn-secondary" data-preview-gear="${gear.id}" style="flex:1;padding:6px 10px;font-size:12px;${isPreviewing ? 'border-color:#f5c644;color:#ffd94a' : ''}">
                      ${isPreviewing ? '👁 Previewing (Clear)' : '👁 Preview on Model'}
                    </button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    rightPanel.innerHTML = `
      <div class="cust-info-banner">
        ✨ <strong>Cosmetic Override</strong>: Overrides how this slot looks without changing stats. Leave empty to display your equipped Stat Equipment.
      </div>
      <div>
        <div class="section-label" style="margin-bottom:6px">Visual Override Slots</div>
        <div class="cust-slot-summary-grid">${slotStateHtml}</div>
      </div>
      <div>
        <div class="section-label" style="margin-bottom:6px">Filter by Slot</div>
        ${renderSlotFilterRow(slotCounts)}
      </div>
      <div class="cust-gear-grid">${cardsHtml}</div>
    `;

    bindSlotFilterHandlers();
    bindPreviewHandlers();
    hydrateDetailedModelImages(rightPanel);

    rightPanel.querySelectorAll('[data-clear-cosmetic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isTargetUnlocked) return;
        const slot = (btn as HTMLElement).dataset.clearCosmetic as EquipSlot;
        equipCosmeticGear(engine.saveData, targetClassId, slot, null);
        engine.sound.playMenuClick();
        engine.notifySaveMutated(true);
        if (stageHost.isConnected) {
          stage.updateCharacter(targetClassId, getPreviewCustom());
          refreshDynamicSections();
        }
      });
    });

    rightPanel.querySelectorAll('[data-equip-cosmetic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isTargetUnlocked) return;
        const el = btn as HTMLElement;
        const gearId = el.dataset.equipCosmetic!;
        const slot = el.dataset.gearSlot as EquipSlot;
        const current = getClassCustomisation(engine.saveData, targetClassId).cosmeticEquipment[slot];
        const nextId = current === gearId ? null : gearId;
        const res = equipCosmeticGear(engine.saveData, targetClassId, slot, nextId);
        if (!res.ok) return;
        if (nextId !== null && previewGearId && GEAR_CATALOG[previewGearId]?.slot === slot) {
          previewGearId = null;
        }
        engine.sound.playMenuClick();
        engine.notifySaveMutated(true);
        if (stageHost.isConnected) {
          stage.updateCharacter(targetClassId, getPreviewCustom());
          refreshDynamicSections();
        }
      });
    });
  };

  const refreshRightPanel = (): void => {
    const custom = getClassCustomisation(engine.saveData, targetClassId);
    subtabBar.querySelectorAll('[data-cust-subtab]').forEach((btn) => {
      btn.classList.toggle('active', (btn as HTMLElement).dataset.custSubtab === activeSubTab);
    });
    if (activeSubTab === 'appearance') renderAppearanceSection(custom);
    else if (activeSubTab === 'stat') renderStatEquipmentSection(custom);
    else renderCosmeticOverrideSection(custom);
  };

  const refreshDynamicSections = (): void => {
    refreshPreviewBanner();
    refreshStatSummary();
    refreshRightPanel();
  };

  refreshDynamicSections();

  // Bind top class strip switching
  container.querySelectorAll('[data-target-class]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextClass = (btn as HTMLElement).dataset.targetClass as ClassId;
      if (nextClass === activeTargetClass) return;
      engine.sound.playMenuClick();
      activeTargetClass = nextClass;
      previewGearId = null;
      onRerender();
    });
  });

  // Bind sub-tabs
  subtabBar.querySelectorAll('[data-cust-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = (btn as HTMLElement).dataset.custSubtab as CustomiseSubTab;
      if (nextTab === activeSubTab) return;
      engine.sound.playMenuClick();
      activeSubTab = nextTab;
      refreshRightPanel();
    });
  });

  return {
    dispose: () => {
      stage.dispose();
    },
  };
}
