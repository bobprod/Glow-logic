// ─────────────────────────────────────────────────────────────────────────
// controllerProfiles.test.ts — test node SANS dépendance (node:assert/strict).
// Couvre la classification de couleur et le mapping couleur → vélocité LED.
//   Exécution :  npm run test:controllers  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  classifyColor,
  classifyRgb,
  colorToVelocity,
  ledNoteMessage,
  matchControllerByPortName,
  getControllerProfile,
  inputProfileFor,
  isNoteRelease,
  faderIndex,
  muteButtonIndex,
  padCoord,
  apcNoteToPageSlot,
  apcPageSlotToNote,
  muteLedMessage,
  allLedsOffMessages,
  LedDiffCache,
} from "../src/lib/controllerProfiles";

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

// ─── classifyColor (Tailwind + hex) ──────────────────────────────────────
test("Classes Tailwind reconnues", () => {
  assert.equal(classifyColor("bg-cyan-500"), "cyan");
  assert.equal(classifyColor("bg-red-600"), "red");
  assert.equal(classifyColor("text-amber-400"), "amber");
  assert.equal(classifyColor("bg-emerald-500"), "green");
  assert.equal(classifyColor("bg-slate-700"), "off");
});

test("Hex classés par teinte", () => {
  assert.equal(classifyColor("#ff0000"), "red");
  assert.equal(classifyColor("#00ff00"), "green");
  assert.equal(classifyColor("#0000ff"), "blue");
  assert.equal(classifyColor("#22d3ee"), "cyan");
  assert.equal(classifyColor("#000000"), "off");
  assert.equal(classifyColor("#ffffff"), "white");
});

test("Hex court #rgb supporté", () => {
  assert.equal(classifyColor("#f00"), "red");
  assert.equal(classifyColor("#0f0"), "green");
});

test("classifyRgb directe", () => {
  assert.equal(classifyRgb(255, 180, 0), "amber");
  assert.equal(classifyRgb(10, 10, 10), "off");
  assert.equal(classifyRgb(200, 200, 200), "white");
});

// ─── colorToVelocity : APC mini (velocity3) ──────────────────────────────
test("APC mini réduit aux 3 couleurs", () => {
  assert.equal(colorToVelocity("apc_mini", "bg-green-500"), 1);  // vert
  assert.equal(colorToVelocity("apc_mini", "bg-red-500"), 3);    // rouge
  assert.equal(colorToVelocity("apc_mini", "bg-amber-500"), 5);  // jaune
  assert.equal(colorToVelocity("apc_mini", "bg-cyan-500"), 1);   // cyan → vert
  assert.equal(colorToVelocity("apc_mini", "bg-purple-500"), 3); // violet → rouge
});

test("APC mini : pad actif = variante clignotante", () => {
  assert.equal(colorToVelocity("apc_mini", "bg-green-500", true), 2);
  assert.equal(colorToVelocity("apc_mini", "bg-red-500", true), 4);
  assert.equal(colorToVelocity("apc_mini", "bg-amber-500", true), 6);
});

test("Couleur éteinte/neutre = 0 (off)", () => {
  assert.equal(colorToVelocity("apc_mini", "bg-slate-800"), 0);
  assert.equal(colorToVelocity("apc_mini", ""), 0);
  assert.equal(colorToVelocity("apc_mini", "#000000"), 0);
});

// ─── colorToVelocity : contrôleur RGB ────────────────────────────────────
test("Launchpad (rgb) renvoie des vélocités de palette distinctes", () => {
  const red = colorToVelocity("launchpad_mk3", "#ff0000");
  const green = colorToVelocity("launchpad_mk3", "#00ff00");
  const blue = colorToVelocity("launchpad_mk3", "#0000ff");
  assert.ok(red > 0 && green > 0 && blue > 0, "vélocités non nulles");
  assert.notEqual(red, green);
  assert.notEqual(green, blue);
  assert.equal(colorToVelocity("launchpad_mk3", "#000000"), 0);
});

// ─── ledNoteMessage : message MIDI complet ───────────────────────────────
test("APC mini mk2 : couleur en vélocité, comportement via le canal", () => {
  // Pad fixe rouge : canal 6 (0x96=150), vélocité = palette rouge (5).
  assert.deepEqual(ledNoteMessage("apc_mini_mk2", 12, "#ff0000", false), [0x96, 12, 5]);
  // Pad ACTIF rouge : canal pulse 10 (0x9A=154), même couleur.
  assert.deepEqual(ledNoteMessage("apc_mini_mk2", 12, "#ff0000", true), [0x9a, 12, 5]);
  // Couleur éteinte : note off canal 0, vélocité 0.
  assert.deepEqual(ledNoteMessage("apc_mini_mk2", 12, "", false), [0x90, 12, 0]);
});

