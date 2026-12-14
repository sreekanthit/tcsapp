/**
 * Exports the current 3D wardrobe as a real .glb file (binary glTF).
 * The file opens in Blender, Windows 3D Viewer, or any glTF viewer, and can be
 * re-loaded into this app with "Load GLB". Mesh names keep the EXT_/INT_/HDL_
 * prefixes so laminates can still be swapped on the exported model.
 */
import * as THREE from 'three';
import { saveFile } from '../utils/download';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export async function exportGlb(root: THREE.Object3D, fileName: string): Promise<void> {
  // Work on a copy without the invisible click-targets.
  const copy = root.clone(true);
  const remove: THREE.Object3D[] = [];
  copy.traverse((o) => {
    if (o.name.startsWith('HIT_') || (o as THREE.Object3D & { isLine2?: boolean }).isLine2 || o.type === 'Line2') remove.push(o);
  });
  remove.forEach((o) => o.parent?.remove(o));

  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(copy, { binary: true, onlyVisible: true });
  const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
  await saveFile(fileName.endsWith('.glb') ? fileName : `${fileName}.glb`, blob);
}
