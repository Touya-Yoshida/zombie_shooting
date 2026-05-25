import * as THREE from 'three';

// Shared cel-shading helpers for an anime look. MeshToonMaterial samples a tiny
// gradient texture by N·L to produce hard light bands; an inverted-hull outline
// (back-faced geometry pushed out along its normals) draws the ink line.

let _gradient = null;

// A few hard luminance steps → crisp cel banding.
export function toonGradient() {
  if (_gradient) return _gradient;
  const steps = [70, 140, 205, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => {
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradient = tex;
  return tex;
}

// Drop-in replacement for the project's solid Lambert materials.
export function toonMaterial(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    ...opts
  });
}

// Cached outline materials keyed by width+color (most call sites share a width).
const _outlineMats = new Map();
export function outlineMaterial(width = 0.025, color = 0x0a0a12) {
  const key = `${width}_${color}`;
  let m = _outlineMats.get(key);
  if (m) return m;
  m = new THREE.ShaderMaterial({
    uniforms: { outlineWidth: { value: width } },
    vertexShader: `
      uniform float outlineWidth;
      void main() {
        vec3 n = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        mv.xyz += n * outlineWidth;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      void main() { gl_FragColor = vec4(${new THREE.Color(color).toArray().map((c) => c.toFixed(4)).join(', ')}, 1.0); }
    `,
    side: THREE.BackSide
  });
  _outlineMats.set(key, m);
  return m;
}

// Add an ink outline to a mesh by attaching a back-faced copy of its geometry
// (geometry + material are shared, so this is cheap on memory). Skip meshes with
// negative scale (mirrored), additive/transparent glows, or open geometry.
export function addOutline(mesh, width = 0.025, color = 0x0a0a12) {
  if (!mesh || !mesh.geometry) return null;
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial(width, color));
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}
