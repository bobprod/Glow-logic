// Lancer : npm run test:unit (tests/run-all.ts)
import assert from "node:assert/strict";
import { PatchSync, type PatchNode, type PatchUpdate, type SendResult, type ServerFixture } from "../src/lib/patchServer";

const fiche = (id: number, patch: Partial<ServerFixture> = {}): ServerFixture =>
  ({ id, name: `P${id}`, universe: 1, start_address: id * 10, patched: true, patchSaved: true, ...patch });
const noeud = (id: number, data: Record<string, unknown> = {}): PatchNode =>
  ({ id: `fixture-${id}`, data: { fixtureId: id, fixtureName: `P${id}`, label: `P${id}`, universe: 1, startAddress: id * 10, ...data } });

function banc(reponse: SendResult = "ok") {
  const envois: Array<[number, PatchUpdate]> = [];
  const problemes: string[] = [];
  const etat = { reponse, pendant: () => {} };
  const sync = new PatchSync(async (id, update) => {
    envois.push([id, update]);
    etat.pendant();
    return etat.reponse;
  }, (probleme) => problemes.push(probleme));
  return { sync, envois, problemes, etat };
}

async function main() {
  {
    const { sync, envois } = banc();
    sync.nodesChanged([noeud(1, { startAddress: 99 })]);
    await sync.flush();
    assert.deepEqual(envois, [], "rien ne part avant la première lecture : un vieux navigateur n'écrase pas le serveur");
    const lu = sync.reconcile([fiche(1, { universe: 2, name: "Face" })], [noeud(1, { startAddress: 99, channel: 99 })], sync.beginRead());
    assert.deepEqual(lu.nodes[0].data, { fixtureId: 1, fixtureName: "Face", label: "Face", universe: 2, startAddress: 10, channel: 10 });
    await sync.flush();
    assert.deepEqual(envois, [], "prendre les valeurs du serveur ne renvoie rien");
  }
  {
    const { sync, envois } = banc();
    const lu = sync.reconcile([fiche(1, { patchSaved: false })], [noeud(1, { universe: 3, startAddress: 200 })], sync.beginRead());
    assert.equal(lu.nodes[0].data?.universe, 3, "fiche jamais enregistrée : le patch de ce navigateur est gardé");
    await sync.flush();
    assert.deepEqual(envois, [[1, { universe: 3, startAddress: 200 }]], "et il part au serveur");
  }
  {
    const { sync, envois } = banc();
    const nodes = sync.reconcile([fiche(1), fiche(2)], [noeud(1), noeud(2)], sync.beginRead()).nodes;
    const debut = sync.beginRead();
    sync.nodesChanged([noeud(1, { universe: 2 }), nodes[1]]);
    const lu = sync.reconcile([fiche(1), fiche(2, { start_address: 77 })], [noeud(1, { universe: 2 }), nodes[1]], debut);
    assert.equal(lu.nodes[0].data?.universe, 2, "une lecture ancienne n'annule pas un réglage en attente");
    assert.equal(lu.nodes[1].data?.startAddress, 77, "les autres projecteurs suivent le serveur");
    await sync.flush();
    assert.deepEqual(envois, [[1, { universe: 2 }]]);
    const tardif = sync.reconcile([fiche(1)], [noeud(1, { universe: 2 })], debut);
    assert.equal(tardif.nodes[0].data?.universe, 2, "ni un réglage envoyé pendant la lecture");
  }
  {
    const { sync, envois } = banc();
    sync.reconcile([fiche(1)], [noeud(1)], sync.beginRead());
    sync.nodesChanged([]);
    sync.remove(1);
    await sync.flush();
    assert.deepEqual(envois, [[1, { patched: false }]]);
    const lu = sync.reconcile([fiche(1, { patched: false })], [noeud(1)], sync.beginRead());
    assert.deepEqual([lu.nodes.length, lu.patchedIds.size], [0, 0], "retiré partout, même si c'était le dernier");
    sync.nodesChanged([noeud(1)]);
    await sync.flush();
    assert.deepEqual(envois[1], [1, { patched: true }], "Ctrl+Z le remet sur le serveur");
  }
  {
    const { sync, envois, etat } = banc();
    sync.reconcile([fiche(1)], [noeud(1)], sync.beginRead());
    sync.remove(1);
    etat.pendant = () => { etat.pendant = () => {}; sync.nodesChanged([noeud(1)]); };
    await sync.flush();
    await sync.flush();
    assert.deepEqual(envois, [[1, { patched: false }], [1, { patched: true }]], "Ctrl+Z pendant l'envoi du retrait");
  }
  {
    const { sync, envois, problemes, etat } = banc("offline");
    sync.reconcile([fiche(1)], [noeud(1)], sync.beginRead());
    sync.nodesChanged([noeud(1, { startAddress: 50 })]);
    await sync.flush();
    assert.deepEqual(problemes, ["offline"]);
    etat.reponse = "ok";
    const lu = sync.reconcile([fiche(1)], [noeud(1, { startAddress: 50 })], sync.beginRead());
    assert.equal(lu.nodes[0].data?.startAddress, 50, "hors ligne : le réglage est gardé");
    await sync.flush();
    assert.deepEqual(envois[1], [1, { startAddress: 50 }], "et repart au retour du serveur");
  }
  {
    const { sync, problemes } = banc("refused");
    sync.reconcile([fiche(1)], [noeud(1)], sync.beginRead());
    sync.nodesChanged([noeud(1, { universe: 9 })]);
    await sync.flush();
    assert.deepEqual(problemes, ["refused"]);
    const lu = sync.reconcile([fiche(1)], [noeud(1, { universe: 9 })], sync.beginRead());
    assert.equal(lu.nodes[0].data?.universe, 1, "refusé : la valeur du serveur revient");
  }
  {
    const { sync, envois } = banc();
    const debut = sync.beginRead();
    sync.place(5);
    sync.nodesChanged([noeud(5, { universe: 2 })]);
    const lu = sync.reconcile([], [noeud(5, { universe: 2 })], debut);
    assert.deepEqual([...lu.newerIds], [5], "projecteur posé pendant une lecture : il reste");
    await sync.flush();
    assert.deepEqual(envois, [[5, { name: "P5", universe: 2, startAddress: 50, patched: true }]]);
    sync.reconcile([], [noeud(5)], sync.beginRead());
    await sync.flush();
    assert.equal(envois.length, 1, "fiche supprimée ailleurs : plus rien ne part");
  }
  console.log("patchServer.test.ts OK");
}

main().catch((error) => { console.error(error); process.exit(1); });
