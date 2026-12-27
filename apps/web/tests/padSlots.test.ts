// ─────────────────────────────────────────────────────────────────────────
// padSlots.test.ts — première case libre et noms uniques des looks.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { firstFreeSlot, uniqueName, visibleRowCount } from "../src/lib/padSlots";

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("padSlots\n");

check("liste vide : page 0, case 0", () => {
  assert.deepEqual(firstFreeSlot([]), { page: 0, slot: 0 });
});

check("comble le trou laissé par une suppression", () => {
  assert.deepEqual(firstFreeSlot([{ page: 0, slot: 0 }, { page: 0, slot: 2 }]), { page: 0, slot: 1 });
});

check("passe à la page suivante quand la première est pleine", () => {
  const full = Array.from({ length: 16 }, (_, slot) => ({ page: 0, slot }));
  assert.deepEqual(firstFreeSlot(full), { page: 1, slot: 0 });
});

check("tout est plein : retombe sur la première case", () => {
  const all = Array.from({ length: 64 }, (_, n) => ({ page: Math.floor(n / 16), slot: n % 16 }));
  assert.deepEqual(firstFreeSlot(all), { page: 0, slot: 0 });
});

check("rangées visibles : jusqu'à la prochaine case libre", () => {
  const first = (n: number) => Array.from({ length: n }, (_, i) => ({ page: Math.floor(i / 16), slot: i % 16 }));
  assert.equal(visibleRowCount([], 8), 1);
  assert.equal(visibleRowCount(first(7), 8), 1);
  assert.equal(visibleRowCount(first(8), 8), 2);
  assert.equal(visibleRowCount(first(63), 8), 8);
  assert.equal(visibleRowCount(first(64), 8), 8);
});

check("rangées visibles : un pad isolé plus bas reste affiché", () => {
  assert.equal(visibleRowCount([{ page: 0, slot: 0 }, { page: 2, slot: 3 }], 8), 5);
});

check("rangées visibles d'une page de 16 (surface Live, 4 colonnes)", () => {
  const page = Array.from({ length: 16 }, (_, slot) => ({ page: 0, slot }));
  assert.equal(visibleRowCount(page.slice(0, 4), 4, 16), 2);
  assert.equal(visibleRowCount(page, 4, 16), 4);
});

check("nom libre : inchangé", () => {
  assert.equal(uniqueName("Look 3", [{ name: "Look 1" }]), "Look 3");
});

check("nom pris : suffixe suivant, même après une suppression", () => {
  assert.equal(uniqueName("Look 2", [{ name: "Look 1" }, { name: "Look 2" }, { name: "Look 3" }]), "Look 4");
});

check("nom sans numéro : « Chaud » devient « Chaud 2 »", () => {
  assert.equal(uniqueName("Chaud", [{ name: "chaud" }]), "Chaud 2");
});

check("nom vide : « Look »", () => {
  assert.equal(uniqueName("   ", []), "Look");
});

console.log(failures === 0 ? "\n✅ padSlots : tous les checks passent" : `\n❌ padSlots : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
