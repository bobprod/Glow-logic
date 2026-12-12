import assert from "node:assert/strict";
import {
  YIFLAMEFLY_13CH,
  UNKNOWN_MODEL,
  effectValue,
  encodeSpeed,
  encodingOf,
  readEffect,
  readSpeed,
  readStrobe,
  snapEffect,
  snapStrobe,
} from "../src/lib/fixtureEncodings";
import { buildShellView, commonShellModules, moduleOfTab, type ShellTab } from "../src/lib/controlShell";
import type { FixtureLike } from "../src/lib/controlProfiles";

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

const ids = (tabs: { id: ShellTab }[]) => tabs.map((tab) => tab.id);

const cobChannels = [
  { channel: 1, name: "Gradateur", type: "dimmer" },
  { channel: 2, name: "Strobe", type: "strobe" },
  { channel: 3, name: "COB 1 blanc chaud", type: "white" },
  { channel: 4, name: "COB 1 blanc", type: "white" },
  { channel: 5, name: "COB 2 blanc chaud", type: "white" },
  { channel: 6, name: "COB 2 blanc", type: "white" },
  { channel: 7, name: "RGB rouge", type: "red" },
  { channel: 8, name: "RGB vert", type: "green" },
  { channel: 9, name: "RGB bleu", type: "blue" },
  { channel: 10, name: "Effet COB", type: "macro" },
  { channel: 11, name: "Vitesse COB", type: "speed" },
  { channel: 12, name: "Effet RGB", type: "macro" },
  { channel: 13, name: "Vitesse RGB", type: "speed" },
];
const parChannels = [
  { channel: 1, name: "Dimmer", type: "dimmer" },
  { channel: 2, name: "Rouge", type: "red" },
  { channel: 3, name: "Vert", type: "green" },
  { channel: 4, name: "Bleu", type: "blue" },
  { channel: 5, name: "Strobe", type: "strobe" },
];
const lyreChannels = [
  { channel: 1, name: "Pan", type: "pan" },
  { channel: 2, name: "Tilt", type: "tilt" },
  { channel: 3, name: "Roue", type: "color_wheel" },
  { channel: 4, name: "Gobo", type: "gobo" },
  { channel: 5, name: "Strobe", type: "strobe" },
  { channel: 6, name: "Dimmer", type: "dimmer" },
];

const cob = (name: string): FixtureLike => ({ name, category: "cob", channels: cobChannels });
const par = (name: string): FixtureLike => ({ name, category: "par_led", channels: parChannels });
const lyre = (name: string): FixtureLike => ({ name, category: "lyre_spot", channels: lyreChannels });
const laser = (name: string): FixtureLike => ({ name, category: "laser", channels: [{ channel: 1, name: "Laser", type: "dimmer" }] });

// ── Encodages ─────────────────────────────────────────────────────────────

test("effets COB Yiflamefly : 24 bandes, pas de 9, 221–244 non décrit, 245 = son", () => {
  const enc = YIFLAMEFLY_13CH.effect!;
  assert.equal(readEffect(4, enc).kind, "none");
  assert.equal((readEffect(5, enc) as { index: number }).index, 1);
  assert.equal((readEffect(13, enc) as { index: number }).index, 1);
  assert.equal((readEffect(14, enc) as { index: number }).index, 2);
  assert.equal((readEffect(212, enc) as { index: number; count: number }).index, 24);
  assert.equal((readEffect(212, enc) as { count: number }).count, 24);
  assert.equal(readEffect(221, enc).kind, "undefined");
  assert.equal(readEffect(245, enc).kind, "sound");
  assert.equal(readEffect(255, enc).kind, "sound");
});

test("effets RGB Yiflamefly : 29 bandes jusqu'à 207, 208 non décrit", () => {
  const enc = YIFLAMEFLY_13CH.rgbEffect!;
  assert.equal((readEffect(201, enc) as { index: number }).index, 29);
  assert.equal((readEffect(12, enc) as { index: number }).index, 2);
  assert.equal(readEffect(210, enc).kind, "undefined");
});

