// Tests de la machine à modes (phase 3). Exécuté par `npm run test:mode`.
import assert from "node:assert/strict";
import {
  createModeState,
  requestMode,
  onBar,
  setOverride,
  takeover,
  effectiveMode,
} from "../core/modeMachine";

// 1. État initial : MANUAL, aucune surcharge, aucune prise de main.
{
  const s = createModeState();
  assert.equal(s.mode, "MANUAL");
  assert.equal(effectiveMode(s), "MANUAL");
}

// 2. Un changement demandé n'est PAS appliqué tout de suite : il attend la mesure suivante.
{
  let s = createModeState("MANUAL");
  s = onBar(s, 1);
  s = requestMode(s, "DJ_AUTO");
  assert.equal(s.mode, "MANUAL", "pas de changement au milieu de la mesure");
  assert.equal(s.pending, "DJ_AUTO");
  s = onBar(s, 2);
  assert.equal(s.mode, "DJ_AUTO", "appliqué à la mesure suivante");
  assert.equal(s.pending, null);
}

// 3. Demander le mode déjà actif annule la demande en attente.
{
  let s = createModeState("DJ_AUTO");
  s = requestMode(s, "MANUAL");
  s = requestMode(s, "DJ_AUTO");
  assert.equal(s.pending, null);
}

// 4. Mode inconnu : erreur explicite.
{
  assert.throws(() => requestMode(createModeState(), "FOO" as never), /mode inconnu/);
}

// 5. BLACKOUT prime sur tout, puis se retire.
{
  let s = createModeState("DJ_AUTO");
  s = setOverride(s, "BLACKOUT");
  assert.equal(effectiveMode(s), "BLACKOUT");
  s = setOverride(s, "NONE");
  assert.equal(effectiveMode(s), "DJ_AUTO");
}

// 6. PANIC prime aussi sur le mode.
{
  const s = setOverride(createModeState("DJ_AUTO"), "PANIC");
  assert.equal(effectiveMode(s), "PANIC");
}

// 7. Prise de main en DJ_AUTO : MANUAL pendant N mesures, puis DJ_AUTO reprend.
{
  let s = createModeState("DJ_AUTO");
  s = onBar(s, 10);
  s = takeover(s, 2); // actif jusqu'à la mesure 12 incluse
  assert.equal(effectiveMode(s), "MANUAL");
  s = onBar(s, 11);
  assert.equal(effectiveMode(s), "MANUAL");
  s = onBar(s, 12);
  assert.equal(effectiveMode(s), "MANUAL");
  s = onBar(s, 13);
  assert.equal(effectiveMode(s), "DJ_AUTO", "la prise de main a expiré");
  assert.equal(s.takeoverUntilBar, null);
}

// 8. La prise de main ne change pas le mode mémorisé, seulement l'effectif.
{
  let s = onBar(createModeState("DJ_AUTO"), 5);
  s = takeover(s, 4);
  assert.equal(s.mode, "DJ_AUTO");
  assert.equal(effectiveMode(s), "MANUAL");
}

// 9. La prise de main ne s'applique pas hors DJ_AUTO (en MANUAL, rien à reprendre).
{
  let s = onBar(createModeState("MANUAL"), 3);
  s = takeover(s, 2);
  assert.equal(effectiveMode(s), "MANUAL");
}

// 10. Nombre de mesures invalide : refusé.
{
  assert.throws(() => takeover(createModeState(), 0), /invalide/);
  assert.throws(() => takeover(createModeState(), 1.5), /invalide/);
}

// 11. Le passage DJ_AUTO → AMBIENT est aussi quantifié à la mesure.
{
  let s = onBar(createModeState("DJ_AUTO"), 1);
  s = requestMode(s, "AMBIENT");
  assert.equal(effectiveMode(s), "DJ_AUTO");
  s = onBar(s, 2);
  assert.equal(effectiveMode(s), "AMBIENT");
}

console.log("modeMachine : OK (11 groupes de tests)");
