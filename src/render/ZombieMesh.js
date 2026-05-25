import * as THREE from 'three';
import { toonMaterial, addOutline } from './toon.js';
import { bakeMerged, collectMeshes } from './meshUtils.js';

const ZOMBIE_OUTLINE = 0.02;

// Rotting-flesh skin tones + tattered-clothing palette.
const SKIN_COLORS = [0x6f7e58, 0x768256, 0x66744a, 0x808a64, 0x5e6e46];
const SHIRT_COLORS = [0x2a2820, 0x32302a, 0x241f1a, 0x3a342c, 0x222630];
const PANTS_COLORS = [0x1a1a1f, 0x222026, 0x1e1c18, 0x26221c];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function capsule(r, len, mat, radial = 7, cap = 3) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, cap, radial), mat);
}

// Per-zombie vertex-colour toon material. Colour starts white (identity) so the
// baked per-vertex colours show through; the ignite tint in Effects multiplies
// this `.color`, isolated to one zombie because each merged mesh owns its mat.
function bodyMat() {
  return toonMaterial(0xffffff, { vertexColors: true });
}

// --- Part builders (coloured; merged away after construction) -------------

function buildClaw(mat) {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.05), mat);
  hand.add(palm);
  for (let i = 0; i < 3; i++) {
    const finger = capsule(0.018, 0.07, mat, 5, 2);
    finger.position.set(-0.035 + i * 0.035, -0.10, -0.01);
    finger.rotation.x = -0.5;
    hand.add(finger);
  }
  const thumb = capsule(0.018, 0.05, mat, 5, 2);
  thumb.position.set(0.055, -0.03, 0);
  thumb.rotation.z = 0.7;
  hand.add(thumb);
  return hand;
}

// Arm parts under a pivot at the origin (joint at 0,0,0). After merging with
// the pivot as root, the resulting single mesh rotates about the shoulder.
function buildArmPivot(matSkin) {
  const pivot = new THREE.Group();
  const upper = capsule(0.075, 0.26, matSkin);
  upper.position.y = -0.16;
  pivot.add(upper);

  const foreGroup = new THREE.Group();
  foreGroup.position.y = -0.30;
  foreGroup.rotation.x = 0.55;
  pivot.add(foreGroup);
  const fore = capsule(0.06, 0.24, matSkin);
  fore.position.y = -0.16;
  foreGroup.add(fore);
  const claw = buildClaw(matSkin);
  claw.position.y = -0.32;
  foreGroup.add(claw);
  return pivot;
}

function buildLegPivot(matPants, matSkin) {
  const pivot = new THREE.Group();
  const thigh = capsule(0.105, 0.30, matPants);
  thigh.position.y = -0.20;
  pivot.add(thigh);
  const shin = capsule(0.085, 0.30, matPants);
  shin.position.y = -0.52;
  pivot.add(shin);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.26), matSkin);
  foot.position.set(0, -0.70, -0.06);
  pivot.add(foot);
  return pivot;
}

// Merge a limb pivot's parts into one mesh that rotates about its joint.
function mergeLimb(pivot, position) {
  const geo = bakeMerged(collectMeshes(pivot), pivot);
  const mesh = new THREE.Mesh(geo, bodyMat());
  mesh.position.copy(position);
  mesh.userData.bodyPart = 'limb';
  return mesh;
}

