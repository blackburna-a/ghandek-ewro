import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { harmonizeMaterial } from '../data/artDirection';

export interface AssetSpec {
  key: string;
  url: string;
  targetHeight?: number;
  yOffset?: number;
  defaultColor?: number;
}

export interface CloneAssetOptions {
  scale?: number;
  colorOverride?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  emissiveHint?: number;
  emissiveIntensity?: number;
}

const ASSET_MANIFEST: Record<string, AssetSpec> = {
  // Vehicles (Kenney Car Kit CC0)
  car_sedan: { key: 'car_sedan', url: './models/vehicles/sedan.glb', targetHeight: 1.55 },
  car_hatchback: { key: 'car_hatchback', url: './models/vehicles/hatchback-sports.glb', targetHeight: 1.48 },
  car_taxi: { key: 'car_taxi', url: './models/vehicles/taxi.glb', targetHeight: 1.62 },
  car_van: { key: 'car_van', url: './models/vehicles/van.glb', targetHeight: 1.95 },
  car_truck: { key: 'car_truck', url: './models/vehicles/delivery.glb', targetHeight: 2.35 },
  car_suv: { key: 'car_suv', url: './models/vehicles/suv.glb', targetHeight: 1.75 },

  // Animals (Quaternius Animals CC0)
  animal_horse: { key: 'animal_horse', url: './models/animals/Horse.glb', targetHeight: 2.0 },

  // Street & Nature (Quaternius & Kenney CC0)
  street_lamp: { key: 'street_lamp', url: './models/street/StreetLight.glb', targetHeight: 4.8 },
  sign_no_parking: { key: 'sign_no_parking', url: './models/street/Sign_NoParking.glb', targetHeight: 2.4 },
  sign_stop: { key: 'sign_stop', url: './models/street/Sign_Stop.glb', targetHeight: 2.4 },
  nature_tree_1: { key: 'nature_tree_1', url: './models/nature/Tree_1.glb', targetHeight: 4.8 },
  nature_tree_oak: { key: 'nature_tree_oak', url: './models/nature/Tree_Oak.glb', targetHeight: 5.0 },
  nature_tree_palm: { key: 'nature_tree_palm', url: './models/nature/Tree_Palm.glb', targetHeight: 6.0 },
  nature_tree_pine: { key: 'nature_tree_pine', url: './models/nature/Tree_Pine.glb', targetHeight: 5.4 },
  nature_tree_detailed: { key: 'nature_tree_detailed', url: './models/nature/Tree_Detailed.glb', targetHeight: 4.9 },
  nature_bush_1: { key: 'nature_bush_1', url: './models/nature/Bush_1.glb', targetHeight: 1.2 },

  // Modular Character Base (Quaternius Modular CC0)
  char_man_base: { key: 'char_man_base', url: './models/characters/BaseMan.glb', targetHeight: 2.1 },
  char_woman_base: { key: 'char_woman_base', url: './models/characters/BaseWoman.glb', targetHeight: 2.05 },
};

export const TREE_ASSET_KEYS = [
  'nature_tree_1',
  'nature_tree_oak',
  'nature_tree_palm',
  'nature_tree_pine',
  'nature_tree_detailed',
] as const;

const CORE_PRELOAD_KEYS = ['car_sedan', 'car_taxi', 'car_van', 'car_hatchback', 'animal_horse'];
const ALL_PROP_PRELOAD_KEYS = [
  'car_sedan',
  'car_hatchback',
  'car_taxi',
  'car_van',
  'car_truck',
  'car_suv',
  'animal_horse',
  'street_lamp',
  'sign_no_parking',
  'sign_stop',
  'nature_tree_1',
  'nature_tree_oak',
  'nature_tree_palm',
  'nature_tree_pine',
  'nature_tree_detailed',
  'nature_bush_1',
];

export class AssetRegistry {
  private static instance: AssetRegistry | null = null;
  private loader = new GLTFLoader();
  private loaded = new Map<string, GLTF>();
  private inFlight = new Map<string, Promise<GLTF | null>>();
  private failedKeys = new Set<string>();
  private unitScales = new Map<string, number>();
  private mixers = new Set<THREE.AnimationMixer>();

  static getInstance(): AssetRegistry {
    if (!AssetRegistry.instance) {
      AssetRegistry.instance = new AssetRegistry();
    }
    return AssetRegistry.instance;
  }

  getManifestKeys(): string[] {
    return Object.keys(ASSET_MANIFEST);
  }

  isLoaded(key: string): boolean {
    return this.loaded.has(key);
  }

  async preloadCore(): Promise<void> {
    await Promise.allSettled(CORE_PRELOAD_KEYS.map((k) => this.loadAsset(k)));
  }

  async preloadAll(): Promise<void> {
    await Promise.allSettled(ALL_PROP_PRELOAD_KEYS.map((k) => this.loadAsset(k)));
  }

