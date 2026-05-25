import * as THREE from 'three';
import { toonMaterial } from './toon.js';
import { bakeMerged, collectMeshes } from './meshUtils.js';

// --- Prop builders --------------------------------------------------------

// Faceted low-poly rock (flat-shaded icosahedron, jittered for irregularity).
function buildRock(mat, size) {
  const geom = new THREE.IcosahedronGeometry(size, 0);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) * (0.8 + Math.random() * 0.4),
      pos.getY(i) * (0.7 + Math.random() * 0.4),
      pos.getZ(i) * (0.8 + Math.random() * 0.4)
    );
  }
  geom.computeVertexNormals();
  const rock = new THREE.Mesh(geom, mat);
  rock.position.y = size * 0.35;
  rock.rotation.set(Math.random(), Math.random() * Math.PI * 2, Math.random());
  return rock;
}

// Bare dead tree: tapered trunk + a few angled branches.
function buildDeadTree(trunkMat) {
  const tree = new THREE.Group();
  const h = 4 + Math.random() * 2.5;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.4, h, 7),
    trunkMat
  );
  trunk.position.y = h / 2;
  // a slight lean
  trunk.rotation.z = (Math.random() - 0.5) * 0.2;
  tree.add(trunk);
  const branches = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < branches; i++) {
    const bl = 0.8 + Math.random() * 1.4;
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.12, bl, 5),
      trunkMat
    );
    const a = Math.random() * Math.PI * 2;
    const y = h * (0.5 + Math.random() * 0.45);
    branch.position.set(Math.cos(a) * 0.2, y, Math.sin(a) * 0.2);
    branch.rotation.set(Math.PI / 2.6, a, Math.random() * 0.4);
    tree.add(branch);
  }
  return tree;
}

// Leaning gravestone slab on a base.
function buildGravestone(stoneMat) {
  const grave = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.16), stoneMat);
  slab.position.y = 0.6;
  // round the top with a half-cylinder cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 0.16, 12, 1, false, 0, Math.PI),
    stoneMat
  );
  cap.rotation.z = -Math.PI / 2;
  cap.rotation.x = Math.PI / 2;
  cap.position.set(0, 1.1, 0);
  grave.add(slab, cap);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.4), stoneMat);
  base.position.y = 0.09;
  grave.add(base);
  grave.rotation.z = (Math.random() - 0.5) * 0.28; // weathered lean
  grave.rotation.y = Math.random() * Math.PI;
  return grave;
}

// Small clump of dry grass blades.
function buildGrassTuft(grassMat) {
  const tuft = new THREE.Group();
  const blades = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < blades; i++) {
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.03, 0.32 + Math.random() * 0.18, 4),
      grassMat
    );
    blade.position.set((Math.random() - 0.5) * 0.18, 0.18, (Math.random() - 0.5) * 0.18);
    blade.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
    tuft.add(blade);
  }
  return tuft;
}

// Broken ruined wall segment (jagged top via stacked boxes).
function buildRuinWall(stoneMat) {
  const wall = new THREE.Group();
  const segments = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < segments; i++) {
    const h = 1.4 + Math.random() * 1.8;
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.7), stoneMat);
    block.position.set(i * 0.92, h / 2, (Math.random() - 0.5) * 0.1);
    wall.add(block);
  }
  return wall;
}