export function createZombieMesh() {
  const group = new THREE.Group();
  const skinMat = toonMaterial(pick(SKIN_COLORS));
  const shirtMat = toonMaterial(pick(SHIRT_COLORS));
  const pantsMat = toonMaterial(pick(PANTS_COLORS));
  const darkMat = toonMaterial(0x0a0806);

  // --- Static torso/head assembly (merged into one mesh) ----------------
  const bodyRoot = new THREE.Group();

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.26), pantsMat);
  pelvis.position.y = 0.86;
  bodyRoot.add(pelvis);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.92, 0);
  torsoGroup.rotation.x = 0.20;
  bodyRoot.add(torsoGroup);

  const torso = capsule(0.25, 0.42, shirtMat, 9, 4);
  torso.position.y = 0.32;
  torso.scale.set(1.05, 1, 0.78);
  torsoGroup.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
  belly.position.set(0.02, 0.16, -0.16);
  belly.scale.set(1, 0.8, 0.5);
  torsoGroup.add(belly);

  for (const sx of [-0.27, 0.27]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), shirtMat);
    sh.position.set(sx, 0.5, 0);
    torsoGroup.add(sh);
  }

  const neck = capsule(0.06, 0.08, skinMat, 7, 2);
  neck.position.set(0, 0.56, 0.02);
  torsoGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skinMat);
  head.position.set(0, 1.62, 0.04);
  head.scale.set(0.92, 1.05, 1.0);
  bodyRoot.add(head);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.06), skinMat);
  brow.position.set(0, 1.68, -0.13);
  bodyRoot.add(brow);

  for (const ex of [-0.07, 0.07]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), darkMat);
    socket.position.set(ex, 1.63, -0.13);
    socket.scale.set(1, 1, 0.6);
    bodyRoot.add(socket);
  }

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), darkMat);
  mouth.position.set(0, 1.53, -0.12);
  bodyRoot.add(mouth);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.14), skinMat);
  jaw.position.set(0, 1.49, -0.06);
  bodyRoot.add(jaw);

  const bodyGeo = bakeMerged(collectMeshes(bodyRoot), bodyRoot);
  const body = new THREE.Mesh(bodyGeo, bodyMat());
  body.userData.bodyPart = 'body';
  addOutline(body, ZOMBIE_OUTLINE);
  group.add(body);
  group.userData.head = body;

  // Glowing eyes — kept as separate unlit meshes so they read as glowing.
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a08 });
  for (const ex of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), eyeMat);
    eye.position.set(ex, 1.63, -0.15);
    group.add(eye);
  }

  // --- Arms + legs (each merged into one mesh, rotating at its joint) ----
  const leftArm = mergeLimb(buildArmPivot(skinMat), new THREE.Vector3(-0.30, 1.34, 0));
  leftArm.rotation.x = -1.0;
  group.add(leftArm);
  group.userData.leftArm = leftArm;

  const rightArm = mergeLimb(buildArmPivot(skinMat), new THREE.Vector3(0.30, 1.34, 0));
  rightArm.rotation.x = -1.0;
  group.add(rightArm);
  group.userData.rightArm = rightArm;

  const leftLeg = mergeLimb(buildLegPivot(pantsMat, skinMat), new THREE.Vector3(-0.13, 0.78, 0));
  group.add(leftLeg);
  group.userData.leftLeg = leftLeg;

  const rightLeg = mergeLimb(buildLegPivot(pantsMat, skinMat), new THREE.Vector3(0.13, 0.78, 0));
  group.add(rightLeg);
  group.userData.rightLeg = rightLeg;

  // Dispose the throwaway coloured part materials (colours are baked now).
  for (const m of [skinMat, shirtMat, pantsMat, darkMat]) m.dispose();

  // Slight per-zombie size variation.
  group.scale.setScalar(0.92 + Math.random() * 0.16);

  group.traverse((node) => { if (node.isMesh) node.castShadow = false; });
  return group;
}

export function animateZombieWalk(mesh, time, speed) {
  const t = time * speed * 6;
  const swing = 0.4;
  if (mesh.userData.leftLeg) mesh.userData.leftLeg.rotation.x = Math.sin(t) * swing;
  if (mesh.userData.rightLeg) mesh.userData.rightLeg.rotation.x = -Math.sin(t) * swing;
  if (mesh.userData.leftArm) mesh.userData.leftArm.rotation.x = -1.0 + Math.sin(t) * 0.15;
  if (mesh.userData.rightArm) mesh.userData.rightArm.rotation.x = -1.0 - Math.sin(t) * 0.15;
}

export function animateZombieAttack(mesh, time) {
  const t = time * 8;
  const swing = Math.sin(t) * 0.4;
  if (mesh.userData.leftArm) mesh.userData.leftArm.rotation.x = -1.5 + swing;
  if (mesh.userData.rightArm) mesh.userData.rightArm.rotation.x = -1.5 - swing;
}

export function animateZombieDying(mesh, t) {
  mesh.rotation.x = Math.min(Math.PI / 2, t * 4);
  mesh.position.y = -t * 0.3;
}
