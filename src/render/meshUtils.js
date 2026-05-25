import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Collect solid (non-outline) mesh descendants of an object.
export function collectMeshes(obj) {
  const out = [];
  obj.traverse((n) => {
    if (n.isMesh && !n.userData.isOutline) out.push(n);
  });
  return out;
}

// Bake an array of solid-coloured meshes into ONE vertex-coloured geometry,
// expressed in `root`'s local space. This is the key draw-call optimisation:
// dozens of little part-meshes collapse into a single mesh that still keeps
// each part's colour (baked per-vertex). The returned geometry is meant to be
// rendered with a vertex-colour material.
export function bakeMerged(meshes, root) {
  if (!meshes.length) return null;
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geos = [];
  const white = new THREE.Color(0xffffff);
  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    let g = mesh.geometry.clone();
    // Keep only position + normal so every geometry shares one attribute set.
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    g = g.toNonIndexed();
    // Into root space.
    const local = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
    g.applyMatrix4(local);
    // Bake the part's material colour into vertex colours.
    const col = mesh.material && mesh.material.color ? mesh.material.color : white;
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose?.();
  return merged;
}
