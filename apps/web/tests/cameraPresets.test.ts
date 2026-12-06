// ─────────────────────────────────────────────────────────────────────────
// cameraPresets.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:camerapresets  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  CAMERA_VIEWS,
  DEFAULT_SCENE_BOUNDS,
  cameraViewFor,
  sceneBoundsFromPoints,
  type SceneBounds,
  type Vec3,
} from "../src/lib/cameraPresets";

let failures = 0;
function test(label: string, fn: () => void): void {
  try {
    fn();
    console.log(`✅ ${label}`);
  } catch (err) {
    failures++;
    console.log(`❌ ${label} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const SMALL: SceneBounds = { min: [-3, 0, -2], max: [3, 4, 2] };
const WIDE: SceneBounds = { min: [-20, 0, -10], max: [20, 8, 12] };

test("Sans projecteur : bornes par défaut", () => {
  assert.deepEqual(sceneBoundsFromPoints([]), DEFAULT_SCENE_BOUNDS);
});

test("Points non finis ignorés : repli sur les bornes par défaut", () => {
  assert.deepEqual(sceneBoundsFromPoints([[NaN, 1, 2]]), DEFAULT_SCENE_BOUNDS);
});

test("Bornes calculées à partir des projecteurs, avec marge, sol à y = 0", () => {
  const b = sceneBoundsFromPoints([[-4, 5, 0], [6, 3, -2]], DEFAULT_SCENE_BOUNDS, 1);
  assert.deepEqual(b.min, [-5, 0, -3]);
  assert.deepEqual(b.max, [7, 6, 1]);
});

test("Les bornes suivent le patch : deux scènes différentes donnent deux positions différentes", () => {
  const a = cameraViewFor("front", SMALL);
  const b = cameraViewFor("front", WIDE);
  assert.notDeepEqual(a.position, b.position);
  assert.notDeepEqual(a.target, b.target);
});

test("La cible est le centre des bornes", () => {
  const v = cameraViewFor("iso", SMALL);
  near(v.target[0], 0); near(v.target[1], 2); near(v.target[2], 0);
});

test("Chaque point de vue garde la cible et s'éloigne de la scène", () => {
  for (const { id } of CAMERA_VIEWS) {
    const v = cameraViewFor(id, WIDE);
    assert.equal(v.id, id);
    const d = dist(v.position, v.target);
    assert.ok(d > 0 && Number.isFinite(d), `${id} : distance invalide`);
  }
});

test("La distance reste dans les bornes d'OrbitControls (4 à 48)", () => {
  const tiny = cameraViewFor("iso", { min: [0, 0, 0], max: [0.1, 0.1, 0.1] });
  const huge = cameraViewFor("iso", { min: [-500, 0, -500], max: [500, 50, 500] });
  near(dist(tiny.position, tiny.target), 4, 1e-6);
  near(dist(huge.position, huge.target), 48, 1e-6);
});

test("FACE : caméra côté salle (z plus grand que la cible), au-dessus du sol", () => {
  const v = cameraViewFor("front", SMALL);
  assert.ok(v.position[2] > v.target[2]);
  assert.ok(v.position[1] > v.target[1]);
  near(v.position[0], v.target[0]);
});

test("DESSUS : caméra nettement au-dessus de la cible", () => {
  const v = cameraViewFor("top", SMALL);
  assert.ok(v.position[1] - v.target[1] > 0.9 * dist(v.position, v.target));
});

test("CÔTÉ : caméra sur l'axe x, à hauteur modérée", () => {
  const v = cameraViewFor("side", SMALL);
  assert.ok(v.position[0] > v.target[0]);
  assert.ok(Math.abs(v.position[2] - v.target[2]) < 1e-9);
  assert.ok(Math.abs(v.position[1] - v.target[1]) < dist(v.position, v.target) / 2);
});

test("ISO : caméra en 3/4 avant, au-dessus de la cible", () => {
  const v = cameraViewFor("iso", SMALL);
  assert.ok(v.position[0] > v.target[0]);
  assert.ok(v.position[2] > v.target[2]);
  assert.ok(v.position[1] > v.target[1]);
});

test("La sphère des bornes tient dans le champ de vision (45°), sans être clampée", () => {
  // SMALL : demi-étendues (3, 2, 2), rayon englobant ≈ 4.12 m, distance attendue ≈ 12.4 m (non bornée)
  const v = cameraViewFor("front", SMALL);
  const radius = Math.hypot(3, 2, 2);
  const d = dist(v.position, v.target);
  assert.ok(d > 4 && d < 48, "distance hors bornes, test non significatif");
  assert.ok(Math.sin((45 * Math.PI) / 360) * d >= radius, "scène coupée par le champ de vision");
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
