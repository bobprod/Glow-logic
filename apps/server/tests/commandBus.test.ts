import assert from "node:assert/strict";

// ============================================================
// commandBus — smoke test du bus de commandes (PHASE 1)
// ------------------------------------------------------------
// - une commande dangereuse venant d'une IA/API est bloquée, aucun DMX ne sort ;
// - le blackout est prioritaire : jamais bloqué par la Safety Gate et
//   appliqué immédiatement (sans attendre la boucle de 25 ms) ;
// - schéma invalide => refus propre, aucun effet de bord.
// Exécution : `npm run test:bus` (base temporaire via test-env).
// ============================================================

process.env.NODE_ENV = process.env.NODE_ENV || "test";

import { dispatch } from "../core/commandBus";
import { journal } from "../core/journal";
import { dmxRouter } from "../services/dmxRouter";
import { getSafetyState, setOperatorRole } from "../services/safetyGate";

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`  ❌ ${name}\n     ${(err as Error).message}`);
  }
}

// La base de test est partagée entre processus : on fixe le rôle explicitement.
setOperatorRole("beginner");

console.log("commandBus — smoke test\n");

check("(a) commande valide : dmx.set écrit le canal et renvoie les mises à jour", () => {
  const result = dispatch({ type: "dmx.set", payload: { universe: 1, channel: 30, value: 77 } }, "manual");
  assert.equal(result.success, true, result.reason);
  assert.equal(result.blocked, false);
  assert.deepEqual(result.dmxUpdates, [{ universe: 1, channel: 30, value: 77 }]);
  dmxRouter.flushNow();
  assert.equal(dmxRouter.getLiveUniverse(1)[30], 77);
});

check("(b) schéma invalide : refus propre, pas de blocage sécurité, pas d'effet", () => {
  const result = dispatch({ type: "resolume.action", payload: { action: "n-importe-quoi" } }, "manual");
  assert.equal(result.success, false);
  assert.equal(result.blocked, false);
  assert.equal(result.reason, "Action Resolume invalide");
  assert.deepEqual(result.dmxUpdates, []);
});

check("(c) type inconnu sans hazard : refusé avec le message historique", () => {
  const result = dispatch({ type: "truc.inconnu" }, "manual");
  assert.equal(result.success, false);
  assert.equal(result.reason, "Action inconnue: truc.inconnu");
});

check("(d) commande dangereuse venant d'une IA : bloquée, aucune sortie DMX", () => {
  dmxRouter.setChannel(1, 31, 0);
  dmxRouter.flushNow();
  const result = dispatch({ type: "dmx.set", hazard: "laser", payload: { universe: 1, channel: 31, value: 200 } }, "ai");
  assert.equal(result.blocked, true);
  assert.equal(result.success, false);
  assert.deepEqual(result.dmxUpdates, []);
  dmxRouter.flushNow();
  assert.equal(dmxRouter.getLiveUniverse(1)[31], undefined, "le canal dangereux ne doit pas être écrit");
});

check("(e) commande dangereuse venant d'une API : bloquée", () => {
  const result = dispatch({ type: "pyro.fire", payload: {} }, "api");
  assert.equal(result.blocked, true);
  assert.equal(result.success, false);
});

check("(f) rôle débutant : une fonction dangereuse manuelle reste bloquée", () => {
  assert.equal(getSafetyState().operatorRole, "beginner");
  const result = dispatch({ type: "drone.move", hazard: "drone", payload: {} }, "manual");
  assert.equal(result.blocked, true);
  assert.equal(result.success, false);
});

check("(g) blackout prioritaire : jamais bloqué, même depuis une IA", () => {
  const result = dispatch({ type: "system.blackout", payload: { active: true } }, "ai");
  assert.equal(result.blocked, false);
  assert.equal(result.success, true, result.reason);
});

check("(h) blackout prioritaire : appliqué immédiatement, après une écriture en attente", () => {
  dispatch({ type: "dmx.set", payload: { universe: 1, channel: 6, value: 200 } }, "manual");
  const result = dispatch({ type: "system.blackout", payload: { active: true } }, "manual");
  assert.equal(result.success, true, result.reason);
  assert.ok(result.dmxUpdates.length > 0, "le blackout doit produire des mises à jour");
  // Sans flushNow() explicite : le blackout force l'envoi immédiat.
  for (const update of result.dmxUpdates) {
    assert.equal(update.value, 0);
    assert.equal(dmxRouter.getLiveUniverse(update.universe)[update.channel] ?? 0, 0, `canal ${update.channel} non noir`);
  }
});

check("(i) journal : chaque dispatch est consigné avec son origine", () => {
  dispatch({ type: "dmx.set", payload: { universe: 1, channel: 40, value: 1 } }, "midi");
  const last = journal.recent(1)[0];
  assert.equal(last.type, "dmx.set");
  assert.equal(last.origine, "midi");
  assert.equal(last.success, true);
});

setOperatorRole("beginner");

console.log(failures === 0 ? "\n✅ commandBus : tous les checks passent" : `\n❌ commandBus : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
