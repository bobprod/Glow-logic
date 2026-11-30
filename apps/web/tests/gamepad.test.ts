// ─────────────────────────────────────────────────────────────────────────
// gamepad.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:gamepad  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  ASSIGNABLE_BUTTONS,
  ButtonEdgeTracker,
  DEFAULT_GAMEPAD_CONFIG,
  FINE_DIVISOR,
  PanTiltIntegrator,
  actionFor,
  axisCommand,
  gamepadWarning,
  joinPosition16,
  nextTriggerState,
  normalizeGamepadConfig,
  scaledCommand,
  splitPosition16,
  stickCurve,
} from "../src/lib/gamepad";

let failures = 0;
function test(label: string, fn: () => void): void {
  try {
    fn();
    console.log(`✅ ${label}`);
  } catch (err) {
    failures++;
    console.log(`❌ ${label} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Fabrique 16 boutons « relâchés » avec quelques-uns enfoncés (par index).
function buttons(down: number[] = [], triggers: Record<number, number> = {}) {
  return Array.from({ length: 16 }, (_, i) => ({
    pressed: down.includes(i),
    value: triggers[i] ?? (down.includes(i) ? 1 : 0),
  }));
}
const IDX = { a: 0, b: 1, l2: 6, r2: 7, up: 12 };

// ─── Courbe des sticks ───────────────────────────────────────────────────
test("Zone morte : rien sous 0,12, même légèrement dessus ça reste doux", () => {
  assert.equal(stickCurve(0.1, 0.12), 0);
  assert.equal(stickCurve(-0.12, 0.12), 0);
  assert.ok(stickCurve(0.2, 0.12) > 0 && stickCurve(0.2, 0.12) < 0.02);
});

test("Courbe quadratique : pleine poussée = 1, signe conservé", () => {
  assert.equal(stickCurve(1, 0.12), 1);
  assert.equal(stickCurve(-1, 0.12), -1);
  // Mi-course (stick à 0,56, zone morte 0,12 retirée) = 0,5² = 0,25 : bien plus
  // lent que linéaire, c'est ce qui donne la précision au centre.
  assert.ok(Math.abs(stickCurve(0.56, 0.12) - 0.25) < 1e-9);
});

test("Entrées aberrantes : NaN et valeurs hors plage sont bornées", () => {
  assert.equal(stickCurve(NaN, 0.12), 0);
  assert.equal(stickCurve(5, 0.12), 1);
  assert.equal(stickCurve(0.5, 5), stickCurve(0.5, 0.9)); // deadzone bornée à 0,9
});

test("Stick fin : ÷8 par rapport au grossier", () => {
  const coarse = axisCommand(1, 0, 0.12);
  const fine = axisCommand(0, 1, 0.12);
  assert.equal(coarse, 1);
  assert.equal(fine, 1 / FINE_DIVISOR);
});

test("Mode précision : ralentit, jamais plus rapide", () => {
  assert.equal(scaledCommand(1, false, 0.25), 1);
  assert.equal(scaledCommand(1, true, 0.25), 0.25);
  assert.equal(scaledCommand(1, true, 5), 1); // facteur borné à 1
  assert.equal(scaledCommand(-0.5, true, 0.25), -0.125);
});

// ─── Intégration pan/tilt ────────────────────────────────────────────────
test("Pleine poussée : course complète en sweepSeconds", () => {
  const integ = new PanTiltIntegrator();
  integ.seed("f1", 0);
  let pos = 0;
  for (let i = 0; i < 150; i++) pos = integ.advance("f1", 1, 3, 0.02); // 3 s à 50 Hz
  assert.ok(Math.abs(pos - 65535) < 1, `position ${pos}`);
});

test("Poussée très lente : le flottant s'accumule, la position finit par bouger", () => {
  const integ = new PanTiltIntegrator();
  integ.seed("f1", 30000);
  const before = integ.get("f1")!;
  for (let i = 0; i < 500; i++) integ.advance("f1", 0.001, 3, 0.02);
  assert.ok(integ.get("f1")! > before, "aucun mouvement");
});

test("Limites de la fixture respectées et pas d'accumulation en butée", () => {
  const integ = new PanTiltIntegrator();
  integ.seed("f1", 40000);
  for (let i = 0; i < 400; i++) integ.advance("f1", 1, 3, 0.02, 10000, 50000);
  assert.equal(integ.get("f1"), 50000);
  // Une fois la poussée inversée, ça repart immédiatement (pas de « dette »).
  const after = integ.advance("f1", -1, 3, 0.02, 10000, 50000);
  assert.ok(after < 50000);
});

test("dt plafonné : un onglet figé ne fait pas sauter la tête", () => {
  const integ = new PanTiltIntegrator();
  integ.seed("f1", 0);
  const pos = integ.advance("f1", 1, 3, 5); // 5 s de retard
  assert.ok(pos < 65535 * 0.04, `saut de ${pos}`);
});

test("Positions 16 bits : découpe grossier/fin et recomposition", () => {
  assert.deepEqual(splitPosition16(0x1234), { coarse: 0x12, fine: 0x34 });
  assert.deepEqual(splitPosition16(70000), { coarse: 255, fine: 255 }); // borné
  assert.equal(joinPosition16(0x12, 0x34), 0x1234);
  assert.equal(joinPosition16(128), 128 * 257); // sans canal fin : 8 bits étendu
});

// ─── Gâchettes et boutons ────────────────────────────────────────────────
test("Gâchette : hystérésis 0,6 / 0,4", () => {
  assert.equal(nextTriggerState(false, 0.5), false);
  assert.equal(nextTriggerState(false, 0.6), true);
  assert.equal(nextTriggerState(true, 0.5), true);  // reste appuyée
  assert.equal(nextTriggerState(true, 0.4), false);
});

test("Fronts d'appui et de relâchement", () => {
  const t = new ButtonEdgeTracker();
  assert.deepEqual(t.update(buttons()), []);
  assert.deepEqual(t.update(buttons([IDX.a])), [{ button: "a", down: true, page: 1 }]);
  assert.deepEqual(t.update(buttons([IDX.a])), []); // maintenu : pas de répétition
  assert.deepEqual(t.update(buttons()), [{ button: "a", down: false, page: 1 }]);
});

test("L2 = page 2, quel que soit l'ordre des appuis", () => {
  const t = new ButtonEdgeTracker();
  // L2 d'abord, puis A
  t.update(buttons([], { [IDX.l2]: 1 }));
  assert.deepEqual(t.update(buttons([IDX.a], { [IDX.l2]: 1 })), [{ button: "a", down: true, page: 2 }]);
  // A d'abord, puis L2 : la page est lue à l'événement suivant (b)
  const t2 = new ButtonEdgeTracker();
  t2.update(buttons([IDX.a]));
  const ev = t2.update(buttons([IDX.a, IDX.b], { [IDX.l2]: 1 }));
  assert.deepEqual(ev, [{ button: "b", down: true, page: 2 }]);
});

test("L2 et R2 ne produisent jamais d'événement, R2 active la précision", () => {
  const t = new ButtonEdgeTracker();
  assert.deepEqual(t.update(buttons([], { [IDX.l2]: 1, [IDX.r2]: 1 })), []);
  assert.equal(t.precision, true);
  t.update(buttons([], { [IDX.r2]: 0.1 }));
  assert.equal(t.precision, false);
  assert.ok(!ASSIGNABLE_BUTTONS.includes("l2" as never) && !ASSIGNABLE_BUTTONS.includes("r2" as never));
});

test("Débranchement : les boutons tenus sont relâchés, précision coupée", () => {
  const t = new ButtonEdgeTracker();
  t.update(buttons([IDX.a, IDX.up], { [IDX.r2]: 1 }));
  const released = t.reset();
  assert.equal(released.length, 2);
  assert.ok(released.every((e) => e.down === false));
  assert.equal(t.precision, false);
});

// ─── Configuration ───────────────────────────────────────────────────────
test("Config par défaut : désactivée, aucune assignation", () => {
  assert.equal(DEFAULT_GAMEPAD_CONFIG.enabled, false);
  assert.deepEqual(DEFAULT_GAMEPAD_CONFIG.buttons, { page1: {}, page2: {} });
  assert.equal(DEFAULT_GAMEPAD_CONFIG.deadzone, 0.12);
  assert.equal(DEFAULT_GAMEPAD_CONFIG.sweepSeconds, 3);
});

test("normalizeGamepadConfig : bornes et actions invalides ignorées", () => {
  const cfg = normalizeGamepadConfig({
    enabled: true, deadzone: 5, sweepSeconds: 0.01, precisionFactor: 9, target: "bidon",
    buttons: {
      page1: { a: { type: "pad", padId: 3 }, b: { type: "nimporte" }, l2: { type: "blackout" } },
      page2: { x: { type: "centerHeads" } },
    },
  });
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.deadzone, 0.9);
  assert.equal(cfg.sweepSeconds, 0.5);
  assert.equal(cfg.precisionFactor, 1);
  assert.equal(cfg.target, "selection");
  assert.deepEqual(cfg.buttons.page1, { a: { type: "pad", padId: 3 } }); // b invalide, l2 réservé
  assert.deepEqual(cfg.buttons.page2, { x: { type: "centerHeads" } });
});

test("normalizeGamepadConfig : entrée corrompue = défauts", () => {
  assert.deepEqual(normalizeGamepadConfig(null), DEFAULT_GAMEPAD_CONFIG);
  assert.deepEqual(normalizeGamepadConfig("abc"), DEFAULT_GAMEPAD_CONFIG);
  assert.deepEqual(normalizeGamepadConfig({ buttons: 42 }), DEFAULT_GAMEPAD_CONFIG);
});

test("actionFor : seulement les appuis, selon la page, et si activé", () => {
  const cfg = normalizeGamepadConfig({
    buttons: { page1: { a: { type: "blackout" } }, page2: { a: { type: "centerHeads" } } },
  });
  assert.deepEqual(actionFor(cfg, { button: "a", down: true, page: 1 }), { type: "blackout" });
  assert.deepEqual(actionFor(cfg, { button: "a", down: true, page: 2 }), { type: "centerHeads" });
  assert.equal(actionFor(cfg, { button: "a", down: false, page: 1 }), null);
  assert.equal(actionFor(cfg, { button: "b", down: true, page: 1 }), null);
  assert.equal(actionFor({ ...cfg, buttonsEnabled: false }, { button: "a", down: true, page: 1 }), null);
});

test("Avertissement si le mapping n'est pas standard", () => {
  assert.equal(gamepadWarning({ mapping: "standard" }), null);
  assert.ok(gamepadWarning({ mapping: "" }));
  assert.equal(gamepadWarning(null), null);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
