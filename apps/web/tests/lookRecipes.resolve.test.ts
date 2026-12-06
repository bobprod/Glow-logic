import assert from "node:assert/strict";
import { getRecipe, RECIPES } from "../src/lib/lookRecipes/catalog";
import { checkCompatibility, fixtureCapabilities, resolveRecipe, WRITTEN_TYPES } from "../src/lib/lookRecipes/resolve";
import { DEFAULT_PARAMS } from "../src/lib/lookRecipes/types";
import type { DmxChannel, PatchedFixture } from "../src/types/dmx";

// Fabrique un projecteur patché : types de canaux dans l'ordre, adresse de départ, univers.
function fixture(
  name: string,
  start: number,
  types: string[],
  extra: Partial<PatchedFixture> = {},
): PatchedFixture {
  const channels = types.map((type, i) => ({
    channel: i + 1, name: type, type, minVal: 0, maxVal: 255, defaultVal: 0, function: type, minValue: 0, maxValue: 255,
  })) as DmxChannel[];
  return {
    id: start, nodeId: `n${start}`, name, profileId: "p", activeMode: "m", universe: 1,
    startAddress: start, start_address: start, total_channels: types.length,
    gridPosition: { x: start, y: 0, z: 0 }, channels, ...extra,
  } as PatchedFixture;
}

const par1 = fixture("Test PAR 1", 1, ["dimmer", "red", "green", "blue", "strobe"]);
const par2 = fixture("Test PAR 2", 11, ["red", "green", "blue"]); // sans gradateur, sans strobe
const lyre = fixture("Beam Mini 150W Spot", 21, ["pan", "tilt", "dimmer", "strobe", "color_wheel", "gobo", "prism", "mode", "reset"], { category: "lyre_spot" });
const laser = fixture("Laser RGB", 41, ["dimmer", "mode", "pattern"]);
const parOtherUniverse = fixture("PAR U2", 1, ["dimmer", "red", "green", "blue"], { universe: 2, id: 99, nodeId: "u2" });

// Capacités.
assert.deepEqual(fixtureCapabilities(par1), ["rgb", "strobe"]);
assert.deepEqual(fixtureCapabilities(par2), ["rgb"]);
assert.deepEqual(fixtureCapabilities(lyre), ["movement", "strobe"]);

// Compatibilité : un laser ne compte jamais ; sans lyre, le mouvement est grisé.
const cercle = getRecipe("mouvement-cercle")!;
assert.deepEqual(checkCompatibility(cercle, [par1, par2]).missing, ["movement"]);
assert.equal(checkCompatibility(cercle, [par1, lyre]).ok, true);
assert.equal(checkCompatibility(getRecipe("couleur-rouge")!, [laser]).ok, false);
assert.equal(checkCompatibility(getRecipe("couleur-rouge")!, [laser, par1]).eligibleCount, 1);
// Le strobe vient de n'importe quel projecteur utilisable.
assert.equal(checkCompatibility(getRecipe("impact-flash-blanc")!, [par2]).ok, false);
assert.equal(checkCompatibility(getRecipe("impact-flash-blanc")!, [par1]).ok, true);

// Rouge : PAR 1 a un gradateur (couleur pleine + gradateur), PAR 2 non (couleur seule).
const rouge = resolveRecipe(getRecipe("couleur-rouge")!, DEFAULT_PARAMS, [par1, par2, lyre, laser]);
assert.deepEqual(
  [rouge.dmxValues[1], rouge.dmxValues[2], rouge.dmxValues[3], rouge.dmxValues[4]],
  [255, 255, 30, 30],
  "PAR 1 : gradateur 255, rouge 255, vert 30, bleu 30",
);
assert.deepEqual([rouge.dmxValues[11], rouge.dmxValues[12], rouge.dmxValues[13]], [255, 30, 30]);
assert.equal(rouge.dmxValues[5], 0, "strobe remis à zéro");
assert.equal(rouge.dmxValues[21], undefined, "la lyre à roue n'est pas touchée par une couleur");
assert.equal(rouge.dmxValues[41], undefined, "le laser n'est jamais touché");
assert.deepEqual(rouge.usedFixtureIds.sort(), ["n1", "n11"]);
assert.equal(rouge.eligibleCount, 3);
assert.equal(rouge.motion, undefined);
assert.equal(rouge.dominantColor, "#ff1e1e");

// Intensité : 50 % divise le gradateur (PAR 1) et les couleurs (PAR 2, sans gradateur).
const demi = resolveRecipe(getRecipe("couleur-rouge")!, { intensity: 50 }, [par1, par2]);
assert.equal(demi.dmxValues[1], 128);
assert.equal(demi.dmxValues[2], 255);
assert.equal(demi.dmxValues[11], 128);
assert.equal(demi.dmxValues[12], 15);

// Strobe 50 % sur la recette « Rouge au sol » : valeur de canal 128, lyres braquées vers le sol.
const sol = resolveRecipe(getRecipe("impact-rouge-sol")!, DEFAULT_PARAMS, [par1, par2, lyre]);
assert.equal(sol.dmxValues[5], 128, "strobe du PAR 1");
assert.equal(sol.dmxValues[24], 128, "strobe de la lyre");
assert.equal(sol.dmxValues[22], Math.round(0.85 * 255), "tilt vers le sol");
assert.equal(sol.dmxValues[21], 128, "pan au centre");
assert.equal(sol.dmxValues[23], 255, "faisceau blanc de la lyre à roue");
assert.ok(sol.warnings.some((w) => w.includes("approximative")));
assert.ok(sol.warnings.some((w) => w.includes("roue")));