test("Launchpad mk3 : canal statique vs pulse", () => {
  const solid = ledNoteMessage("launchpad_mk3", 30, "#00ff00", false);
  const pulse = ledNoteMessage("launchpad_mk3", 30, "#00ff00", true);
  assert.equal(solid[0], 0x90); // statique
  assert.equal(pulse[0], 0x92); // pulse
  assert.equal(solid[2], pulse[2]); // même couleur
  assert.ok(solid[2] > 0);
});

test("APC mini d'origine (velocity3) : canal 0, clignotement dans la vélocité", () => {
  assert.deepEqual(ledNoteMessage("apc_mini", 5, "bg-green-500", false), [0x90, 5, 1]);
  assert.deepEqual(ledNoteMessage("apc_mini", 5, "bg-green-500", true), [0x90, 5, 2]); // clignotant
});

// ─── Détection de profil par nom de port ─────────────────────────────────
test("Reconnaissance du contrôleur par nom de port", () => {
  assert.equal(matchControllerByPortName("APC mini MIDI 1")?.id, "apc_mini");
  assert.equal(matchControllerByPortName("APC mini mk2")?.id, "apc_mini_mk2");
  assert.equal(matchControllerByPortName("Launchpad Mini MK3 LPX")?.id, "launchpad_mk3");
  assert.equal(matchControllerByPortName("Clavier random"), null);
});

test("getControllerProfile retombe sur generic", () => {
  assert.equal(getControllerProfile(undefined).id, "generic");
  assert.equal(getControllerProfile("inexistant").id, "generic");
  assert.equal(getControllerProfile("apc_mini").id, "apc_mini");
});

// ─── Entrées APC mini : mk1 vs mk2 ───────────────────────────────────────
test("Relâchement = Note Off OU Note On vélocité 0", () => {
  assert.equal(isNoteRelease(0x80, 64), true);
  assert.equal(isNoteRelease(0x83, 0), true);
  assert.equal(isNoteRelease(0x90, 0), true);
  assert.equal(isNoteRelease(0x90, 100), false);
  assert.equal(isNoteRelease(0xb0, 0), false); // CC n'est pas une note
});

test("Faders : CC 48–56 sur mk1 et mk2, le reste ignoré", () => {
  for (const id of ["apc_mini", "apc_mini_mk2"]) {
    const p = getControllerProfile(id);
    assert.equal(faderIndex(p, 48), 0);
    assert.equal(faderIndex(p, 56), 8);
    assert.equal(faderIndex(p, 47), -1);
    assert.equal(faderIndex(p, 57), -1);
  }
});

test("Boutons de piste : 64–71 sur mk1, 100–107 sur mk2", () => {
  const mk1 = getControllerProfile("apc_mini");
  const mk2 = getControllerProfile("apc_mini_mk2");
  assert.equal(muteButtonIndex(mk1, 64), 0);
  assert.equal(muteButtonIndex(mk1, 71), 7);
  assert.equal(muteButtonIndex(mk1, 100), -1);
  assert.equal(muteButtonIndex(mk2, 100), 0);
  assert.equal(muteButtonIndex(mk2, 107), 7);
  assert.equal(muteButtonIndex(mk2, 64), -1); // 64 est un PAD sur mk2
});

test("Profils sans carte d'entrée (generic, launchpad) : rien d'intercepté", () => {
  assert.equal(faderIndex(getControllerProfile("generic"), 48), -1);
  assert.equal(muteButtonIndex(getControllerProfile("launchpad_mk3"), 64), -1);
});

test("Carte d'entrée par port : mk1, mk2, repli APC40/APC20, ports non-Akai ignorés", () => {
  assert.equal(inputProfileFor("APC mini MIDI 1")?.id, "apc_mini");
  assert.equal(inputProfileFor("APC mini mk2 Control")?.id, "apc_mini_mk2");
  // APC40 reconnu mais sans carte propre : garde la carte APC mini (comportement historique)
  assert.equal(inputProfileFor("Akai APC40 mkII")?.id, "apc_mini");
  assert.equal(inputProfileFor("APC20")?.id, "apc_mini");
  assert.equal(inputProfileFor("Launchpad Mini MK3 LPX"), null);
  assert.equal(inputProfileFor("Clavier random"), null);
  // Et la carte retournée sait réellement interpréter les faders et mutes
  const p = inputProfileFor("Akai APC40 mkII")!;
  assert.equal(faderIndex(p, 50), 2);
  assert.equal(muteButtonIndex(p, 66), 2);
});