test("valeur d'effet et snap : début de bande", () => {
  const enc = YIFLAMEFLY_13CH.effect!;
  assert.equal(effectValue(2, enc), 14);
  assert.equal(snapEffect(9, enc), 5);
  assert.equal(snapEffect(225, enc), 212);
  assert.equal(snapEffect(250, enc), 245);
});

test("vitesse Yiflamefly : avant 0–127, arrière 128–255", () => {
  const enc = YIFLAMEFLY_13CH.speed!;
  assert.deepEqual(readSpeed(0, enc), { forward: true, speed: 0, stopped: false });
  assert.deepEqual(readSpeed(127, enc), { forward: true, speed: 127, stopped: false });
  assert.deepEqual(readSpeed(128, enc), { forward: false, speed: 0, stopped: false });
  assert.deepEqual(readSpeed(255, enc), { forward: false, speed: 127, stopped: false });
  assert.equal(encodeSpeed(true, 10, enc), 10);
  assert.equal(encodeSpeed(false, 10, enc), 138);
});

test("vitesse avant haut (Eurolite, Event Lighting) : le sens est inversé", () => {
  const enc = { forwardLow: false };
  assert.deepEqual(readSpeed(255, enc), { forward: true, speed: 127, stopped: false });
  assert.equal(encodeSpeed(true, 10, enc), 138);
});

test("vitesse avec plage d'arrêt : 126–130 = arrêté", () => {
  const enc = { forwardLow: true, stop: [126, 130] as [number, number] };
  assert.equal(readSpeed(128, enc).stopped, true);
  assert.equal(readSpeed(127, enc).stopped, true);
  assert.equal(readSpeed(125, enc).stopped, false);
  assert.deepEqual(readSpeed(131, enc), { forward: false, speed: 3, stopped: false });
});

test("strobe Yiflamefly : 0–4 éteint, 5 ≈ 1 Hz, 255 = 20 Hz (interpolation, hypothèse)", () => {
  const enc = YIFLAMEFLY_13CH.strobe!;
  assert.equal(readStrobe(4, enc).off, true);
  assert.equal(readStrobe(5, enc).off, false);
  assert.equal(readStrobe(5, enc).hz, 1);
  assert.equal(readStrobe(255, enc).hz, 20);
  assert.equal(snapStrobe(3, enc), 0);
  assert.equal(snapStrobe(300, enc), 255);
});

test("strobe sans plage Hz annoncée : hz null, pas de valeur inventée", () => {
  assert.equal(readStrobe(100, { offMax: 0, hzRange: null }).hz, null);
});

test("modèle inconnu : aucun encodage, la valeur reste brute", () => {
  assert.equal(encodingOf("inconnu"), UNKNOWN_MODEL);
  assert.equal(encodingOf(null), UNKNOWN_MODEL);
  assert.equal(encodingOf(YIFLAMEFLY_13CH.id), YIFLAMEFLY_13CH);
  assert.equal(UNKNOWN_MODEL.effect, undefined);
});

// ── Shell ─────────────────────────────────────────────────────────────────

test("aucune sélection : état vide, pas d'onglet", () => {
  const view = buildShellView({ fixtures: [], mode: "design" });
  assert.equal(view.status, "empty");
  assert.deepEqual(view.tabs, []);
});

test("dock : Design ouvert, Perform réduit par défaut, position bas", () => {
  const design = buildShellView({ fixtures: [par("PAR 1")], mode: "design" });
  const perform = buildShellView({ fixtures: [par("PAR 1")], mode: "perform" });
  assert.equal(design.collapsed, false);
  assert.equal(perform.collapsed, true);
  assert.equal(design.position, "bottom");
});

test("lyre seule : Direct (direction + couleur), Look, Effet ; pas d'onglet Couleur à part", () => {
  const view = buildShellView({ fixtures: [lyre("Lyre 07")], mode: "design" });
  assert.equal(view.status, "single");
  assert.deepEqual(ids(view.tabs), ["movement", "beam", "strobe"]);
  assert.deepEqual(view.tabs.map((tab) => tab.label), ["Direct", "Look", "Effet"]);
  assert.equal(view.activeTab, "movement");
});

