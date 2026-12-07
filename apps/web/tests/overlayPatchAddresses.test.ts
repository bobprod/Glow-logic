// Programmer doit piloter le numéro DMX du patch, pas celui de la fiche enregistrée.
import assert from "node:assert/strict";
import { normalizeFixtureRecord, overlayPatchAddresses } from "../src/store/slices/smartModeSlice";

const fiche = normalizeFixtureRecord({ id: 2, name: "LED Par Light", startAddress: 1, universe: 1, channels: [{ channel: 1, name: "Rouge" }] });
const node = { type: "fixtureNode", data: { fixtureId: 2, startAddress: 41, universe: 1 } };

// Le numéro du patch (41) remplace celui de la fiche (1)
const [aligned] = overlayPatchAddresses([fiche], [node]);
assert.equal(aligned.startAddress, 41);
assert.equal(aligned.start_address, 41);

// Sans changement, on renvoie le même tableau (pas de rendu inutile)
const same = [aligned];
assert.equal(overlayPatchAddresses(same, [node]), same);

// Pas de nœud : rien ne bouge. Nœud d'un autre projecteur : rien ne bouge.
const list = [fiche];
assert.equal(overlayPatchAddresses(list, []), list);
assert.equal(overlayPatchAddresses(list, [{ type: "fixtureNode", data: { fixtureId: 9, startAddress: 5 } }]), list);

console.log("overlayPatchAddresses: OK");
