import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE, disposeObject3D } from '../data/artDirection';
import { DETAILED_MODELS, PICKUP_MODEL_KEYS } from '../data/detailedModels';

interface CachedModelEntry {
  scene: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
  maxDim: number;
}

/**
 * Manages the 224 detailed GLB models from Detailed-Models.zip:
 * - Lazy cached GLTFLoader with vertex-color preservation and shared GPU buffers
 * - Synchronized bounding-box normalized cloning for 3D world pickups, weapons & modals
 * - Single shared 128x128 offscreen WebGLRenderer for generating UI PNG thumbnails on demand
 */
export class DetailedModelManager {
  private static instance: DetailedModelManager | null = null;

  private enabled = true;
  private loader: GLTFLoader | null = null;
  private cache = new Map<string, CachedModelEntry>();
  private inFlight = new Map<string, Promise<CachedModelEntry | null>>();
  private failed = new Set<string>();
  private listeners = new Map<string, Set<() => void>>();

  private thumbCache = new Map<string, string>();
  private thumbInFlight = new Map<string, Promise<string | null>>();
  private thumbQueue: Promise<unknown> = Promise.resolve();
  private thumbRenderer: THREE.WebGLRenderer | null = null;
  private thumbScene: THREE.Scene | null = null;
  private thumbCamera: THREE.PerspectiveCamera | null = null;
  private thumbDisabled = false;