  whenLoaded(key: string, onReady: () => void): void {
    if (this.loaded.has(key)) {
      onReady();
      return;
    }
    if (this.failedKeys.has(key)) return;
    void this.loadAsset(key).then((gltf) => {
      if (gltf) onReady();
    });
  }

  async preloadKeys(keys: string[]): Promise<void> {
    await Promise.allSettled(keys.map((k) => this.loadAsset(k)));
  }

  async loadAsset(key: string): Promise<GLTF | null> {
    if (this.loaded.has(key)) return this.loaded.get(key)!;
    if (this.failedKeys.has(key)) return null;
    const spec = ASSET_MANIFEST[key];
    if (!spec) return null;

    const existingPromise = this.inFlight.get(key);
    if (existingPromise) return existingPromise;

    const promise = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        spec.url,
        (gltf) => {
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const height = Math.max(0.01, box.max.y - box.min.y);
          const normalizeScale = spec.targetHeight ? spec.targetHeight / height : 1;
          this.unitScales.set(key, normalizeScale);

          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              if (mesh.geometry) {
                mesh.geometry.userData.shared = true;
              }
              if (mesh.material) {
                const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                for (const m of mats) {
                  m.userData.shared = true;
                  harmonizeMaterial(m);
                }
              }
            }
          });

          this.loaded.set(key, gltf);
          this.inFlight.delete(key);
          resolve(gltf);
        },
        undefined,
        () => {
          this.failedKeys.add(key);
          this.inFlight.delete(key);
          resolve(null);
        }
      );
    });

    this.inFlight.set(key, promise);
    return promise;
  }

  /** Synchronously clone a preloaded asset, or return null if not yet cached. */
  cloneSync(key: string, options: CloneAssetOptions = {}): THREE.Group | null {
    const gltf = this.loaded.get(key);
    if (!gltf) return null;

    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(gltf.scene);
    const norm = this.unitScales.get(key) ?? 1;
    const s = norm * (options.scale ?? 1);
    cloned.scale.setScalar(s);

    // Center X/Z and seat cleanly at y = 0
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const center = new THREE.Vector3();
    box.getCenter(center);
    if (Number.isFinite(center.x)) cloned.position.x -= center.x;
    if (Number.isFinite(center.z)) cloned.position.z -= center.z;
    if (Number.isFinite(box.min.y)) cloned.position.y -= box.min.y;

    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = options.castShadow ?? false;
        mesh.receiveShadow = options.receiveShadow ?? true;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }
        if (options.colorOverride !== undefined || options.emissiveHint !== undefined) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) =>
              harmonizeMaterial(m.clone(), {
                colorOverride: options.colorOverride,
                emissiveHint: options.emissiveHint,
                emissiveIntensity: options.emissiveIntensity,
              })
            );
          } else if (mesh.material) {
            mesh.material = harmonizeMaterial(mesh.material.clone(), {
              colorOverride: options.colorOverride,
              emissiveHint: options.emissiveHint,
              emissiveIntensity: options.emissiveIntensity,
            });
          }
        }
      }
    });

    root.add(cloned);
    return root;
  }

  /** Get animation clips for a loaded asset. */
  getClips(key: string): THREE.AnimationClip[] {
    return this.loaded.get(key)?.animations ?? [];
  }

  registerMixer(mixer: THREE.AnimationMixer): void {
    this.mixers.add(mixer);
  }

  unregisterMixer(mixer: THREE.AnimationMixer): void {
    mixer.stopAllAction();
    this.mixers.delete(mixer);
  }

  updateMixers(dt: number): void {
    for (const m of this.mixers) {
      m.update(dt);
    }
  }

  /** Build an InstancedMesh from the first mesh of a loaded GLB asset for repeated props. */
  createInstancedBatch(
    key: string,
    transforms: Array<{ x: number; y?: number; z: number; rotY?: number; scale?: number }>,
    parent: THREE.Object3D
  ): THREE.InstancedMesh | null {
    const gltf = this.loaded.get(key);
    if (!gltf || transforms.length === 0) return null;

    let firstMesh: THREE.Mesh | null = null;
    gltf.scene.traverse((obj) => {
      if (!firstMesh && (obj as THREE.Mesh).isMesh) {
        firstMesh = obj as THREE.Mesh;
      }
    });
    if (!firstMesh) return null;

    const m = firstMesh as THREE.Mesh;
    const norm = this.unitScales.get(key) ?? 1;
    const inst = new THREE.InstancedMesh(m.geometry, m.material, transforms.length);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      dummy.position.set(t.x, t.y ?? 0, t.z);
      dummy.rotation.set(0, t.rotY ?? 0, 0);
      dummy.scale.setScalar(norm * (t.scale ?? 1));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
    return inst;
  }

  disposeAll(): void {
    for (const m of this.mixers) {
      m.stopAllAction();
    }
    this.mixers.clear();
    for (const gltf of this.loaded.values()) {
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) mat.dispose();
        }
      });
    }
    this.loaded.clear();
    this.inFlight.clear();
    this.unitScales.clear();
  }
}