test("Coordonnées de pad : note 0 = bas gauche, 63 = haut droite", () => {
  assert.deepEqual(padCoord(0), { row: 7, col: 0 });
  assert.deepEqual(padCoord(7), { row: 7, col: 7 });
  assert.deepEqual(padCoord(56), { row: 0, col: 0 });
  assert.deepEqual(padCoord(63), { row: 0, col: 7 });
  assert.equal(padCoord(64), null);
  assert.equal(padCoord(-1), null);
});

test("LED des boutons de piste : bicolore mk1, mono mk2", () => {
  const mk1 = getControllerProfile("apc_mini");
  const mk2 = getControllerProfile("apc_mini_mk2");
  assert.deepEqual(muteLedMessage(mk1, 2, false), [0x90, 66, 1]); // vert
  assert.deepEqual(muteLedMessage(mk1, 2, true), [0x90, 66, 3]);  // rouge
  assert.deepEqual(muteLedMessage(mk2, 2, false), [0x90, 102, 1]); // allumé
  assert.deepEqual(muteLedMessage(mk2, 2, true), [0x90, 102, 0]);  // éteint
  assert.equal(muteLedMessage(mk2, 8, false), null);
  assert.equal(muteLedMessage(getControllerProfile("generic"), 0, false), null);
});

test("Extinction globale : 64 pads + 8 pistes + 8 scènes selon le modèle", () => {
  const mk2 = allLedsOffMessages(getControllerProfile("apc_mini_mk2"));
  assert.equal(mk2.length, 80);
  assert.ok(mk2.every(([st, , v]) => st === 0x90 && v === 0));
  assert.ok(mk2.some(([, n]) => n === 100) && mk2.some(([, n]) => n === 119));
  assert.equal(allLedsOffMessages(getControllerProfile("generic")).length, 64);
});

test("LedDiffCache : n'envoie que les changements, clear() renvoie tout", () => {
  const cache = new LedDiffCache();
  assert.equal(cache.shouldSend("5", [0x90, 5, 3]), true);   // nouveau
  assert.equal(cache.shouldSend("5", [0x90, 5, 3]), false);  // identique
  assert.equal(cache.shouldSend("5", [0x9a, 5, 3]), true);   // statut différent (pulse)
  assert.equal(cache.shouldSend("6", [0x90, 6, 3]), true);   // autre clé
  cache.clear();
  assert.equal(cache.shouldSend("5", [0x9a, 5, 3]), true);   // rebranchement
});

test("Grille par défaut : rangée du haut = page 0, 16 pads par page", () => {
  assert.deepEqual(apcNoteToPageSlot(56), { page: 0, slot: 0 });   // haut gauche
  assert.deepEqual(apcNoteToPageSlot(63), { page: 0, slot: 7 });   // haut droite
  assert.deepEqual(apcNoteToPageSlot(48), { page: 0, slot: 8 });   // 2e rangée
  assert.deepEqual(apcNoteToPageSlot(40), { page: 1, slot: 0 });   // 3e rangée = page 2
  assert.deepEqual(apcNoteToPageSlot(0), { page: 3, slot: 8 });    // bas gauche
  assert.deepEqual(apcNoteToPageSlot(7), { page: 3, slot: 15 });   // bas droite
  assert.equal(apcNoteToPageSlot(64), null);
  assert.equal(apcNoteToPageSlot(-1), null);
});

test("Grille par défaut : aller-retour note <-> (page, slot) sur les 64 pads", () => {
  for (let note = 0; note < 64; note++) {
    const spot = apcNoteToPageSlot(note)!;
    assert.equal(apcPageSlotToNote(spot.page, spot.slot), note);
  }
  assert.equal(apcPageSlotToNote(4, 0), null);   // au-delà de 64 pads
  assert.equal(apcPageSlotToNote(0, 16), null);  // slot hors page
  assert.equal(apcPageSlotToNote(-1, 0), null);
});

test("Grille par défaut : les pads d'usine (notes 56-59) tombent sur leurs notes d'origine", () => {
  for (const slot of [0, 1, 2, 3]) assert.equal(apcPageSlotToNote(0, slot), 56 + slot);
});

// ─── Sortie ──────────────────────────────────────────────────────────────
if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
