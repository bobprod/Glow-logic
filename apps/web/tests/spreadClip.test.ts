// ─────────────────────────────────────────────────────────────────────────
// spreadClip.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:spreadclip  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { barsToMs, beatsIntoClip, spreadClipCurve, spreadClipWrites, type SpreadClipConfig } from "../src/lib/spreadClip";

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

const base = (over: Partial<SpreadClipConfig> = {}): SpreadClipConfig => ({
  fixtures: [
    { id: "a", universe: 1, channel: 1, x: 10, y: 10 },
    { id: "b", universe: 1, channel: 20, x: 10, y: 80 },
  ],
  order: "top-down",
  mode: "chase",
  spread: 1,
  center: 128,
  depth: 1,
  cycleBars: 1,
  ...over,
});

test("beatsIntoClip : 120 BPM, 500 ms = 1 temps", () => {
  assert.equal(beatsIntoClip(500, 120), 1);
});

test("beatsIntoClip : négatif ou NaN = 0", () => {
  assert.equal(beatsIntoClip(-100, 120), 0);
  assert.equal(beatsIntoClip(Number.NaN, 120), 0);
});

test("barsToMs : 8 mesures à 120 BPM = 16 s", () => {
  assert.equal(barsToMs(8, 120), 16000);
});

test("hors du clip (avant son début) : aucune écriture", () => {
  assert.deepEqual(spreadClipWrites(base(), -1, 120), []);
});

test("une écriture par projecteur, avec univers et canal absolus", () => {
  const w = spreadClipWrites(base(), 0, 120);
  assert.equal(w.length, 2);
  assert.deepEqual(w.map((x) => [x.universe, x.channel]), [[1, 1], [1, 20]]);
});

test("même entrées, même sorties (rejouable)", () => {
  const a = spreadClipWrites(base(), 1234, 128);
  const b = spreadClipWrites(base(), 1234, 128);
  assert.deepEqual(a, b);
});

test("sync : tous les projecteurs ont la même valeur", () => {
  const w = spreadClipWrites(base({ mode: "sync" }), 700, 120);
  assert.equal(w[0].value, w[1].value);
});

test("tempo : la même position dans le clip donne une autre valeur à un autre tempo", () => {
  // Un cycle = 1 mesure = 4 temps. À 2 s :
  //   120 BPM -> 4 temps -> cycle 0 (sinus à 0) -> valeur centrale.
  //    60 BPM -> 2 temps -> cycle 0,5 (sinus à 0 aussi, mais opposé) -> valeur centrale.
  // Pour distinguer, on regarde 1 s : 120 BPM -> 2 temps -> cycle 0,5 ; 60 BPM -> 1 temps -> cycle 0,25.
  const fast = spreadClipWrites(base({ fixtures: [{ id: "a", universe: 1, channel: 1, x: 0, y: 0 }] }), 1000, 120);
  const slow = spreadClipWrites(base({ fixtures: [{ id: "a", universe: 1, channel: 1, x: 0, y: 0 }] }), 1000, 60);
  assert.notEqual(fast[0].value, slow[0].value);
});

test("sinus au maximum : valeur centrale + amplitude (cycle 0,25)", () => {
  // Un seul projecteur, phase 0 : à 1 temps (500 ms à 120 BPM) on est au quart du cycle.
  const w = spreadClipWrites(base({ fixtures: [{ id: "a", universe: 1, channel: 1, x: 0, y: 0 }] }), 500, 120);
  assert.equal(w[0].value, 255);
});

test("valeurs toujours dans 0..255", () => {
  for (let ms = 0; ms < 4000; ms += 137) {
    for (const v of spreadClipWrites(base({ center: 250, depth: 1 }), ms, 128)) {
      assert.ok(v.value >= 0 && v.value <= 255, `valeur hors plage : ${v.value}`);
    }
  }
});

test("aucun projecteur : aucune écriture", () => {
  assert.deepEqual(spreadClipWrites(base({ fixtures: [] }), 100, 120), []);
});

test("courbe : une série par projecteur, de la longueur demandée", () => {
  const c = spreadClipCurve(base(), 4000, 120, 40);
  assert.equal(c.length, 2);
  assert.equal(c[0].length, 40);
});

test("courbe : valeurs dans 0..255 et identiques à la lecture", () => {
  const c = spreadClipCurve(base(), 4000, 120, 9);
  for (const row of c) for (const v of row) assert.ok(v >= 0 && v <= 255);
  const w = spreadClipWrites(base(), 2000, 120);
  assert.equal(c[0][4], w[0].value);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
console.log("\nspreadClip : tous les tests passent");
