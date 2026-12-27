// Ce qui sort vraiment en Art-Net, mesuré sur un vrai serveur. Exécution : `npm run test:sortie`.
//
// Une panne déjà connue mais pas encore réparée porte le numéro de sa tâche. Elle ne fait pas échouer la suite,
// mais le jour où elle est réparée, la suite échoue et demande de retirer ce numéro.
// Les pannes qui passent par l'écran sont dans apps/web/tests/sortie-artnet.spec.ts.
import assert, { AssertionError } from "node:assert/strict";
import Database from "better-sqlite3";
import type { Socket } from "socket.io-client";
import { attendre, demarrerBanc, pause, PARC, type Banc, type Fiche } from "./helpers/bancArtnet";

type Options = Parameters<typeof demarrerBanc>[0] & { panneTache?: number };
const FLUSH = 120; // plusieurs tours de la boucle d'envoi (25 ms)
let echecs = 0;
let connues = 0;

async function scenario(nom: string, options: Options, essai: (banc: Banc) => Promise<void>) {
  let banc: Banc | undefined;
  try {
    banc = await demarrerBanc(options);
    await essai(banc);
    if (options.panneTache) {
      echecs += 1;
      console.error(`  ❌ ${nom}\n     Réparé : retirez « panneTache: ${options.panneTache} » de ce scénario.`);
    } else console.log(`  ✅ ${nom}`);
  } catch (error) {
    // Seul le constat (assert) peut être une panne connue ; une préparation ratée est toujours un échec.
    if (options.panneTache && error instanceof AssertionError) {
      connues += 1;
      console.log(`  🔶 ${nom}\n     Panne connue, tâche ${options.panneTache} : ${error.message.split("\n")[0]}`);
    } else {
      echecs += 1;
      console.error(`  ❌ ${nom}\n     ${(error as Error).message}`);
    }
  } finally {
    await banc?.arreter();
  }
}

const dmx = (socket: Socket, universe: number, channel: number, value: number) =>
  socket.emit("dmx_update", { universe, channel, value });

/** Ce que l'écran envoie pour un look « Rouge » posé sur le PAR seul. */
async function lookRougeSurPar(banc: Banc, socket: Socket, actif: boolean) {
  socket.emit("smart:trigger_scene", { pageId: 1, widgetId: 900, active: actif });
  dmx(socket, 1, 201, actif ? 255 : 0);
  dmx(socket, 1, 202, actif ? 255 : 0);
  await attendre("le rouge du PAR", () => banc.sortie(1, 202) === (actif ? 255 : 0));
  await pause(FLUSH);
}

const lireFiche = async (banc: Banc, id: number) =>
  (await banc.api<Fiche[]>("/api/fixtures")).body.find((fiche) => fiche.id === id)!;