test("lyre seule : la couleur (roue) est bien dans l'onglet Direct", () => {
  const modules = commonShellModules([lyre("Lyre 07")]);
  assert.equal(moduleOfTab("movement", modules), "movement");
  assert.ok(modules.includes("colorWheel"));
});

test("groupe de lyres : mêmes onglets qu'une lyre seule (Direct, Look, Effet)", () => {
  const view = buildShellView({ fixtures: [lyre("Lyre 1"), lyre("Lyre 2")], mode: "design" });
  assert.equal(view.status, "homogeneous");
  assert.deepEqual(view.tabs.map((tab) => tab.label), ["Direct", "Look", "Effet"]);
  assert.ok(view.tabs.every((tab) => tab.enabled));
});

test("sélection mixte PAR + COB + lyre : Couleur et Effet communs, Direct et Look grisés", () => {
  const view = buildShellView({ fixtures: [par("PAR 1"), cob("COB 1"), lyre("Lyre 1")], mode: "design" });
  assert.equal(view.status, "mixed");
  assert.deepEqual(view.tabs.filter((tab) => tab.enabled).map((tab) => tab.label), ["Couleur", "Effet"]);
  assert.deepEqual(view.tabs.filter((tab) => !tab.enabled).map((tab) => tab.label), ["Direct", "Look"]);
  assert.ok(view.tabs.filter((tab) => !tab.enabled).every((tab) => tab.reason));
  assert.equal(view.activeTab, "color");
});

test("sélection mixte : le contenu suit les capacités communes (couleur, strobe)", () => {
  const common = commonShellModules([par("PAR 1"), cob("COB 1"), lyre("Lyre 1")]);
  assert.deepEqual([...common].sort(), ["color", "strobe"]);
  assert.equal(moduleOfTab("color", common), "color");
  assert.equal(moduleOfTab("strobe", common), "strobe");
  assert.equal(moduleOfTab("movement", common), null);
});

test("sélection mixte sans strobe commun : seul l'onglet Couleur reste", () => {
  const noStrobePar: FixtureLike = { name: "PAR s", category: "par_led", channels: parChannels.filter((c) => c.type !== "strobe") };
  const view = buildShellView({ fixtures: [noStrobePar, lyre("Lyre 1")], mode: "design" });
  assert.deepEqual(view.tabs.filter((tab) => tab.enabled).map((tab) => tab.label), ["Couleur"]);
});

test("COB seul : Couleur et Effet ; le strobe est dans Effet, pas d'onglet Strobe", () => {
  const view = buildShellView({ fixtures: [cob("COB 05")], mode: "design" });
  assert.deepEqual(ids(view.tabs), ["color", "effect"]);
  assert.equal(view.activeTab, "color");
});

test("PAR + COB : onglets communs seulement (Couleur et le strobe commun, nommé Effet)", () => {
  const view = buildShellView({ fixtures: [par("PAR 1"), cob("COB 1")], mode: "design" });
  assert.equal(view.status, "mixed");
  assert.deepEqual(ids(view.tabs.filter((tab) => tab.enabled)), ["color", "strobe"]);
  assert.deepEqual(view.tabs.filter((tab) => tab.enabled).map((tab) => tab.label), ["Couleur", "Effet"]);
  // Les effets propres au COB ne sont pas communs : pas d'onglet en doublon qui s'appellerait aussi Effet.
  assert.equal(view.tabs.find((tab) => tab.id === "effect"), undefined);
});

test("lyre + laser : le laser est exclu, la lyre reste pilotable", () => {
  const view = buildShellView({ fixtures: [lyre("Lyre 07"), laser("Laser 01")], mode: "design" });
  assert.deepEqual(view.excludedIds, ["Laser 01"]);
  assert.match(view.message ?? "", /exclus/);
  assert.ok(view.tabs.length > 0);
});

