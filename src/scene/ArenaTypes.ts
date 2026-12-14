import type * as THREE from 'three';
import type { ArenaObstacle, MapId } from '../types';

export interface GameArena {
  readonly mapId: MapId;
  readonly root: THREE.Group;
  readonly extractionPos: THREE.Vector3;
  readonly playerSpawnPos: THREE.Vector3;
  readonly hasZones: boolean;

  constrainPoint(x: number, z: number, radius: number, zoneIndex: number): { x: number; z: number };
  resolveElevationMovement?(
    prevX: number,
    prevZ: number,
    prevY: number,
    nextX: number,
    nextZ: number,
    radius: number
  ): { x: number; z: number; y: number };
  getBridgeRampEntrances?(): ReadonlyArray<{ x: number; z: number }>;
  getZoneBounds(zoneIndex: number): { minX: number; maxX: number; minZ: number; maxZ: number };
  getObstacles(zoneIndex?: number): readonly ArenaObstacle[];
  getZoneIndex(): number;
  setZone(zoneIndex: number, immediate?: boolean): void;
  resetBusState(): void;
  prepareForEndless(): void;
  triggerExtractionBus(): void;
  startBusDeparture(): void;
  isBusReadyForBoarding(): boolean;
  update(dt: number): void;
  setNightMode(enabled: boolean): void;
  drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number, zoneIndex: number): void;
  getMinimapTransform(w: number, h: number): { toMx: (x: number) => number; toMz: (z: number) => number };
}
