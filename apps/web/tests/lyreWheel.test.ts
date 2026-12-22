import assert from "node:assert/strict";
import {
  STROBE_LEVELS,
  WHEEL_MIXES,
  WHEEL_SLOTS,
  nearestWheelSlot,
  strobeLevelOfValue,
  strobeValueOfLevel,
  wheelLabelOfValue,
  wheelSlotOfValue,
  wheelValueOfSlot,
} from "../src/lib/lyreWheel";

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

test("plages relevées sur la lyre : Blanc 0–9 … Cyan 70–79", () => {
  assert.deepEqual(WHEEL_SLOTS.map((slot) => slot.range), [
    [0, 9], [10, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 69], [70, 79],
  ]);
  assert.deepEqual(WHEEL_SLOTS.map((slot) => slot.label), [
    "Blanc", "Rouge", "Orange", "Jaune", "Vert", "Bleu", "Violet", "Cyan",
  ]);
  assert.equal(wheelSlotOfValue(0), 0);
  assert.equal(wheelSlotOfValue(15), 1);
  assert.equal(wheelSlotOfValue(25), 2);
  assert.equal(wheelSlotOfValue(35), 3);
  assert.equal(wheelSlotOfValue(65), 6);
  assert.equal(wheelSlotOfValue(75), 7);
});

test("mélanges 80–159 et auto-défilement : pas de cran pur, libellé dédié", () => {
  assert.equal(WHEEL_MIXES.length, 7);
  assert.equal(wheelSlotOfValue(80), -1);
  assert.equal(wheelSlotOfValue(130), -1);
  assert.equal(wheelSlotOfValue(150), -1);
  assert.equal(wheelSlotOfValue(200), -1);
  assert.equal(wheelLabelOfValue(149), "Cyan / magenta");
  assert.equal(wheelLabelOfValue(150), "Auto-défilement");
  assert.equal(wheelLabelOfValue(85), "Blanc / rouge");
  assert.equal(wheelLabelOfValue(130), "Magenta / bleu");
  assert.equal(wheelLabelOfValue(200), "Auto-défilement");
});

test("la roue a 8 crans, le premier est le blanc", () => {
  assert.equal(WHEEL_SLOTS.length, 8);
  assert.equal(WHEEL_SLOTS[0].label, "Blanc");
});

test("choisir un cran puis le relire redonne le même cran (aller-retour)", () => {
  for (let index = 0; index < WHEEL_SLOTS.length; index += 1) {
    assert.equal(wheelSlotOfValue(wheelValueOfSlot(index)), index);
  }
});

test("les valeurs DMX restent dans 0..255 et les entrées hors plage sont bornées", () => {
  for (let index = 0; index < WHEEL_SLOTS.length; index += 1) {
    const value = wheelValueOfSlot(index);
    assert.ok(value >= 0 && value <= 255);
  }
  assert.equal(wheelSlotOfValue(-10), 0);
  assert.equal(wheelSlotOfValue(999), -1);
  assert.equal(wheelValueOfSlot(99), wheelValueOfSlot(WHEEL_SLOTS.length - 1));
  assert.equal(wheelSlotOfValue(Number.NaN), 0);
});

test("couleur commune → cran le plus proche : rouge, vert, bleu", () => {
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(255, 0, 0)].id, "red");
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(0, 255, 0)].id, "green");
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(0, 0, 255)].id, "blue");
});

test("couleur commune → cran le plus proche : jaune, orange, violet", () => {
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(255, 255, 0)].id, "yellow");
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(255, 140, 0)].id, "orange");
  assert.equal(WHEEL_SLOTS[nearestWheelSlot(160, 40, 220)].id, "violet");
});

test("blanc, gris et presque gris → cran Blanc", () => {
  assert.equal(nearestWheelSlot(255, 255, 255), 0);
  assert.equal(nearestWheelSlot(128, 128, 128), 0);
  assert.equal(nearestWheelSlot(0, 0, 0), 0);
  assert.equal(nearestWheelSlot(250, 240, 235), 0);
});

test("entrées hors plage ou non numériques : pas de plantage, un cran valide", () => {
  for (const args of [[-5, 999, 12], [Number.NaN, 0, 0], [300, 300, 300]] as const) {
    const slot = nearestWheelSlot(args[0], args[1], args[2]);
    assert.ok(slot >= 0 && slot < WHEEL_SLOTS.length);
  }
});

test("strobe : 4 niveaux, Off vaut 0 et la vitesse augmente", () => {
  assert.equal(STROBE_LEVELS.length, 4);
  assert.equal(strobeValueOfLevel("off"), 0);
  assert.ok(strobeValueOfLevel("slow") < strobeValueOfLevel("medium"));
  assert.ok(strobeValueOfLevel("medium") < strobeValueOfLevel("fast"));
});

test("strobe : relire la valeur envoyée redonne le bon niveau", () => {
  for (const level of ["off", "slow", "medium", "fast"] as const) {
    assert.equal(strobeLevelOfValue(strobeValueOfLevel(level)), level);
  }
});

test("strobe : les valeurs 1..4 (ignorées par les notices) comptent pour Off", () => {
  for (const value of [0, 1, 2, 3, 4]) assert.equal(strobeLevelOfValue(value), "off");
});

if (echecs > 0) {
  console.error(`\n${echecs} test(s) en échec.`);
  process.exit(1);
}
console.log("\nlyreWheel : tous les tests passent.");