export function createScene() {
  const scene = new THREE.Scene();

  const skyColor = new THREE.Color(0x6a7682);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, 22, 75);

  const hemi = new THREE.HemisphereLight(0xa8b8cc, 0x2a2418, 0.7);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd9a8, 0.65);
  sun.position.set(-12, 20, 8);
  scene.add(sun);

  // Cool rim fill from the opposite side adds form to the rounded models.
  const rim = new THREE.DirectionalLight(0x4a5a78, 0.3);
  rim.position.set(14, 10, -10);
  scene.add(rim);

  const ambient = new THREE.AmbientLight(0x404048, 0.3);
  scene.add(ambient);

  // --- Ground: displaced plane with mottled vertex colours --------------
  const groundGeom = new THREE.PlaneGeometry(220, 220, 48, 48);
  const gpos = groundGeom.attributes.position;
  const gcol = new Float32Array(gpos.count * 3);
  const cDark = new THREE.Color(0x2c3422);
  const cLight = new THREE.Color(0x434e32);
  for (let i = 0; i < gpos.count; i++) {
    gpos.setZ(i, gpos.getZ(i) + (Math.random() - 0.5) * 0.35);
    const c = cDark.clone().lerp(cLight, Math.random());
    gcol[i * 3] = c.r;
    gcol[i * 3 + 1] = c.g;
    gcol[i * 3 + 2] = c.b;
  }
  groundGeom.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  groundGeom.computeVertexNormals();
  const groundMat = toonMaterial(0xffffff, { vertexColors: true });
  const ground = new THREE.Mesh(groundGeom, groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // --- Shared prop materials --------------------------------------------
  const crateMat = toonMaterial(0x5a4a36);
  const trunkMat = toonMaterial(0x352519, { flatShading: true });
  const rockMat = toonMaterial(0x6b6b66, { flatShading: true });
  const stoneMat = toonMaterial(0x807a72, { flatShading: true });
  const grassMat = toonMaterial(0x5c6b3a);

  // All static props are built into this throwaway root, then baked into a
  // SINGLE merged, vertex-coloured mesh — hundreds of little meshes collapse to
  // one draw call. (Props never move, so merging costs nothing at runtime.)
  const propRoot = new THREE.Group();

  const placeAtRing = (obj, minR, maxR, angleJitter = 0.4) => {
    const angle = Math.random() * Math.PI * 2;
    const radius = minR + Math.random() * (maxR - minR);
    obj.position.x = Math.cos(angle + (Math.random() - 0.5) * angleJitter) * radius;
    obj.position.z = Math.sin(angle + (Math.random() - 0.5) * angleJitter) * radius;
    propRoot.add(obj);
    return obj;
  };

  // Mid-ring clutter: trees, gravestones, crates, big rocks.
  for (let i = 0; i < 22; i++) {
    const r = Math.random();
    let obj;
    if (r < 0.3) {
      obj = buildDeadTree(trunkMat);
    } else if (r < 0.55) {
      obj = buildGravestone(stoneMat);
    } else if (r < 0.75) {
      obj = buildRock(rockMat, 0.8 + Math.random() * 1.2);
    } else {
      obj = new THREE.Mesh(
        new THREE.BoxGeometry(1.2 + Math.random() * 0.6, 1.2, 1.2),
        crateMat
      );
      obj.position.y = 0.6;
      obj.rotation.y = Math.random() * Math.PI;
    }
    placeAtRing(obj, 16, 40);
  }

  // Distant ruined walls for skyline interest.
  for (let i = 0; i < 4; i++) {
    const wall = buildRuinWall(stoneMat);
    wall.rotation.y = Math.random() * Math.PI;
    placeAtRing(wall, 34, 48, 0.1);
  }

  // Scattered small rocks + grass tufts across the field (incl. near play area).
  for (let i = 0; i < 26; i++) {
    placeAtRing(buildRock(rockMat, 0.18 + Math.random() * 0.3), 6, 44, 1.5);
  }
  for (let i = 0; i < 30; i++) {
    placeAtRing(buildGrassTuft(grassMat), 5, 46, 1.5);
  }

  const propGeo = bakeMerged(collectMeshes(propRoot), propRoot);
  const props = new THREE.Mesh(
    propGeo,
    toonMaterial(0xffffff, { vertexColors: true, flatShading: true })
  );
  scene.add(props);
  // Tagged so the Nature-asset map (if it loads) can swap these out.
  scene.userData.proceduralProps = props;

  // Throwaway part materials — colours are baked into the merged mesh now.
  for (const m of [crateMat, trunkMat, rockMat, stoneMat, grassMat]) m.dispose();

  return scene;
}
