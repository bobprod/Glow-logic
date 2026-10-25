// ─────────────────────────────────────────────────────────────────────────
// beamGeometry.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:beam  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { beamFloorHit, beamHalfAngle, beamLength, beamOpacity, headDirection } from "../src/lib/beamGeometry";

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

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("Lyre suspendue à tilt 0 : le faisceau pointe droit vers le bas", () => {
  const d = headDirection(0, 0, -1);
  near(d[0], 0); near(d[1], -1); near(d[2], 0);
});

test("Lyre posée à tilt 0 : le faisceau pointe vers le haut", () => {
  const d = headDirection(1.2, 0, 1);
  near(d[0], 0); near(d[1], 1); near(d[2], 0);
});

test("La direction est toujours normalisée, quels que soient pan et tilt", () => {
  for (const pan of [-4, -1, 0, 0.7, 3]) {
    for (const tilt of [-2.3, -0.5, 0, 0.9, 2.3]) {
      const d = headDirection(pan, tilt, -1);
      near(Math.hypot(d[0], d[1], d[2]), 1);
    }
  }
});

test("Le pan fait tourner le faisceau autour de la verticale sans changer sa hauteur", () => {
  const a = headDirection(0, 0.5, -1);
  const b = headDirection(Math.PI / 2, 0.5, -1);
  near(a[1], b[1]);
  near(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]));
  assert.ok(Math.abs(a[2] - b[2]) > 0.1); // l'azimut a bien changé
});

test("Impact au sol d'un faisceau vertical : sous la source, tache ronde", () => {
  const hit = beamFloorHit([2, 5, -1], [0, -1, 0], 0.2)!;
  near(hit.x, 2); near(hit.z, -1); near(hit.distance, 5);
  near(hit.radius, 5 * Math.tan(0.2));
  near(hit.stretch, 1);
});

test("Impact d'un faisceau incliné à 45° : décalé de la hauteur, tache étirée", () => {
  const s = Math.SQRT1_2;
  const hit = beamFloorHit([0, 4, 0], [0, -s, s], 0.1)!;
  near(hit.z, 4); near(hit.x, 0);
  near(hit.distance, 4 / s);
  near(hit.stretch, 1 / s);
  near(hit.yaw, 0); // le faisceau part vers +z
});

test("Faisceau horizontal, montant ou source au sol : pas d'impact", () => {
  assert.equal(beamFloorHit([0, 5, 0], [1, 0, 0], 0.2), null);
  assert.equal(beamFloorHit([0, 5, 0], [0, 1, 0], 0.2), null);
  assert.equal(beamFloorHit([0, 0, 0], [0, -1, 0], 0.2), null);
  assert.equal(beamFloorHit([0, 5, 0], [0, 0, 0], 0.2), null);
});

test("Faisceau presque rasant : l'étirement est borné", () => {
  const hit = beamFloorHit([0, 5, 0], [1, -0.03, 0], 0.2)!;
  assert.ok(hit.stretch <= 1 / 0.15 + 1e-9);
  assert.ok(Number.isFinite(hit.x));
});

test("Longueur du cône : jusqu'au sol, repli sinon, plafonnée", () => {
  const hit = beamFloorHit([0, 6, 0], [0, -1, 0], 0.2);
  near(beamLength(hit, 14), 6);
  near(beamLength(null, 14), 14);
  near(beamLength(null, 99), 40);
});

test("Demi-angle : serré à zoom 0, large à zoom 255, repli sans canal zoom", () => {
  near(beamHalfAngle(0), 0.07);
  near(beamHalfAngle(255), 0.45);
  near(beamHalfAngle(undefined), 0.16);
  near(beamHalfAngle(9999), 0.45);
  near(beamHalfAngle(-5), 0.07);
});

test("Opacité : invisible quand la lyre est éteinte, croissante ensuite, bornée", () => {
  assert.equal(beamOpacity(0), 0);
  assert.equal(beamOpacity(0.005), 0);
  assert.ok(beamOpacity(0.5) > 0);
  assert.ok(beamOpacity(1) > beamOpacity(0.5));
  near(beamOpacity(1), 0.4);
  near(beamOpacity(5), 0.4);
  assert.equal(beamOpacity(NaN), 0);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
