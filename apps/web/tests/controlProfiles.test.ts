import assert from "node:assert/strict";
import { idsOfFamily, modulesForFixture, planSelection, type FixtureLike } from "../src/lib/controlProfiles";

const ch = (...types: string[]) => types.map((type) => ({ type }));

const par: FixtureLike = { nodeId: "par1", name: "Test PAR RGB", channels: ch("dimmer", "red", "green", "blue") };
const par2: FixtureLike = { nodeId: "par2", name: "PAR LED 2", channels: ch("dimmer", "red", "green", "blue", "strobe") };
const lyre: FixtureLike = {
  nodeId: "ly1",
  name: "Beam Mini 150W Spot",
  category: "lyre_spot",
  channels: ch("pan", "tilt", "dimmer", "strobe", "color_wheel", "gobo", "prism", "mode"),
};
const lyre2: FixtureLike = { ...lyre, nodeId: "ly2" };
const laser: FixtureLike = { nodeId: "la1", name: "Laser RGB", channels: ch("dimmer", "mode", "pattern") };

// PAR : couleur + (strobe si présent) ; pas de mouvement.
assert.deepEqual(modulesForFixture(par), ["color"]);
assert.deepEqual(modulesForFixture(par2), ["color", "strobe"]);

// Lyre spot : mouvement, roue, gobo, optiques (prisme), strobe, avancé (canal « mode »).
assert.deepEqual(modulesForFixture(lyre), ["movement", "colorWheel", "gobo", "optics", "strobe", "advanced"]);

// Laser seul : armement obligatoire.
assert.ok(modulesForFixture(laser).includes("arming"));

// Aucune sélection.
assert.equal(planSelection([]).mode, "none");

// Un seul projecteur.
const single = planSelection([lyre]);
assert.equal(single.mode, "single");
assert.deepEqual(single.modules, modulesForFixture(lyre));

// Même famille : intersection (le strobe n'est pas sur tous les PAR).
const homo = planSelection([par, par2]);
assert.equal(homo.mode, "homogeneous");
assert.deepEqual(homo.modules, ["color"]);
assert.deepEqual(homo.partialModules, ["strobe"]);

// Sélection mixte PAR + lyres : pas de mouvement dans le commun, mais signalé en partiel.
const mixed = planSelection([par2, par, lyre, lyre2]);
assert.equal(mixed.mode, "mixed");
assert.ok(!mixed.modules.includes("movement"));
assert.ok(mixed.partialModules.includes("movement"));
assert.ok(mixed.partialModules.includes("gobo"));
assert.deepEqual(mixed.families.map((f) => [f.id, f.count]).sort(), [["lyre_spot", 2], ["par_led", 2]]);
assert.deepEqual(idsOfFamily(mixed, "lyre_spot"), ["ly1", "ly2"]);

// Laser dans une sélection mixte : exclu des commandes groupées.
const withLaser = planSelection([par, laser]);
assert.deepEqual(withLaser.excluded, ["la1"]);
assert.ok(!withLaser.modules.includes("arming"));
assert.equal(withLaser.mode, "homogeneous");

// Seulement des familles à armer : mode « hazard ».
assert.equal(planSelection([laser, { ...laser, nodeId: "la2" }]).mode, "hazard");

// Famille corrigée à la main : prime sur l'inférence.
const forced: FixtureLike = { nodeId: "x", name: "Truc inconnu", category: "par_led", channels: ch("red", "green", "blue") };
assert.deepEqual(modulesForFixture(forced), ["color"]);

console.log("controlProfiles tests OK");
