import assert from "node:assert/strict";
import {
  COB_EFFECT_COUNT,
  RGB_EFFECT_COUNT,
  describeCobEffect,
  describeCobSpeed,
  describeRgbEffect,
  encodeCobSpeed,
  isWarmWhiteName,
  snapCobEffect,
  snapCobStrobe,
  snapRgbEffect,
} from "../src/lib/cobLed";
import { inferFixtureCategory } from "../src/lib/fixtureCategories";
import { modulesForFixture } from "../src/lib/controlProfiles";

// Spécification : COB LED 13CH (notice « mode emploi ») — effets COB tous les 9 à partir de 5
// (24 effets, mode son à 245), effets RGB tous les 7 (29 effets), strobe 0 ou ≥5,
// vitesse avant 0–127 / arrière 128–255, blancs chaud/froid séparés, famille COB.

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

console.log("cobLed\n");

test("24 effets COB (pas de 9), de 5 à 220, mode son à partir de 245", () => {
  assert.equal(COB_EFFECT_COUNT, 24);
  assert.equal(describeCobEffect(5).kind, "effect");
  assert.equal(describeCobEffect(4).kind, "none");
  assert.equal(describeCobEffect(221).kind, "undefined");
  assert.equal(describeCobEffect(245).kind, "sound");
  assert.equal(describeCobEffect(255).kind, "sound");
});

test("valeurs COB : 5–13 = effet 1, 14 = effet 2, 212 = effet 24 (boucle)", () => {
  assert.equal((describeCobEffect(5) as { index: number }).index, 1);
  assert.equal((describeCobEffect(13) as { index: number }).index, 1);
  assert.equal((describeCobEffect(14) as { index: number }).index, 2);
  assert.equal((describeCobEffect(212) as { index: number }).index, 24);
});

test("snap COB : une valeur libre tombe sur le début de l'effet", () => {
  assert.equal(snapCobEffect(0), 0);
  assert.equal(snapCobEffect(3), 0);
  assert.equal(snapCobEffect(9), 5);
  assert.equal(snapCobEffect(200), 194);
  assert.equal(snapCobEffect(225), 212);
  assert.equal(snapCobEffect(250), 245);
});

test("29 effets RGB (pas de 7), de 5 à 207", () => {
  assert.equal(RGB_EFFECT_COUNT, 29);
  assert.equal((describeRgbEffect(5) as { index: number }).index, 1);
  assert.equal((describeRgbEffect(11) as { index: number }).index, 1);
  assert.equal((describeRgbEffect(12) as { index: number }).index, 2);
  assert.equal((describeRgbEffect(201) as { index: number }).index, 29);
  assert.equal(describeRgbEffect(210).kind, "undefined");
  assert.equal(snapRgbEffect(100), 96);
});

test("strobe : 0 ou au moins 5, jamais 1 à 4", () => {
  assert.equal(snapCobStrobe(0), 0);
  assert.equal(snapCobStrobe(3), 0);
  assert.equal(snapCobStrobe(4), 0);
  assert.equal(snapCobStrobe(5), 5);
  assert.equal(snapCobStrobe(300), 255);
});

test("vitesse : avant 0–127, arrière 128–255, plus grand = plus rapide dans chaque sens", () => {
  assert.deepEqual(describeCobSpeed(0), { forward: true, speed: 0 });
  assert.deepEqual(describeCobSpeed(127), { forward: true, speed: 127 });
  assert.deepEqual(describeCobSpeed(128), { forward: false, speed: 0 });
  assert.deepEqual(describeCobSpeed(255), { forward: false, speed: 127 });
  assert.equal(encodeCobSpeed(true, 10), 10);
  assert.equal(encodeCobSpeed(false, 10), 138);
});

test("blanc chaud reconnu par son nom, blanc froid sinon", () => {
  assert.equal(isWarmWhiteName("COB 1 blanc chaud"), true);
  assert.equal(isWarmWhiteName("COB 2 blanc"), false);
  assert.equal(isWarmWhiteName("Warm white"), true);
});

const cobChannels = [
  { channel: 1, name: "Gradateur général", type: "dimmer" },
  { channel: 2, name: "Strobe général", type: "strobe" },
  { channel: 3, name: "COB 1 blanc chaud", type: "white" },
  { channel: 4, name: "COB 1 blanc", type: "white" },
  { channel: 5, name: "COB 2 blanc chaud", type: "white" },
  { channel: 6, name: "COB 2 blanc", type: "white" },
  { channel: 7, name: "RGB rouge", type: "red" },
  { channel: 8, name: "RGB vert", type: "green" },
  { channel: 9, name: "RGB bleu", type: "blue" },
  { channel: 10, name: "Effet COB", type: "macro" },
  { channel: 11, name: "Vitesse COB", type: "speed" },
  { channel: 12, name: "Effet RGB", type: "macro" },
  { channel: 13, name: "Vitesse RGB", type: "speed" },
];

test("famille COB : détectée par le nom « COB LED 13CH » et par la signature de canaux", () => {
  assert.equal(inferFixtureCategory("COB LED 13CH", []), "cob");
  assert.equal(inferFixtureCategory("Face 1", cobChannels.map((c) => c.type)), "cob");
});

test("« cobalt » ne devient pas un COB par le nom", () => {
  assert.notEqual(inferFixtureCategory("Cobalt wash", []), "cob");
});

test("modules COB : seul le module COB (tous les canaux sont couverts, pas de doublon « Avancé »)", () => {
  const fixture = { name: "Face 2", category: null, channels: cobChannels };
  assert.deepEqual(modulesForFixture(fixture), ["cob"]);
});

test("un PAR RGBW sans effet macro reste PAR / Wash LED", () => {
  const rgbw = ["dimmer", "red", "green", "blue", "white", "strobe"];
  assert.equal(inferFixtureCategory("PAR 6ch", rgbw), "par_led");
});

if (echecs > 0) {
  console.error(`\n❌ cobLed : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ cobLed : tous les checks passent");