  static getInstance(): DetailedModelManager {
    if (!DetailedModelManager.instance) {
      DetailedModelManager.instance = new DetailedModelManager();
    }
    return DetailedModelManager.instance;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(val: boolean): void {
    this.enabled = Boolean(val);
  }

  hasModel(key: string): boolean {
    return Boolean(DETAILED_MODELS[key]);
  }

  private getLoader(): GLTFLoader {
    if (!this.loader) {
      this.loader = new GLTFLoader();
    }
    return this.loader;
  }

  async preloadPickups(): Promise<void> {
    if (typeof window === 'undefined') return;
    await Promise.allSettled(PICKUP_MODEL_KEYS.map((k) => this.loadModel(k)));
  }

  whenLoaded(key: string, cb: () => void): void {
    if (!DETAILED_MODELS[key] || typeof window === 'undefined') return;
    if (this.cache.has(key)) {
      cb();
      return;
    }
    if (this.failed.has(key)) return;
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(cb);
    void this.loadModel(key);
  }

  async loadModel(key: string): Promise<THREE.Group | null> {
    const entry = await this.loadEntry(key);
    return entry ? entry.scene : null;
  }

  private async loadEntry(key: string): Promise<CachedModelEntry | null> {
    if (this.cache.has(key)) return this.cache.get(key)!;
    if (this.failed.has(key)) return null;
    const spec = DETAILED_MODELS[key];
    if (!spec || typeof window === 'undefined') return null;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const p = new Promise<CachedModelEntry | null>((resolve) => {
      this.getLoader().load(
        spec.url,
        (gltf) => {
          const scene = gltf.scene;
          scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            const hasVCols = Boolean(mesh.geometry?.attributes?.color);
            if (mesh.geometry) {
              mesh.geometry.userData.shared = true;
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              m.userData.shared = true;
              if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
                if (hasVCols) m.vertexColors = true;
                m.roughness = Math.max(0.5, Math.min(0.86, m.roughness || 0.72));
                m.metalness = Math.min(0.25, m.metalness ?? 0.05);
                m.needsUpdate = true;
              } else if (hasVCols) {
                (m as THREE.Material & { vertexColors?: boolean }).vertexColors = true;
                m.needsUpdate = true;
              }
            }
          });

          scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(scene);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(0.01, size.x, size.y, size.z);
          const entry: CachedModelEntry = {
            scene,
            size,
            center,
            minY: Number.isFinite(box.min.y) ? box.min.y : 0,
            maxDim,
          };

          this.cache.set(key, entry);
          this.inFlight.delete(key);
          const cbs = this.listeners.get(key);
          if (cbs) {
            this.listeners.delete(key);
            for (const cb of cbs) {
              try {
                cb();
              } catch {
                // ignore callback error on disposed scene object
              }
            }
          }
          resolve(entry);
        },
        undefined,
        () => {
          this.failed.add(key);
          this.inFlight.delete(key);
          this.listeners.delete(key);
          resolve(null);
        }
      );
    });

    this.inFlight.set(key, p);
    return p;
  }

  /**
   * Synchronously clones a preloaded detailed model normalized so its largest
   * dimension equals `targetSize`, centered on X/Z and resting on y = 0.
   */
  cloneNormalizedSync(key: string, targetSize = 1): THREE.Group | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const cloned = entry.scene.clone(true);
    const scale = targetSize / entry.maxDim;
    cloned.scale.setScalar(scale);
    cloned.position.set(
      -entry.center.x * scale,
      -entry.minY * scale,
      -entry.center.z * scale
    );
    wrapper.add(cloned);
    return wrapper;
  }

  getCachedThumbnail(key: string): string | null {
    return this.thumbCache.get(key) ?? null;
  }

  private ensureThumbPipeline(): boolean {
    if (this.thumbDisabled || typeof document === 'undefined' || typeof window === 'undefined') {
      return false;
    }
    if (this.thumbRenderer && this.thumbScene && this.thumbCamera) return true;
    try {
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(128, 128, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const hemi = new THREE.HemisphereLight(0xfff6e3, 0x2d4459, 1.75);
      const keyLight = new THREE.DirectionalLight(0xfff0cc, 1.9);
      keyLight.position.set(2.8, 4.4, 3.4);
      const rimLight = new THREE.DirectionalLight(0x70d6ff, 0.85);
      rimLight.position.set(-2.8, 2.2, -2.6);
      scene.add(hemi, keyLight, rimLight);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);

      this.thumbRenderer = renderer;
      this.thumbScene = scene;
      this.thumbCamera = camera;
      return true;
    } catch {
      this.thumbDisabled = true;
      return false;
    }
  }

  requestThumbnail(key: string): Promise<string | null> {
    if (!DETAILED_MODELS[key] || typeof window === 'undefined') return Promise.resolve(null);
    const cached = this.thumbCache.get(key);
    if (cached) return Promise.resolve(cached);
    if (this.failed.has(key) || this.thumbDisabled) return Promise.resolve(null);

    const existing = this.thumbInFlight.get(key);
    if (existing) return existing;

    const job = (async () => {
      const entry = await this.loadEntry(key);
      if (!entry) return null;

      return await new Promise<string | null>((resolve) => {
        this.thumbQueue = this.thumbQueue
          .then(() => {
            if (this.thumbCache.has(key)) {
              resolve(this.thumbCache.get(key)!);
              return;
            }
            if (!this.ensureThumbPipeline() || !this.thumbRenderer || !this.thumbScene || !this.thumbCamera) {
              resolve(null);
              return;
            }
            const cloned = this.cloneNormalizedSync(key, 1.0);
            if (!cloned) {
              resolve(null);
              return;
            }

            const holder = new THREE.Group();
            holder.add(cloned);
            this.thumbScene.add(holder);

            try {
              const box = new THREE.Box3().setFromObject(cloned);
              const sphere = new THREE.Sphere();
              box.getBoundingSphere(sphere);
              const radius = Math.max(0.28, sphere.radius);
              const halfFovRad = THREE.MathUtils.degToRad(this.thumbCamera.fov * 0.5);
              const dist = (radius / Math.sin(halfFovRad)) * 1.18;
              const dir = new THREE.Vector3(0.68, 0.52, 0.86).normalize();
              this.thumbCamera.position.copy(sphere.center).addScaledVector(dir, dist);
              this.thumbCamera.lookAt(sphere.center);
              this.thumbCamera.updateProjectionMatrix();

              this.thumbRenderer.clear(true, true, true);
              this.thumbRenderer.render(this.thumbScene, this.thumbCamera);
              const dataUrl = this.thumbRenderer.domElement.toDataURL('image/png');
              this.thumbCache.set(key, dataUrl);
              resolve(dataUrl);
            } catch {
              resolve(null);
            } finally {
              this.thumbScene.remove(holder);
              disposeObject3D(holder, false);
            }
          })
          .catch(() => resolve(null));
      });
    })().finally(() => {
      this.thumbInFlight.delete(key);
    });

    this.thumbInFlight.set(key, job);
    return job;
  }

  /**
   * Swaps all `img[data-model-key]` elements within `root` between detailed GLB
   * 3D-rendered thumbnails (when enabled) and their classic `dataset.classicSrc` icons.
   */
  hydrateDetailedModelImages(root: ParentNode): void {
    if (typeof document === 'undefined') return;
    const imgs = root.querySelectorAll<HTMLImageElement>('img[data-model-key]');
    for (const img of imgs) {
      const key = img.dataset.modelKey;
      if (!key) continue;
      if (img.dataset.classicSrc === undefined) {
        img.dataset.classicSrc = img.getAttribute('src') ?? '';
      }

      if (!this.enabled || !DETAILED_MODELS[key]) {
        const classic = img.dataset.classicSrc;
        if (classic && img.getAttribute('src') !== classic) {
          img.setAttribute('src', classic);
        } else if (!classic) {
          img.removeAttribute('src');
        }
        img.classList.remove('has-detailed-thumb');
        continue;
      }

      const cached = this.thumbCache.get(key);
      if (cached) {
        if (img.src !== cached) img.src = cached;
        img.classList.add('has-detailed-thumb');
        continue;
      }

      void this.requestThumbnail(key).then((url) => {
        if (!url || !img.isConnected || !this.enabled || img.dataset.modelKey !== key) return;
        img.src = url;
        img.classList.add('has-detailed-thumb');
      });
    }
  }

  /**
   * Mounts a lightweight interactive drag-to-spin 3D turntable stage for a single
   * detailed model key and returns a cleanup/disposal callback.
   */
  mountDetailedModelStage(host: HTMLElement, key: string): () => void {
    if (typeof window === 'undefined' || !DETAILED_MODELS[key]) {
      return () => undefined;
    }

    let cleaned = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    const scene = new THREE.Scene();
    const pedestalGroup = new THREE.Group();
    const modelGroup = new THREE.Group();

    const loadingBadge = document.createElement('div');
    loadingBadge.style.cssText =
      'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#b6c7d9;font-size:12px;font-weight:700;pointer-events:none;';
    loadingBadge.textContent = 'Loading 3D model...';
    host.appendChild(loadingBadge);

    let onPtrDown: ((e: PointerEvent) => void) | null = null;
    let onPtrMove: ((e: PointerEvent) => void) | null = null;
    let onPtrUp: (() => void) | null = null;

    try {
      const w = Math.max(200, host.clientWidth || 360);
      const h = Math.max(180, host.clientHeight || 220);

      const camera = new THREE.PerspectiveCamera(34, w / h, 0.08, 40);
      camera.position.set(1.55, 1.38, 2.15);
      camera.lookAt(0, 0.55, 0);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      host.appendChild(renderer.domElement);

      const hemi = new THREE.HemisphereLight(0xfff5df, 0x294462, 1.65);
      const keyLight = new THREE.DirectionalLight(0xfff0cc, 1.85);
      keyLight.position.set(2.6, 4.2, 3.2);
      const rim = new THREE.DirectionalLight(0x70d6ff, 0.85);
      rim.position.set(-2.6, 2.4, -2.5);
      scene.add(hemi, keyLight, rim);

      const baseDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.82, 0.94, 0.14, 28),
        new THREE.MeshStandardMaterial({ color: PALETTE.LIMESTONE, roughness: 0.78 })
      );
      baseDisc.position.y = -0.07;
      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.84, 0.032, 8, 32),
        new THREE.MeshStandardMaterial({ color: PALETTE.EURO_GOLD, roughness: 0.35, metalness: 0.65 })
      );
      trimRing.rotation.x = Math.PI / 2;
      pedestalGroup.add(baseDisc, trimRing);
      scene.add(pedestalGroup, modelGroup);

      const attachLoaded = () => {
        if (cleaned) return;
        const cloned = this.cloneNormalizedSync(key, 1.25);
        if (!cloned) return;
        modelGroup.clear();
        cloned.position.y = 0.02;
        modelGroup.add(cloned);
        loadingBadge.remove();
      };

      const immediate = this.cloneNormalizedSync(key, 1.25);
      if (immediate) {
        immediate.position.y = 0.02;
        modelGroup.add(immediate);
        loadingBadge.remove();
      } else {
        void this.loadModel(key).then((g) => {
          if (g && !cleaned) attachLoaded();
          else if (!cleaned) loadingBadge.textContent = '3D model unavailable';
        });
      }

      let dragging = false;
      let lastX = 0;
      let idleTime = 0;
      let yaw = 0.45;
      let lastTs = performance.now();

      onPtrDown = (e: PointerEvent) => {
        dragging = true;
        idleTime = 0;
        lastX = e.clientX;
        host.style.cursor = 'grabbing';
        try {
          host.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      onPtrMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        yaw += dx * 0.015;
      };
      onPtrUp = () => {
        dragging = false;
        host.style.cursor = 'grab';
      };

      host.addEventListener('pointerdown', onPtrDown);
      host.addEventListener('pointermove', onPtrMove);
      host.addEventListener('pointerup', onPtrUp);
      host.addEventListener('pointercancel', onPtrUp);

      const animate = (now: number) => {
        if (cleaned || !renderer) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        if (!dragging) {
          idleTime += dt;
          if (idleTime > 0.35) yaw += dt * 0.9;
        }
        modelGroup.rotation.y = yaw;
        pedestalGroup.rotation.y += dt * 0.35;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);
    } catch {
      loadingBadge.textContent = '3D preview unavailable on this device.';
    }

    return () => {
      if (cleaned) return;
      cleaned = true;
      cancelAnimationFrame(rafId);
      if (onPtrDown) host.removeEventListener('pointerdown', onPtrDown);
      if (onPtrMove) host.removeEventListener('pointermove', onPtrMove);
      if (onPtrUp) {
        host.removeEventListener('pointerup', onPtrUp);
        host.removeEventListener('pointercancel', onPtrUp);
      }
      loadingBadge.remove();
      disposeObject3D(pedestalGroup, true);
      disposeObject3D(modelGroup, false);
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
        renderer = null;
      }
    };
  }
}

export function hydrateDetailedModelImages(root: ParentNode): void {
  DetailedModelManager.getInstance().hydrateDetailedModelImages(root);
}
