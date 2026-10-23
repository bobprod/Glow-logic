// ─────────────────────────────────────────────────────────────────────────
// padActivity.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:padactivity  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { isPadActive, toggleLayer } from "../src/lib/padActivity";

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

test("Pad actif : scène courante OU couche superposée", () => {
  assert.equal(isPadActive(10, [], 10), true);
  assert.equal(isPadActive(null, [10, 11], 11), true);
  assert.equal(isPadActive(11, [10, 11], 10), true);
  assert.equal(isPadActive(null, [], 10), false);
  assert.equal(isPadActive(12, [10, 11], 13), false);
});

test("Pad actif : entrées absentes ou invalides sans exception", () => {
  assert.equal(isPadActive(undefined, undefined, 1), false);
  assert.equal(isPadActive(null, null, 1), false);
  assert.equal(isPadActive(1, undefined, 1), true);
});

test("toggleLayer : ajoute en dernier, retire si présent, n'altère pas l'entrée", () => {
  const base = [10, 11];
  assert.deepEqual(toggleLayer(base, 12), [10, 11, 12]);
  assert.deepEqual(toggleLayer(base, 10), [11]);
  assert.deepEqual(base, [10, 11]);
  assert.deepEqual(toggleLayer([], 5), [5]);
  assert.deepEqual(toggleLayer([5], 5), []);
});

test("toggleLayer : le dernier lancé est toujours en fin de liste", () => {
  let layers: number[] = [];
  for (const id of [1, 2, 3]) layers = toggleLayer(layers, id);
  layers = toggleLayer(layers, 2);      // on coupe le 2
  layers = toggleLayer(layers, 2);      // on le relance : il repasse en dernier
  assert.deepEqual(layers, [1, 3, 2]);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
