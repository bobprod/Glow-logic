// ─────────────────────────────────────────────────────────────────────────
// autoAddress.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:autoaddress  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { computeAutoAddress, DMX_UNIVERSE_SIZE, type AutoAddressItem } from "../src/lib/autoAddress";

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

const item = (nodeId: string, totalChannels: number, extra: Partial<AutoAddressItem> = {}): AutoAddressItem => ({
  nodeId,
  universe: 1,
  address: 1,
  totalChannels,
  ...extra,
});

test("à la suite : adresses sans trou, dans l'ordre de la liste", () => {
  const { changes, unplaced } = computeAutoAddress([item("a", 12), item("b", 8), item("c", 4)], "list");
  assert.deepEqual(unplaced, []);
  assert.deepEqual(
    changes.map((c) => [c.nodeId, c.universe, c.address]),
    [["b", 1, 13], ["c", 1, 21]],
  );
});

test("une fixture déjà bien placée ne figure pas dans l'aperçu", () => {
  const { changes } = computeAutoAddress([item("a", 12, { address: 1 }), item("b", 8, { address: 13 })], "list");
  assert.deepEqual(changes, []);
});

test("une fixture n'est jamais coupée : elle passe à l'univers suivant", () => {
  const items = [item("big", 500), item("next", 20)];
  const { changes } = computeAutoAddress(items, "list");
  assert.deepEqual(changes.map((c) => [c.nodeId, c.universe, c.address]), [["next", 2, 1]]);
});

test("une adresse ne dépasse jamais 512", () => {
  const items = Array.from({ length: 60 }, (_, i) => item(`f${i}`, 10));
  const { changes } = computeAutoAddress(items, "list");
  const all = [{ nodeId: "f0", universe: 1, address: 1 }, ...changes];
  for (const entry of all) {
    const fixture = items.find((it) => it.nodeId === entry.nodeId);
    assert.ok(entry.address + (fixture?.totalChannels ?? 10) - 1 <= DMX_UNIVERSE_SIZE, entry.nodeId);
  }
});

test("une fixture plus grande qu'un univers est signalée, pas appliquée", () => {
  const { changes, unplaced } = computeAutoAddress([item("trop", DMX_UNIVERSE_SIZE + 1)], "list");
  assert.deepEqual(changes, []);
  assert.deepEqual(unplaced, ["trop"]);
});

test("ordre « univers » : repart de 1 dans chaque univers, sans changer d'univers", () => {
  const items = [item("a", 10, { universe: 2, address: 99 }), item("b", 10, { universe: 1, address: 50 }), item("c", 10, { universe: 2, address: 99 })];
  const { changes } = computeAutoAddress(items, "universe");
  const byId = Object.fromEntries(changes.map((c) => [c.nodeId, c]));
  assert.equal(byId.b.universe, 1);
  assert.equal(byId.b.address, 1);
  assert.equal(byId.a.universe, 2);
  assert.equal(byId.a.address, 1);
  assert.equal(byId.c.address, 11);
});

test("ordre « plan » : gauche → droite", () => {
  const items = [
    item("droite", 4, { x: 300, y: 0, address: 50 }),
    item("gauche", 4, { x: 10, y: 0, address: 50 }),
    item("milieu", 4, { x: 150, y: 0, address: 50 }),
  ];
  const { changes } = computeAutoAddress(items, "plan");
  const byId = Object.fromEntries(changes.map((c) => [c.nodeId, c.address]));
  assert.equal(byId.gauche, 1);
  assert.equal(byId.milieu, 5);
  assert.equal(byId.droite, 9);
});

test("liste vide : aucun changement, aucune erreur", () => {
  assert.deepEqual(computeAutoAddress([], "list"), { changes: [], unplaced: [] });
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