test("laser seul : état à armer, aucun onglet", () => {
  const view = buildShellView({ fixtures: [laser("Laser 01")], mode: "design" });
  assert.equal(view.status, "hazard");
  assert.deepEqual(view.tabs, []);
  assert.deepEqual(view.excludedIds, ["Laser 01"]);
});

test("rien en commun (vidéo + lyre) : message, pas d'onglet", () => {
  const video: FixtureLike = { name: "Écran 1", category: "video", channels: [{ channel: 1, name: "Vidéo", type: "video" }] };
  const view = buildShellView({ fixtures: [lyre("Lyre 07"), video], mode: "design" });
  assert.equal(view.status, "nocommon");
  assert.deepEqual(view.tabs, []);
  assert.match(view.message ?? "", /Aucun réglage commun/);
});

test("onglet demandé grisé : repli sur le premier onglet actif", () => {
  const view = buildShellView({ fixtures: [lyre("Lyre 07")], mode: "design", activeTab: "effect" as ShellTab });
  assert.equal(view.activeTab, "movement");
});

test("famille non détectée : bandeau de choix (pas de faux contrôles silencieux)", () => {
  const unknown: FixtureLike = { name: "Truc 9", category: null, channels: [{ channel: 1, name: "X", type: "unknown_type" }] };
  const view = buildShellView({ fixtures: [unknown], mode: "design" });
  assert.equal(typeof view.familyChoiceNeeded, "boolean");
  if (view.familyChoiceNeeded) assert.match(view.message ?? "", /non détectée/);
});

// ── Cohérence shell ↔ contenu : une seule source (moduleOfTab + commonShellModules) ──
test("COB : onglets Couleur et Effet, pas de Strobe séparé (strobe dans Effet)", () => {
  const cob: FixtureLike = { name: "Face 1", category: "cob", channels: [
    { channel: 1, name: "Gradateur", type: "dimmer" },
    { channel: 2, name: "Strobe", type: "strobe" },
    { channel: 3, name: "COB 1 blanc chaud", type: "white" },
    { channel: 4, name: "COB 1 blanc", type: "white" },
    { channel: 7, name: "RVB rouge", type: "red" },
    { channel: 8, name: "RVB vert", type: "green" },
    { channel: 9, name: "RVB bleu", type: "blue" },
    { channel: 10, name: "Effet COB", type: "macro" },
    { channel: 12, name: "Effet RGB", type: "macro" },
  ] };
  const view = buildShellView({ fixtures: [cob], mode: "design", activeTab: "color" });
  assert.deepEqual(view.tabs.map((t) => t.id), ["color", "effect"]);
  assert.equal(view.activeTab, "color");
  assert.equal(moduleOfTab("color", commonShellModules([cob])), "color");
  assert.equal(moduleOfTab("effect", commonShellModules([cob])), "cob");
});

test("contenu = onglet : chaque onglet affiché a un module (aucun onglet vide)", () => {
  for (const f of [lyre("Lyre 07")]) {
    const view = buildShellView({ fixtures: [f], mode: "design" });
    for (const tab of view.tabs) {
      assert.notEqual(moduleOfTab(tab.id, commonShellModules([f])), null, `onglet ${tab.id} sans contenu`);
    }
  }
});

test("sélection multiple : le contenu suit l'intersection (un COB + un PAR → Couleur)", () => {
  const par: FixtureLike = { name: "PAR", category: "par_led", channels: [
    { channel: 1, name: "Rouge", type: "red" }, { channel: 2, name: "Vert", type: "green" }, { channel: 3, name: "Bleu", type: "blue" },
  ] };
  const cob: FixtureLike = { name: "COB", category: "cob", channels: [
    { channel: 1, name: "RVB rouge", type: "red" }, { channel: 2, name: "RVB vert", type: "green" }, { channel: 3, name: "RVB bleu", type: "blue" },
    { channel: 4, name: "Effet COB", type: "macro" },
  ] };
  const common = commonShellModules([par, cob]);
  assert.equal(moduleOfTab("color", common), "color");
  assert.equal(moduleOfTab("effect", common), null);
});

if (echecs > 0) {
  console.error(`\n❌ controlShell : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ controlShell : tous les checks passent");
