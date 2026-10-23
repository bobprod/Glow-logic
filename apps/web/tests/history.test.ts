// ─────────────────────────────────────────────────────────────────────────
// history.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:history  (depuis apps/web)
// Couvre runGrouped : plusieurs entrées d'historique = UNE annulation.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  clearHistory,
  getHistoryState,
  isReplayingHistory,
  pushHistory,
  redoHistory,
  runGrouped,
  undoHistory,
} from "../src/store/history";

let failures = 0;
function test(label: string, fn: () => void): void {
  try {
    clearHistory();
    fn();
    console.log(`✅ ${label}`);
  } catch (err) {
    failures++;
    console.log(`❌ ${label} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Petit « modèle » : des valeurs modifiées avec historique.
function makeModel() {
  const values: Record<string, number> = { a: 0, b: 0, c: 0 };
  const set = (key: string, next: number, coalesceKey?: string) => {
    const previous = values[key];
    values[key] = next;
    pushHistory({
      label: `set ${key}`,
      coalesceKey,
      undo: () => { values[key] = previous; },
      redo: () => { values[key] = next; },
    });
  };
  return { values, set };
}

test("Sans groupe : une entrée par modification", () => {
  const m = makeModel();
  m.set("a", 1); m.set("b", 2);
  assert.equal(getHistoryState().undoDepth, 2);
});

test("Groupe : plusieurs modifications = une seule entrée annulable", () => {
  const m = makeModel();
  runGrouped("lot", () => { m.set("a", 1); m.set("b", 2); m.set("c", 3); });
  assert.equal(getHistoryState().undoDepth, 1);
  undoHistory();
  assert.deepEqual(m.values, { a: 0, b: 0, c: 0 });
  redoHistory();
  assert.deepEqual(m.values, { a: 1, b: 2, c: 3 });
});

test("Groupe : le libellé est celui du lot", () => {
  const m = makeModel();
  runGrouped("Projecteurs alignes", () => { m.set("a", 1); m.set("b", 2); });
  assert.equal(undoHistory()?.label, "Projecteurs alignes");
});

test("Groupe : une seule modification garde une entrée simple", () => {
  const m = makeModel();
  runGrouped("lot", () => { m.set("a", 5); });
  assert.equal(getHistoryState().undoDepth, 1);
  undoHistory();
  assert.equal(m.values.a, 0);
});

test("Groupe vide : aucune entrée", () => {
  runGrouped("rien", () => {});
  assert.equal(getHistoryState().undoDepth, 0);
});

test("Groupe : pas de fusion avec l'entrée précédente de même clé", () => {
  const m = makeModel();
  m.set("a", 1, "k");                                     // entrée 1 (clé k)
  runGrouped("lot", () => { m.set("a", 2, "k"); m.set("b", 3, "k"); });
  assert.equal(getHistoryState().undoDepth, 2);           // pas absorbé par l'entrée 1
  undoHistory();
  assert.deepEqual(m.values, { a: 1, b: 0, c: 0 });
});

test("Groupe imbriqué : le groupe externe collecte tout", () => {
  const m = makeModel();
  runGrouped("externe", () => {
    m.set("a", 1);
    runGrouped("interne", () => { m.set("b", 2); });
  });
  assert.equal(getHistoryState().undoDepth, 1);
  undoHistory();
  assert.deepEqual(m.values, { a: 0, b: 0, c: 0 });
});

test("Exception dans le groupe : l'état de collecte est remis à zéro", () => {
  const m = makeModel();
  assert.throws(() => runGrouped("boom", () => { m.set("a", 1); throw new Error("x"); }));
  // Après l'erreur, l'historique normal fonctionne encore (pas bloqué en mode groupe).
  m.set("b", 2);
  assert.ok(getHistoryState().undoDepth >= 1);
  assert.equal(isReplayingHistory(), false);
});

test("Annulation de plusieurs lots dans l'ordre inverse", () => {
  const m = makeModel();
  runGrouped("1", () => { m.set("a", 1); m.set("b", 1); });
  runGrouped("2", () => { m.set("a", 2); m.set("b", 2); });
  undoHistory();
  assert.deepEqual([m.values.a, m.values.b], [1, 1]);
  undoHistory();
  assert.deepEqual([m.values.a, m.values.b], [0, 0]);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