// Alternance : un projecteur sur deux.
const alt = resolveRecipe(getRecipe("couleur-alternance")!, DEFAULT_PARAMS, [par1, par2]);
assert.equal(alt.dmxValues[2], 255); // PAR 1 rouge
assert.equal(alt.dmxValues[13], 255); // PAR 2 bleu
assert.equal(alt.dmxValues[11], 30);

// Cercle : seules les lyres sont concernées, les PAR ne bougent pas, le motif est animé.
const rond = resolveRecipe(cercle, DEFAULT_PARAMS, [par1, par2, lyre, fixture("Lyre 2", 31, ["pan", "tilt", "dimmer"], { category: "lyre_beam" })]);
assert.equal(rond.dmxValues[2], undefined, "PAR intact");
assert.equal(rond.dmxValues[21], 128);
assert.ok(rond.motion, "le cercle est animé");
assert.equal(rond.motion!.durationMs, 6000);
assert.equal(rond.motion!.frames.length, 120);
assert.equal(rond.motion!.frames[0].offsetMs, 0);
for (const frame of rond.motion!.frames) {
  assert.equal(frame.writes.length, 4, "pan et tilt de deux lyres");
  for (const write of frame.writes) assert.ok(write.value >= 0 && write.value <= 255);
}
// Les deux lyres sont décalées (spread 0,5) : à l'image 0, elles ne sont pas au même point.
const first = rond.motion!.frames[0].writes;
assert.notEqual(first[0].value, first[2].value);
// Le cercle boucle : la dernière image est proche de la première.
const last = rond.motion!.frames[119].writes;
assert.ok(Math.abs(last[0].value - first[0].value) <= 12);

// Spectre : teintes différentes d'un PAR à l'autre, animation de couleur seulement.
const spectre = resolveRecipe(getRecipe("couleur-spectre")!, DEFAULT_PARAMS, [par1, par2]);
assert.equal(spectre.motion!.durationMs, 8000);
assert.equal(spectre.motion!.frames.length, 64);
const frame0 = spectre.motion!.frames[0].writes;
assert.equal(frame0.length, 6, "R, V, B de deux PAR (le gradateur reste fixe)");
assert.notDeepEqual(frame0.slice(0, 3).map((w) => w.value), frame0.slice(3, 6).map((w) => w.value));

// Respiration : le gradateur (PAR 1) ou la couleur (PAR 2) monte et descend.
const souffle = resolveRecipe(getRecipe("couleur-respiration")!, DEFAULT_PARAMS, [par1, par2]);
const levels = souffle.motion!.frames.map((frame) => frame.writes[0].value);
assert.ok(Math.max(...levels) > Math.min(...levels) + 100);

// Autres univers : valeurs rangées dans dmxCommands, pas dans dmxValues.
const u2 = resolveRecipe(getRecipe("couleur-bleu")!, DEFAULT_PARAMS, [parOtherUniverse]);
assert.deepEqual(u2.dmxValues, {});
assert.ok(u2.dmxCommands.length > 0 && u2.dmxCommands.every((c) => c.universe === 2));

// Aucun projecteur compatible : rien n'est écrit.
const rien = resolveRecipe(cercle, DEFAULT_PARAMS, [par1]);
assert.equal(rien.usedFixtureIds.length, 0);
assert.equal(rien.channelCount, 0);
assert.equal(rien.motion, undefined);

// Sécurité : quelle que soit la recette, aucun canal hors liste blanche n'est écrit
// (ni reset, ni mode, ni gobo, ni prisme, ni roue) et rien n'atteint le laser.
const parc = [par1, par2, lyre, laser, fixture("Lyre RVB", 61, ["pan", "tilt", "dimmer", "red", "green", "blue", "white", "amber", "uv", "strobe", "speed", "reset"], { category: "lyre_wash" })];
const forbidden = new Set<number>();
for (const f of parc) {
  f.channels.forEach((channel) => {
    if (!WRITTEN_TYPES.has(String(channel.type))) forbidden.add(Number(f.startAddress) + channel.channel - 1);
  });
}
for (const recipe of RECIPES) {
  const resolved = resolveRecipe(recipe, DEFAULT_PARAMS, parc);
  const touched = [
    ...Object.keys(resolved.dmxValues).map(Number),
    ...(resolved.motion?.frames.flatMap((frame) => frame.writes.map((write) => write.channel)) ?? []),
  ];
  for (const channel of touched) {
    assert.ok(!forbidden.has(channel), `${recipe.id} écrit le canal interdit ${channel}`);
    assert.ok(channel < 41 || channel > 43, `${recipe.id} touche le laser (canal ${channel})`);
  }
  for (const value of Object.values(resolved.dmxValues)) assert.ok(value >= 0 && value <= 255);
}

// Blanc : le canal blanc s'allume avec un blanc franc, et reste à zéro avec une autre couleur.
const rgbw = fixture("PAR RGBW", 81, ["dimmer", "red", "green", "blue", "white", "amber", "uv"]);
assert.equal(resolveRecipe(getRecipe("couleur-blanc")!, DEFAULT_PARAMS, [rgbw]).dmxValues[85], 255);
const bleuRgbw = resolveRecipe(getRecipe("couleur-bleu")!, DEFAULT_PARAMS, [rgbw]).dmxValues;
assert.deepEqual([bleuRgbw[85], bleuRgbw[86], bleuRgbw[87]], [0, 0, 0]);

console.log("lookRecipes.resolve tests OK");
