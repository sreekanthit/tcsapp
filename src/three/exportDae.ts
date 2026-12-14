/**
 * Exports the 3D design as a COLLADA (.dae) file for SketchUp
 * (SketchUp: File → Import → COLLADA). Every visible part is written with its
 * colour, in metres, as it is shown (open doors stay open). Light glows,
 * click targets, outlines and labels are left out.
 *
 * Laminate textures are written as their average colour, so the file stays a
 * single small file; materials keep their names (e.g. "Pastel sage") so they
 * can be swapped for textures in SketchUp.
 */
import * as THREE from 'three';
import { saveFile } from '../utils/download';

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
const id = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60) || 'part';
const f = (n: number) => (Math.abs(n) < 1e-7 ? '0' : Number(n.toFixed(5)).toString());

const avgCache = new WeakMap<object, THREE.Color | null>();
/** Average colour of a texture's image (for laminates). */
function textureAverage(tex: THREE.Texture | null | undefined): THREE.Color | null {
  const img = tex?.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
  if (!img || !img.width || !img.height) return null;
  if (avgCache.has(img)) return avgCache.get(img)!;
  let out: THREE.Color | null = null;
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      gg += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    out = new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
  } catch {
    out = null;
  }
  avgCache.set(img, out);
  return out;
}

function skip(m: THREE.Mesh, mat: THREE.Material): boolean {
  if (m.name.startsWith('HIT_') || m.userData.noEdges) return true;
  if ((mat as THREE.Material & { blending?: THREE.Blending }).blending === THREE.AdditiveBlending) return true;
  if (mat.type === 'MeshBasicMaterial' && mat.transparent && mat.opacity < 0.5) return true;
  if (mat.type === 'LineMaterial' || (m as unknown as { isLineSegments2?: boolean }).isLineSegments2) return true;
  return false;
}

interface MatInfo {
  id: string;
  name: string;
  rgb: [number, number, number];
  alpha: number;
}

export function buildDae(root: THREE.Object3D, title: string): string {
  root.updateWorldMatrix(true, true);
  const mats = new Map<string, MatInfo>();
  const geoms: string[] = [];
  const nodes: string[] = [];
  let n = 0;

  const matFor = (mat: THREE.Material): MatInfo => {
    const m = mat as THREE.MeshStandardMaterial;
    const base = m.color ? m.color.clone() : new THREE.Color('#cccccc');
    const avg = textureAverage(m.map);
    if (avg) base.multiply(avg);
    if (m.emissive && (m.emissiveIntensity ?? 0) > 0.5 && m.emissive.getHex() !== 0) base.lerp(m.emissive, 0.5);
    const s = base.clone().convertLinearToSRGB();
    const rgb: [number, number, number] = [s.r, s.g, s.b];
    const alpha = m.transparent ? Math.max(0.15, m.opacity ?? 1) : 1;
    const name = (mat.name || 'Material').replace(/^(EXT|INT|HDL|KIT|LIGHT|SKETCH)_/, '');
    const key = `${name}|${rgb.map((v) => v.toFixed(3)).join(',')}|${alpha.toFixed(2)}`;
    let info = mats.get(key);
    if (!info) {
      info = { id: `mat${mats.size}`, name, rgb, alpha };
      mats.set(key, info);
    }
    return info;
  };

  const v = new THREE.Vector3();
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || !mat.visible || skip(mesh, mat)) return;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const index = geo.index;
    const triCount = index ? index.count / 3 : pos.count / 3;
    if (!triCount) return;
    const info = matFor(mat);
    const flip = mesh.matrixWorld.determinant() < 0;
    const pts: string[] = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      pts.push(`${f(v.x)} ${f(v.y)} ${f(v.z)}`);
    }
    const idx: number[] = [];
    for (let t = 0; t < triCount; t++) {
      const a = index ? index.getX(t * 3) : t * 3;
      const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      if (flip) idx.push(a, c, b);
      else idx.push(a, b, c);
    }
    // Double-sided planes (walls seen from both sides) get a back face too.
    if (mat.side === THREE.DoubleSide) {
      for (let t = 0; t < triCount; t++) idx.push(idx[t * 3], idx[t * 3 + 2], idx[t * 3 + 1]);
    }
    const g = `g${n}`;
    const label = esc(mesh.name || mesh.parent?.name || `part ${n}`);
    geoms.push(
      `<geometry id="${g}" name="${label}"><mesh>` +
        `<source id="${g}-p"><float_array id="${g}-pa" count="${pos.count * 3}">${pts.join(' ')}</float_array>` +
        `<technique_common><accessor source="#${g}-pa" count="${pos.count}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>` +
        `<vertices id="${g}-v"><input semantic="POSITION" source="#${g}-p"/></vertices>` +
        `<triangles material="m" count="${idx.length / 3}"><input semantic="VERTEX" source="#${g}-v" offset="0"/><p>${idx.join(' ')}</p></triangles>` +
        `</mesh></geometry>`,
    );
    nodes.push(
      `<node id="n${n}" name="${label}"><instance_geometry url="#${g}"><bind_material><technique_common><instance_material symbol="m" target="#${info.id}"/></technique_common></bind_material></instance_geometry></node>`,
    );
    n += 1;
  });

  const now = new Date().toISOString();
  const effects = [...mats.values()]
    .map(
      (m) =>
        `<effect id="${m.id}-fx"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${m.rgb.map(f).join(' ')} 1</color></diffuse>` +
        (m.alpha < 1 ? `<transparent opaque="A_ONE"><color>0 0 0 ${f(m.alpha)}</color></transparent><transparency><float>1</float></transparency>` : '') +
        `</lambert></technique></profile_COMMON></effect>`,
    )
    .join('');
  const materials = [...mats.values()].map((m) => `<material id="${m.id}" name="${esc(id(m.name))}"><instance_effect url="#${m.id}-fx"/></material>`).join('');

  return (
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">` +
    `<asset><contributor><authoring_tool>The Cubik Spaces Designer</authoring_tool></contributor><created>${now}</created><modified>${now}</modified><unit name="meter" meter="1"/><up_axis>Y_UP</up_axis></asset>` +
    `<library_effects>${effects}</library_effects>` +
    `<library_materials>${materials}</library_materials>` +
    `<library_geometries>${geoms.join('')}</library_geometries>` +
    `<library_visual_scenes><visual_scene id="scene" name="${esc(title)}"><node id="design" name="${esc(title)}">${nodes.join('')}</node></visual_scene></library_visual_scenes>` +
    `<scene><instance_visual_scene url="#scene"/></scene>` +
    `</COLLADA>\n`
  );
}

export async function exportDae(root: THREE.Object3D, fileName: string, title = fileName): Promise<void> {
  const xml = buildDae(root, title);
  const blob = new Blob([xml], { type: 'model/vnd.collada+xml' });
  await saveFile(fileName.endsWith('.dae') ? fileName : `${fileName}.dae`, blob);
}
