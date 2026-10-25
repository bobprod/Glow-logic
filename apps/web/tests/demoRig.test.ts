// ─────────────────────────────────────────────────────────────────────────
// demoRig.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:demorig  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  DEMO_FIRST_ADDRESS,
  DEMO_PREFIX,
  MOVER_COUNT,
  PAR_COUNT,
  SPARK_COUNT,
  buildDemoPads,
  buildDemoRig,
  demoRigLastAddress,
  isDemoFixtureName,
} from "../src/lib/demoRig";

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

const rig = buildDemoRig();

test("Le rig contient 12 lyres, 6 PAR et 2 machines à étincelles", () => {
  assert.equal(rig.filter((f) => f.kind === "mover").length, MOVER_COUNT);
  assert.equal(rig.filter((f) => f.kind === "par").length, PAR_COUNT);
  assert.equal(rig.filter((f) => f.kind === "spark").length, SPARK_COUNT);
});

test("Adresses : contiguës, sans chevauchement, à partir de 301, dans l'univers (≤ 512)", () => {
  let expected = DEMO_FIRST_ADDRESS;
  for (const f of rig) {
    assert.equal(f.startAddress, expected, f.name);
    expected += f.channels.length;
  }
  assert.ok(demoRigLastAddress(rig) <= 512, `dernier canal ${demoRigLastAddress(rig)}`);
  assert.ok(DEMO_FIRST_ADDRESS > 144, "ne doit pas toucher un petit patch existant");
});

test("Tous les noms portent le préfixe [Démo] et sont uniques", () => {
  assert.ok(rig.every((f) => isDemoFixtureName(f.name) && f.name.startsWith(DEMO_PREFIX)));
  assert.equal(new Set(rig.map((f) => f.name)).size, rig.length);
  assert.equal(isDemoFixtureName("Lyre 1"), false);
  assert.equal(isDemoFixtureName(undefined), false);
});

test("Lyres sur le truss (5 m), PAR au sol, étincelles au sol et classées pyro", () => {
  for (const f of rig) {
    if (f.kind === "mover") assert.equal(f.gridPosition.z, 5);
    if (f.kind === "par") assert.ok(f.gridPosition.z > 0 && f.gridPosition.z < 1);
    if (f.kind === "spark") {
      assert.equal(f.gridPosition.z, 0);
      assert.equal(f.category, "pyro");
    }
  }
});

test("Les lyres sont réparties de gauche à droite, symétriques autour du centre", () => {
  const xs = rig.filter((f) => f.kind === "mover").map((f) => f.gridPosition.x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  assert.equal(xs[0] + xs[xs.length - 1], 100);
});

test("Les lyres ont pan, tilt et dimmer ; les étincelles un seul canal", () => {
  const mover = rig.find((f) => f.kind === "mover")!;
  const types = mover.channels.map((c) => c.type);
  for (const t of ["pan", "tilt", "dimmer", "color_wheel"]) assert.ok(types.includes(t), t);
  assert.equal(rig.find((f) => f.kind === "spark")!.channels.length, 1);
});

const pads = buildDemoPads(rig);

test("6 scènes de démo, noms préfixés et valeurs DMX dans 0..255 sur des canaux 1..512", () => {
  assert.equal(pads.length, 6);
  for (const pad of pads) {
    assert.ok(pad.name.startsWith(DEMO_PREFIX));
    for (const [channel, value] of Object.entries(pad.dmxValues)) {
      assert.ok(Number(channel) >= DEMO_FIRST_ADDRESS && Number(channel) <= 512, `canal ${channel}`);
      assert.ok(value >= 0 && value <= 255, `valeur ${value}`);
    }
  }
});

test("Une scène pilote TOUTES les lyres (dimmer à fond) et tous les PAR", () => {
  const amber = pads[0];
  for (const f of rig) {
    if (f.kind === "mover") assert.equal(amber.dmxValues[f.startAddress + 5], 255, `${f.name} dimmer`);
    if (f.kind === "par") assert.equal(amber.dmxValues[f.startAddress], 255, `${f.name} dimmer`);
  }
});

test("Éventail : le pan des lyres est étalé et symétrique autour de 127", () => {
  const fan = pads.find((p) => p.name.includes("Éventail"))!;
  const pans = rig.filter((f) => f.kind === "mover").map((f) => fan.dmxValues[f.startAddress]);
  assert.deepEqual(pans, [...pans].sort((a, b) => a - b));
  assert.ok(pans[pans.length - 1] - pans[0] > 100);
  assert.equal(pans[0] + pans[pans.length - 1], 254);
});

test("Seule la scène Étincelles allume les machines à étincelles", () => {
  const sparkAddresses = rig.filter((f) => f.kind === "spark").map((f) => f.startAddress);
  for (const pad of pads) {
    const on = sparkAddresses.every((a) => pad.dmxValues[a] === 255);
    assert.equal(on, pad.name.includes("Étincelles"), pad.name);
  }
});

test("Noir : tout est éteint (dimmers et étincelles à 0)", () => {
  const black = pads.find((p) => p.name.includes("Noir"))!;
  assert.ok(Object.values(black.dmxValues).every((v) => v === 0));
  assert.ok(Object.keys(black.dmxValues).length >= MOVER_COUNT + PAR_COUNT + SPARK_COUNT);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
