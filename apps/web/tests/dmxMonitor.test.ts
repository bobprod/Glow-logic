// ─────────────────────────────────────────────────────────────────────────
// dmxMonitor.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:dmxmonitor  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  DMX_PAGE_COUNT,
  DMX_UNIVERSE_SIZE,
  computeUniverseActivity,
  findActiveUniverses,
  getPageRange,
  valueToPercent,
} from "../src/lib/dmxMonitor";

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

const frame: Record<number, number> = { 1: 255, 2: 0, 10: 128, 512: 1 };
const read = (channel: number): number => frame[channel] ?? 0;

test("computeUniverseActivity ne renvoie que les canaux non nuls", () => {
  const activity = computeUniverseActivity(read);
  assert.deepEqual(
    activity.active.map((entry) => entry.channel),
    [1, 10, 512],
  );
});

test("computeUniverseActivity compte les canaux actifs", () => {
  assert.equal(computeUniverseActivity(read).activeCount, 3);
  assert.equal(computeUniverseActivity(() => 0).activeCount, 0);
});

test("computeUniverseActivity calcule le pourcentage de barre", () => {
  const activity = computeUniverseActivity(read);
  assert.equal(activity.active[0].percent, 100);
  assert.ok(Math.abs(activity.active[1].percent - (128 / 255) * 100) < 1e-9);
  assert.ok(activity.active[2].percent > 0 && activity.active[2].percent < 1);
});

test("computeUniverseActivity respecte la taille d'univers demandée", () => {
  const activity = computeUniverseActivity(read, 10);
  assert.deepEqual(
    activity.active.map((entry) => entry.channel),
    [1, 10],
  );
  assert.equal(DMX_UNIVERSE_SIZE, 512);
});

test("valueToPercent borne entre 0 et 100", () => {
  assert.equal(valueToPercent(0), 0);
  assert.equal(valueToPercent(255), 100);
  assert.equal(valueToPercent(-5), 0);
  assert.equal(valueToPercent(999), 100);
});

test("findActiveUniverses garde l'univers 1 par défaut et ceux qui ont une valeur", () => {
  const entries: [string, number][] = [
    ["1:10", 0],
    ["3:4", 200],
    ["2:1", 5],
    ["3:9", 0],
  ];
  assert.deepEqual(findActiveUniverses(entries), [1, 2, 3]);
  assert.deepEqual(findActiveUniverses([]), [1]);
  assert.deepEqual(findActiveUniverses([["5:1", 7]], 0), [0, 5]);
});

test("getPageRange découpe 512 canaux en 4 pages de 128", () => {
  assert.equal(DMX_PAGE_COUNT, 4);
  assert.deepEqual(getPageRange(0), { first: 1, last: 128 });
  assert.deepEqual(getPageRange(1), { first: 129, last: 256 });
  assert.deepEqual(getPageRange(3), { first: 385, last: 512 });
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
console.log("\nTous les tests dmxMonitor passent.");
