// Plan d'adresses pour l'ajout de projecteurs (fonctions pures).
import assert from "node:assert/strict";
import { findFreeBlock, nextNameIndex, planAddresses, type BusyFixture } from "../src/lib/addressPlan";

// Patch vide : on commence à 1
assert.equal(findFreeBlock([], 1, 6), 1);

// Un bloc occupé 1-6 : le suivant commence à 7
const busy: BusyFixture[] = [{ universe: 1, startAddress: 1, totalChannels: 6, name: "Face 1" }];
assert.equal(findFreeBlock(busy, 1, 6), 7);

// Un trou trop petit est sauté (trou de 3 canaux entre 1-3 et 7-9, besoin de 6)
const holes: BusyFixture[] = [
  { universe: 1, startAddress: 1, totalChannels: 3 },
  { universe: 1, startAddress: 7, totalChannels: 3 },
];
assert.equal(findFreeBlock(holes, 1, 3), 4, "le trou de 3 convient pour 3");
assert.equal(findFreeBlock(holes, 1, 6), 10, "le trou de 3 ne convient pas pour 6");

// Un autre univers n'est pas concerné
assert.equal(findFreeBlock(busy, 2, 6), 1);

// Plus de place : null
assert.equal(findFreeBlock([{ universe: 1, startAddress: 1, totalChannels: 512 }], 1, 1), null);

// Numérotation à la suite
assert.equal(nextNameIndex(busy, "Face"), 2);
assert.equal(nextNameIndex(busy, "Fond"), 1);
assert.equal(nextNameIndex([{ universe: 1, startAddress: 1, totalChannels: 1, name: "face 4" }], "Face"), 5, "insensible à la casse");

// Plan complet : 4 PAR de 6 canaux
const plan = planAddresses([], "Face", 6, 4);
assert.ok(plan);
assert.deepEqual(plan!.starts, [1, 7, 13, 19]);
assert.equal(plan!.last, 24);
assert.deepEqual(plan!.names, ["Face 1", "Face 2", "Face 3", "Face 4"]);

// Débordement de l'univers 1 : bascule sur l'univers 2
const full: BusyFixture[] = [{ universe: 1, startAddress: 1, totalChannels: 510 }];
const spill = planAddresses(full, "Face", 6, 2);
assert.equal(spill!.universe, 2);
assert.equal(spill!.first, 1);

// Rien ne tient du tout
assert.equal(planAddresses([], "Face", 600, 1), null);
assert.equal(planAddresses([], "Face", 6, 0), null);

console.log("addressPlan: OK");