async function main() {
  console.log("sortieArtnet : ce qui sort du serveur\n");

  await scenario("un look sur le PAR n'allume pas la lyre", { panneTache: 5 }, async (banc) => {
    await lookRougeSurPar(banc, await banc.socket(), true);
    assert.deepEqual([221, 222, 223].map((c) => banc.sortie(1, c)), [0, 0, 0], "la lyre s'allume ou se centre");
  });

  await scenario("éteindre ce look ne touche pas au RGB", { panneTache: 5 }, async (banc) => {
    const socket = await banc.socket();
    await lookRougeSurPar(banc, socket, true);
    await lookRougeSurPar(banc, socket, false);
    assert.deepEqual([211, 212, 213].map((c) => banc.sortie(1, c)), [0, 0, 0], "le RGB passe en blanc");
  });

  await scenario("le blackout coupe aussi l'univers 2", { panneTache: 6 }, async (banc) => {
    const socket = await banc.socket();
    dmx(socket, 2, 10, 180);
    await attendre("le canal 10 de l'univers 2", () => banc.sortie(2, 10) === 180);
    socket.emit("smart:blackout", { active: true });
    await pause(FLUSH);
    assert.equal(banc.sortie(2, 10), 0, "le canal 10 de l'univers 2 reste allumé");
  });

  await scenario("la fin du blackout rend la valeur d'avant", { panneTache: 6 }, async (banc) => {
    const socket = await banc.socket();
    dmx(socket, 1, 201, 77);
    await attendre("le dimmer à 77", () => banc.sortie(1, 201) === 77);
    socket.emit("smart:blackout", { active: true });
    await attendre("le noir", () => banc.sortie(1, 201) === 0);
    socket.emit("smart:blackout", { active: false });
    await pause(FLUSH);
    assert.equal(banc.sortie(1, 201), 77, "le dimmer ne revient pas à 77");
  });

  await scenario("le serveur suit l'adresse et l'univers du patch", {}, async (banc) => {
    const socket = await banc.socket();
    const { status } = await banc.api(`/api/fixtures/${banc.ids.par}/patch`, "PUT", { universe: 2, startAddress: 401 });
    assert.equal(status, 200);
    socket.emit("smart:zone_intensity", { groupName: "Master", value: 200 });
    await attendre("une sortie", () => banc.sortie(1, 223) === 200);
    await pause(FLUSH);
    assert.equal(banc.sortie(2, 401), 200, "la nouvelle adresse ne reçoit rien");
    assert.equal(banc.sortie(1, 201), 0, "l'ancienne adresse reçoit encore");
  });

  await scenario("un projecteur retiré du patch ne reçoit plus rien, et peut revenir", {}, async (banc) => {
    const socket = await banc.socket();
    await banc.api(`/api/fixtures/${banc.ids.par}/patch`, "PUT", { patched: false });
    socket.emit("smart:zone_intensity", { groupName: "Master", value: 200 });
    await attendre("une sortie", () => banc.sortie(1, 223) === 200);
    await pause(FLUSH);
    assert.equal(banc.sortie(1, 201), 0, "le projecteur retiré s'allume");
    const retire = await lireFiche(banc, banc.ids.par);
    assert.equal(retire.patched, false);
    assert.equal(retire.start_address, 201, "le retrait a changé l'adresse");
    await banc.api(`/api/fixtures/${banc.ids.par}/patch`, "PUT", { patched: true });
    socket.emit("smart:zone_intensity", { groupName: "Master", value: 100 });
    await attendre("le retour du PAR", () => banc.sortie(1, 201) === 100);
  });

  await scenario("un laser sur l'univers 2 reste bloqué, sans bloquer l'univers 1", {}, async (banc) => {
    const socket = await banc.socket();
    const laser = await banc.api("/api/fixtures", "POST", { ...PARC.par, name: "Laser", startAddress: 50, universe: 2 });
    dmx(socket, 1, 50, 90);
    dmx(socket, 2, 50, 90);
    dmx(socket, 2, 60, 90);
    await attendre("les canaux libres", () => banc.sortie(1, 50) === 90 && banc.sortie(2, 60) === 90);
    assert.equal(banc.sortie(2, 50), 0, "le laser reçoit du DMX");
    // Déplacé : la nouvelle adresse est protégée tout de suite, sans délai.
    await banc.api(`/api/fixtures/${laser.body.id}/patch`, "PUT", { startAddress: 70 });
    dmx(socket, 2, 70, 90);
    dmx(socket, 2, 80, 90);
    await attendre("le canal témoin", () => banc.sortie(2, 80) === 90);
    assert.equal(banc.sortie(2, 70), 0, "le laser déplacé reçoit du DMX");
  });

  await scenario("chaque changement de patch prévient les autres navigateurs", {}, async (banc) => {
    const autre = await banc.socket();
    let annonces = 0;
    autre.on("patch_changed", () => { annonces += 1; });
    await banc.api(`/api/fixtures/${banc.ids.par}/patch`, "PUT", { universe: 2 });
    await attendre("l'annonce", () => annonces === 1);
    const fiche = await lireFiche(banc, banc.ids.par);
    assert.equal(fiche.universe, 2);
    assert.equal(fiche.start_address, 201);
  });

  await scenario("la route du patch refuse les valeurs hors limites", {}, async (banc) => {
    const route = `/api/fixtures/${banc.ids.par}/patch`;
    for (const corps of [{ universe: 0 }, { universe: 1.5 }, { startAddress: 513 }, { startAddress: "12" }, { name: " " }, { patched: "non" }]) {
      assert.equal((await banc.api(route, "PUT", corps)).status, 400, JSON.stringify(corps));
    }
    assert.equal((await banc.api("/api/fixtures/9999/patch", "PUT", { universe: 1 })).status, 404);
  });

  await scenario("modifier une fiche sans donner d'adresse garde son patch", {}, async (banc) => {
    await banc.api(`/api/fixtures/${banc.ids.par}/patch`, "PUT", { universe: 3, startAddress: 300 });
    await banc.api("/api/fixtures", "POST", { id: banc.ids.par, name: "PAR renommé", channels: PARC.par.channels });
    const fiche = await lireFiche(banc, banc.ids.par);
    assert.deepEqual([fiche.name, fiche.universe, fiche.start_address], ["PAR renommé", 3, 300]);
  });

  await scenario("une ancienne base est reprise, et son patch signalé comme jamais enregistré", {
    sansParc: true,
    preparerBase: (fichier) => {
      const base = new Database(fichier);
      base.exec(`CREATE TABLE fixtures (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, manufacturer TEXT, channels TEXT NOT NULL,
        total_channels INTEGER NOT NULL DEFAULT 0, notes TEXT, start_address INTEGER NOT NULL DEFAULT 1, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
      base.prepare("INSERT INTO fixtures (name, channels, total_channels, start_address) VALUES (?, ?, ?, ?)")
        .run("Ancien PAR", JSON.stringify(PARC.par.channels), 4, 33);
      base.close();
    },
  }, async (banc) => {
    const [avant] = (await banc.api<Fiche[]>("/api/fixtures")).body;
    assert.deepEqual([avant.universe, avant.start_address, avant.patched, avant.patchSaved], [1, 33, true, false]);
    await banc.api(`/api/fixtures/${avant.id}/patch`, "PUT", { startAddress: 34 });
    const [apres] = (await banc.api<Fiche[]>("/api/fixtures")).body;
    assert.deepEqual([apres.universe, apres.start_address, apres.patchSaved], [1, 34, true]);
  });

  await scenario("l'analyse IA des projets trouve son module", {}, async (banc) => {
    const { body } = await banc.api("/api/projects/health/ai", "POST");
    assert.doesNotMatch(String(body.details ?? ""), /Cannot find module/);
  });

  console.log(`\n${echecs === 0 ? "OK" : "ÉCHEC"} : ${echecs} échec(s), ${connues} panne(s) connue(s) en attente.`);
  process.exit(echecs === 0 ? 0 : 1);
}

void main();
