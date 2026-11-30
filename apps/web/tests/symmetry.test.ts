// ─────────────────────────────────────────────────────────────────────────
// symmetry.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:symmetry  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { clampDmx, isMirroredChannel, sidedValue, symmetricPanValues, symmetrySides } from "../src/lib/symmetry";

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

const row = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, x: 10 + i * 10 }));

test("2 lyres : la gauche en normal, la droite en miroir", () => {
  const v = symmetricPanValues(60, row(2));
  assert.deepEqual(v, { l0: 60, l1: 195 });
});

test("4 lyres : 2 dans un sens, 2 dans l'autre", () => {
  const v = symmetricPanValues(100, row(4));
  assert.deepEqual(v, { l0: 100, l1: 100, l2: 155, l3: 155 });
});

test("Nombre impair : la lyre du milieu reste en normal", () => {
  const sides = symmetrySides(row(5));
  assert.deepEqual([...sides.values()], ["normal", "normal", "normal", "mirror", "mirror"]);
  const v = symmetricPanValues(40, row(3));
  assert.deepEqual(v, { l0: 40, l1: 40, l2: 215 });
});

test("Une seule lyre : aucune inversion", () => {
  assert.deepEqual(symmetricPanValues(77, row(1)), { l0: 77 });
  assert.deepEqual(symmetricPanValues(77, []), {});
});

test("Le côté suit la position sur le plan, pas l'ordre de la sélection", () => {
  const targets = [
    { id: "droite", x: 90 },
    { id: "gauche", x: 10 },
    { id: "milieu-g", x: 35 },
    { id: "milieu-d", x: 65 },
  ];
  const v = symmetricPanValues(50, targets);
  assert.equal(v.gauche, 50);
  assert.equal(v["milieu-g"], 50);
  assert.equal(v["milieu-d"], 205);
  assert.equal(v.droite, 205);
});

test("Sans position sur le plan : l'ordre d'arrivée est conservé (tri stable)", () => {
  const targets = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const v = symmetricPanValues(10, targets);
  assert.deepEqual(v, { a: 10, b: 10, c: 245, d: 245 });
});

test("Positions égales : l'ordre d'arrivée départage, jamais de plantage", () => {
  const v = symmetricPanValues(20, [{ id: "a", x: 50 }, { id: "b", x: 50 }]);
  assert.deepEqual(v, { a: 20, b: 235 });
});

test("Miroir = 255 − valeur ; deux inversions redonnent la valeur d'origine", () => {
  for (const value of [0, 1, 127, 128, 200, 255]) {
    assert.equal(sidedValue(value, "mirror"), 255 - value);
    assert.equal(sidedValue(sidedValue(value, "mirror"), "mirror"), value);
    assert.equal(sidedValue(value, "normal"), value);
  }
});

test("Valeurs hors plage ou non numériques : bornées dans 0..255", () => {
  assert.equal(clampDmx(-30), 0);
  assert.equal(clampDmx(999), 255);
  assert.equal(clampDmx(NaN), 0);
  assert.equal(clampDmx(12.6), 13);
  assert.equal(sidedValue(400, "mirror"), 0);
  assert.equal(sidedValue(-5, "mirror"), 255);
});

test("Seuls le pan et son canal fin sont inversés, pas le tilt ni le dimmer", () => {
  assert.equal(isMirroredChannel("pan"), true);
  assert.equal(isMirroredChannel("pan_fine"), true);
  assert.equal(isMirroredChannel("tilt"), false);
  assert.equal(isMirroredChannel("tilt_fine"), false);
  assert.equal(isMirroredChannel("dimmer"), false);
});

test("12 lyres : 6 en normal, 6 en miroir, symétrie autour du centre du plan", () => {
  const v = symmetricPanValues(90, row(12));
  const values = Object.values(v);
  assert.equal(values.filter((x) => x === 90).length, 6);
  assert.equal(values.filter((x) => x === 165).length, 6);
  assert.equal(v.l0 + v.l11, 255);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
