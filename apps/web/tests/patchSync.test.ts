// Chaque fiche de la base doit avoir un nœud sur le Patch (sinon elle est invisible dans la fenêtre Patch).
import assert from "node:assert/strict";
import { canonicalizeFixtureNodeIds, legacyPlaceholderNodeIds, missingFixtureNodes, orphanFixtureNodeIds, type SyncFixture } from "../src/lib/patchSync";

const fiche = (id: number, name: string, startAddress: number): SyncFixture => ({
  id, name, universe: 1, startAddress, totalChannels: 7, channels: [{ channel: 1, name: "Dimmer" }],
});

// Aucune fiche : rien à créer
assert.deepEqual(missingFixtureNodes([], []), []);

// Patch vide (le nœud par défaut ne compte pas) : toutes les fiches reçoivent un nœud
const fixtures = [fiche(2, "LED Par Light", 41), fiche(5, "LED Par Light 1", 8)];
const created = missingFixtureNodes(fixtures, [{ id: "dmx-1", type: "dmxOutput" }]);
assert.equal(created.length, 2);
assert.equal(created[0].id, "fixture-2");
assert.equal(created[0].data.fixtureId, 2);
assert.equal(created[0].data.startAddress, 41);
assert.equal(created[1].data.fixtureId, 5);

// Une fiche déjà liée à un nœud n'est pas recréée
const linked = missingFixtureNodes(fixtures, [{ id: "fixture-2", type: "fixtureNode", data: { fixtureId: 2 } }]);
assert.deepEqual(linked.map((n) => n.data.fixtureId), [5]);

// Relancer la fonction sur ses propres résultats ne crée rien (pas de boucle)
assert.deepEqual(missingFixtureNodes(fixtures, created), []);

// Position : grille de 6 colonnes
const many = Array.from({ length: 7 }, (_, i) => fiche(100 + i, `P${i}`, 1 + i * 7));
const grid = missingFixtureNodes(many, []);
assert.deepEqual(grid[0].position, { x: 120, y: 120 });
assert.deepEqual(grid[6].position, { x: 120, y: 230 });

// Fiche supprimée en base : son nœud est repéré pour être retiré du Patch
const withOrphan = [{ id: "fixture-99", type: "fixtureNode", data: { fixtureId: 99 } }, { id: "fixture-2", type: "fixtureNode", data: { fixtureId: 2 } }];
assert.deepEqual(orphanFixtureNodeIds(fixtures, withOrphan), ["fixture-99"]);
// Liste de fiches vide (chargement raté ou base vide) : on ne retire rien
assert.deepEqual(orphanFixtureNodeIds([], withOrphan), []);

// Ancien « PAR LED 1 » fictif (dmx-1, sans fiche) : repéré. Un vrai projecteur lié à une fiche ne l'est jamais.
assert.deepEqual(legacyPlaceholderNodeIds([{ id: "dmx-1", type: "dmxOutput" }, { id: "fixture-2", type: "fixtureNode", data: { fixtureId: 2 } }]), ["dmx-1"]);
assert.deepEqual(legacyPlaceholderNodeIds([{ id: "dmx-1", type: "dmxOutput", data: { fixtureId: 2 } }]), []);

// Anciens ids horodatés : le nœud reprend l'id de sa fiche, ses liens suivent, le reste ne bouge pas.
const legacy = [
  { id: "slider-1", type: "sliderInput" },
  { id: "fixture-1766361600000", type: "fixtureNode", data: { fixtureId: 2, startAddress: 41 } },
  { id: "fixture-1766361600001-0", type: "fixtureNode", data: { fixtureId: 5 } },
];
const wires = [{ id: "e1", source: "slider-1", target: "fixture-1766361600000" }];
const canonical = canonicalizeFixtureNodeIds(legacy, wires);
assert.deepEqual(canonical.nodes.map((n) => n.id), ["slider-1", "fixture-2", "fixture-5"]);
assert.deepEqual(canonical.nodes[1].data, { fixtureId: 2, startAddress: 41 });
assert.deepEqual(canonical.edges, [{ id: "e1", source: "slider-1", target: "fixture-2" }]);
// Déjà à jour : mêmes tableaux (pas de boucle de rendu)
assert.equal(canonicalizeFixtureNodeIds(canonical.nodes, canonical.edges).nodes, canonical.nodes);
// Deux nœuds sur la même fiche : le premier prend l'id, l'autre garde le sien (jamais d'id en double)
const twice = [{ id: "fixture-111", type: "fixtureNode", data: { fixtureId: 2 } }, { id: "fixture-222", type: "fixtureNode", data: { fixtureId: 2 } }];
assert.deepEqual(canonicalizeFixtureNodeIds(twice, []).nodes.map((n) => n.id), ["fixture-2", "fixture-222"]);

console.log("patchSync: OK");
