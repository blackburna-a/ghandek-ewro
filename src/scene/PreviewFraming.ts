import * as THREE from 'three';
import type { CharacterVisualHandle, EquipSlot } from '../types';

// Measure the rotating body only, excluding floor effects, mounts and aim markers.
export function fitCharacterPreview(
  camera: THREE.PerspectiveCamera,
  body: THREE.Group,
  slot?: EquipSlot
): void {
  body.updateWorldMatrix(true, true);
  let bottom = 0;
  let top = 0;
  let radiusSq = 0;
  const point = new THREE.Vector3();
  body.traverseVisible((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      bottom = Math.min(bottom, point.y);
      top = Math.max(top, point.y);
      radiusSq = Math.max(radiusSq, point.x ** 2 + point.z ** 2);
    }
  });

  // Preserve the shop's intentional close-ups, including the full crown of tall hats.
  const height = top - bottom;
  if (slot === 'hat' || slot === 'glasses') bottom = top - height * 0.53;
  if (slot === 'footwear') top = bottom + height * 0.45;
  if (slot === 'backpack' || slot === 'jewelry') {
    bottom += height * 0.24;
    top -= height * 0.15;
  }

  // Fit a cylinder enclosing every yaw. Leave a margin for the feet and head.
  const half = (top - bottom) / 2;
  const center = bottom + half;
  const radius = Math.sqrt(radiusSq);
  const pitch = 0.14;
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.89;
  const tanX = tanY * camera.aspect;
  const distance = Math.max(
    half * cos / tanY + radius * cos + Math.abs(half * sin - radius * sin / tanY),
    radius * Math.hypot(cos, 1 / tanX) + half * sin
  );
  camera.position.set(0, center + distance * sin, distance * cos);
  camera.lookAt(0, center, 0);
}

// CSS owns the layout. Update the drawing buffer in the render loop, outside resize callbacks.
export function createPreviewResize(host: HTMLElement, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });
  let width = 0;
  let height = 0;
  return (): boolean => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h || (width === w && height === h)) return false;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  };
}

export function createPreviewFraming(
  host: HTMLElement,
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  slot?: EquipSlot
): (visual: CharacterVisualHandle) => void {
  const resize = createPreviewResize(host, renderer, camera);
  let body: THREE.Group | undefined;
  let attachment: THREE.Object3D | undefined;
  return (visual) => {
    // A detailed attachment may replace the placeholder after the first frame.
    const current = visual.weaponSocket?.children[0];
    if (!resize() && body === visual.bodyGroup && attachment === current) return;
    body = visual.bodyGroup;
    attachment = current;
    fitCharacterPreview(camera, body, slot);
  };
}
