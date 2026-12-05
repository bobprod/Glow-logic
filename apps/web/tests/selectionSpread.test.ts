// ─────────────────────────────────────────────────────────────────────────
// selectionSpread.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:spread  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { advanceBeats, cycleAt, orderTargets, phaseOffsets, spreadValue, type SpreadTarget } from "../src/lib/selectionSpread";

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

// Quatre projecteurs : deux en haut (y=10), deux en bas (y=80), gauche / droite.
const grid: SpreadTarget[] = [
  { id: "bottomRight", x: 80, y: 80 },
  { id: "topLeft", x: 20, y: 10 },
  { id: "bottomLeft", x: 20, y: 80 },
  { id: "topRight", x: 80, y: 10 },
];

const opts = (over: Partial<{ order: any; mode: any; spread: number }> = {}) => ({
  order: "top-down" as const,
  mode: "chase" as const,
  spread: 1,
  ...over,
});

test("ordre haut→bas : y croissant, puis x", () => {
  assert.deepEqual(orderTargets(grid, "top-down"), ["topLeft", "topRight", "bottomLeft", "bottomRight"]);
});

test("ordre bas→haut : y décroissant", () => {
  assert.deepEqual(orderTargets(grid, "bottom-up"), ["bottomLeft", "bottomRight", "topLeft", "topRight"]);
});

test("ordre gauche→droite puis droite→gauche", () => {
  assert.deepEqual(orderTargets(grid, "left-right"), ["topLeft", "bottomLeft", "topRight", "bottomRight"]);
  assert.deepEqual(orderTargets(grid, "right-left"), ["topRight", "bottomRight", "topLeft", "bottomLeft"]);
});

test("ordre as-selected : garde l'ordre d'entrée", () => {
  assert.deepEqual(orderTargets(grid, "as-selected"), grid.map((t) => t.id));
});

test("ordre stable : même résultat quel que soit l'ordre d'entrée", () => {
  const reversed = [...grid].reverse();
  assert.deepEqual(orderTargets(reversed, "top-down"), orderTargets(grid, "top-down"));
});

test("sync : toutes les phases à zéro", () => {
  const p = phaseOffsets(grid, opts({ mode: "sync" }));
  assert.deepEqual(Object.values(p), [0, 0, 0, 0]);
});

test("chase : phase croissante le long de l'ordre haut→bas", () => {
  const p = phaseOffsets(grid, opts({ mode: "chase" }));
  assert.deepEqual(p, { topLeft: 0, topRight: 0.25, bottomLeft: 0.5, bottomRight: 0.75 });
});

test("chase : spread 0 donne tout ensemble", () => {
  const p = phaseOffsets(grid, opts({ mode: "chase", spread: 0 }));
  assert.deepEqual(Object.values(p), [0, 0, 0, 0]);
});

test("mirror : projecteurs symétriques (même distance au bord) partagent la phase", () => {
  // Ordre gauche→droite : topLeft(0), bottomLeft(1), topRight(2), bottomRight(3).
  // Distances aux bords : 0,1,1,0 → topLeft et bottomRight en phase 0, bottomLeft et topRight en phase 0.5.
  const p = phaseOffsets(grid, opts({ mode: "mirror", order: "left-right" }));
  assert.equal(p.topLeft, p.bottomRight);
  assert.equal(p.bottomLeft, p.topRight);
  assert.notEqual(p.topLeft, p.bottomLeft);
});

test("odd-even : un projecteur sur deux à la phase opposée", () => {
  const p = phaseOffsets(grid, opts({ mode: "odd-even", order: "left-right", spread: 1 }));
  assert.equal(p.topLeft, 0);
  assert.equal(p.bottomLeft, 0.5);
  assert.equal(p.topRight, 0);
  assert.equal(p.bottomRight, 0.5);
});

test("random : déterministe pour un même identifiant, phases dans [0,1)", () => {
  const a = phaseOffsets(grid, opts({ mode: "random" }));
  const b = phaseOffsets([...grid].reverse(), opts({ mode: "random" }));
  assert.deepEqual(a, b);
  for (const v of Object.values(a)) {
    assert.ok(v >= 0 && v < 1, `phase hors plage : ${v}`);
  }
});

test("un seul projecteur : phase 0 quel que soit le mode", () => {
  const one = [grid[0]];
  for (const mode of ["chase", "mirror", "odd-even", "random"] as const) {
    assert.deepEqual(phaseOffsets(one, opts({ mode })), { bottomRight: 0 });
  }
});

test("sélection vide : aucune phase", () => {
  assert.deepEqual(phaseOffsets([], opts()), {});
});

test("spread hors plage : bornée à 0..1", () => {
  const p = phaseOffsets(grid, opts({ mode: "chase", spread: 5 }));
  for (const v of Object.values(p)) assert.ok(v >= 0 && v < 1);
  const neg = phaseOffsets(grid, opts({ mode: "chase", spread: -3 }));
  assert.deepEqual(Object.values(neg), [0, 0, 0, 0]);
});

test("spreadValue : centre au repos, amplitude 0 = valeur centrale", () => {
  assert.equal(spreadValue(128, 0, 0.3, 0.2), 128);
  assert.equal(spreadValue(128, 1, 0.25, 0), 255); // sinus au maximum
  assert.equal(spreadValue(128, 1, 0.75, 0), 1); // sinus au minimum (128 - 127,5 arrondi)
});

test("spreadValue : bornée à 0..255", () => {
  for (let c = 0; c <= 1; c += 0.05) {
    const v = spreadValue(250, 1, c, 0);
    assert.ok(v >= 0 && v <= 255);
  }
});

test("advanceBeats : 120 BPM = 2 temps par seconde", () => {
  assert.equal(advanceBeats(0, 1000, 120), 2);
  assert.equal(advanceBeats(0, 500, 120), 1);
});

test("advanceBeats : suit un changement de tempo sans saut", () => {
  const a = advanceBeats(0, 1000, 120); // 2 temps
  const b = advanceBeats(a, 1000, 60); // 1 temps
  assert.equal(b, 3);
});

test("advanceBeats : dt nul, négatif ou NaN n'avance pas", () => {
  assert.equal(advanceBeats(5, 0, 120), 5);
  assert.equal(advanceBeats(5, -10, 120), 5);
  assert.equal(advanceBeats(5, Number.NaN, 120), 5);
});

test("cycleAt : un cycle = 4 temps par mesure", () => {
  assert.equal(cycleAt(0, 1), 0);
  assert.equal(cycleAt(2, 1), 0.5);
  assert.equal(cycleAt(4, 1), 0); // une mesure complète
  assert.equal(cycleAt(8, 2), 0);
  assert.equal(cycleAt(4, 2), 0.5);
});

test("cycleAt : reste dans 0..1 pour un compteur négatif", () => {
  const v = cycleAt(-1, 1);
  assert.ok(v >= 0 && v < 1);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
console.log("\nselectionSpread : tous les tests passent");
