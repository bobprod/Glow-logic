import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, BUTTON_BASE, BUTTON_VARIANTS } from "../src/components/ui/primitives/Button";
import { IconButton } from "../src/components/ui/primitives/IconButton";

// Spécification (phase 4) : les primitives de base ont une cible de 44 px, un focus visible,
// un type="button" par défaut, et un libellé accessible pour les boutons à icône seule.

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

const rendu = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el);

console.log("primitives\n");

test("Button : type=\"button\" par défaut (pas de soumission de formulaire par accident)", () => {
  assert.match(rendu(createElement(Button, null, "OK")), /<button[^>]* type="button"/);
});

test("Button : type explicite respecté", () => {
  assert.match(rendu(createElement(Button, { type: "submit" }, "Envoyer")), /type="submit"/);
});

test("Button : cible tactile 44 px et anneau de focus visible dans la base", () => {
  assert.ok(BUTTON_BASE.includes("touch-target"), "touch-target absent");
  assert.ok(BUTTON_BASE.includes("focus-visible:outline-2"), "anneau de focus absent");
});

test("Button : chaque variante a sa couleur propre", () => {
  assert.ok(BUTTON_VARIANTS.primary.includes("bg-blue-600"));
  assert.ok(BUTTON_VARIANTS.danger.includes("bg-red-600"));
  assert.notEqual(BUTTON_VARIANTS.primary, BUTTON_VARIANTS.secondary);
});

test("Button : variante danger rendue avec sa classe", () => {
  assert.ok(rendu(createElement(Button, { variant: "danger" }, "Supprimer")).includes("bg-red-600"));
});

test("Button : className fourni par l'appelant est ajouté, pas écrasé", () => {
  const html = rendu(createElement(Button, { className: "w-full" }, "X"));
  assert.ok(html.includes("w-full") && html.includes("touch-target"));
});

test("Button : désactivé porte l'attribut disabled", () => {
  assert.match(rendu(createElement(Button, { disabled: true }, "X")), /disabled=""/);
});

test("IconButton : libellé accessible transmis", () => {
  assert.match(rendu(createElement(IconButton, { "aria-label": "Fermer" })), /aria-label="Fermer"/);
});

test("IconButton : carré de 44 px (aspect-square + touch-target)", () => {
  const html = rendu(createElement(IconButton, { "aria-label": "Fermer" }));
  assert.ok(html.includes("aspect-square") && html.includes("touch-target"));
});

test("IconButton : type=\"button\" par défaut", () => {
  assert.match(rendu(createElement(IconButton, { "aria-label": "Fermer" })), /type="button"/);
});

// Toggle et StatusPill (tranche 3)
import { Toggle, nextToggleValue } from "../src/components/ui/primitives/Toggle";
import { StatusPill, STATUS_TONE_CLASSES } from "../src/components/ui/primitives/StatusPill";

test("Toggle : valeur suivante inverse l'état", () => {
  assert.equal(nextToggleValue(false), true);
  assert.equal(nextToggleValue(true), false);
});

test("Toggle : rôle switch et aria-checked reflètent l'état", () => {
  const on = rendu(createElement(Toggle, { checked: true, onChange: () => {}, label: "Blackout" }));
  const off = rendu(createElement(Toggle, { checked: false, onChange: () => {}, label: "Blackout" }));
  assert.match(on, /role="switch"/);
  assert.match(on, /aria-checked="true"/);
  assert.match(off, /aria-checked="false"/);
});

test("Toggle : le libellé est rendu et accessible", () => {
  const html = rendu(createElement(Toggle, { checked: false, onChange: () => {}, label: "Strobe" }));
  assert.match(html, /aria-label="Strobe"/);
  assert.ok(html.includes("Strobe"));
});

test("StatusPill : le libellé est toujours écrit (pas seulement la couleur)", () => {
  assert.ok(rendu(createElement(StatusPill, { tone: "error", label: "Erreur sortie" })).includes("Erreur sortie"));
});

test("StatusPill : chaque ton a une classe distincte", () => {
  const valeurs = new Set(Object.values(STATUS_TONE_CLASSES));
  assert.equal(valeurs.size, 4);
});

test("StatusPill : le point décoratif est masqué aux lecteurs d'écran", () => {
  assert.match(rendu(createElement(StatusPill, { tone: "ok", label: "OK" })), /aria-hidden="true"/);
});

// Fader, Panel, Kbd (tranche 4)
import { Fader, clampFader } from "../src/components/ui/primitives/Fader";
import { Panel } from "../src/components/ui/primitives/Panel";
import { Kbd } from "../src/components/ui/primitives/Kbd";

test("Fader : valeur bornée dans [min, max]", () => {
  assert.equal(clampFader(-5), 0);
  assert.equal(clampFader(150), 100);
  assert.equal(clampFader(42, 0, 100), 42);
});

test("Fader : valeur non numérique revient au minimum", () => {
  assert.equal(clampFader(Number.NaN, 10, 90), 10);
  assert.equal(clampFader(Number.POSITIVE_INFINITY, 0, 255), 0);
});

test("Fader : rendu en curseur avec libellé et bornes", () => {
  const html = rendu(createElement(Fader, { label: "Master", value: 60, min: 0, max: 100, onChange: () => {} }));
  assert.match(html, /type="range"/);
  assert.match(html, /aria-label="Master"/);
  assert.match(html, /max="100"/);
});

test("Fader : valeur hors plage affichée bornée", () => {
  const html = rendu(createElement(Fader, { label: "Master", value: 999, min: 0, max: 255, onChange: () => {} }));
  assert.match(html, /value="255"/);
});

test("Panel : titre visible et relié à la section", () => {
  const html = rendu(createElement(Panel, { title: "Presets" }, "contenu"));
  assert.match(html, /<section[^>]*aria-label="Presets"/);
  assert.match(html, /<h2[^>]*>Presets<\/h2>/);
  assert.ok(html.includes("contenu"));
});

test("Kbd : rendu en balise kbd", () => {
  assert.match(rendu(createElement(Kbd, null, "Maj+Espace")), /<kbd[^>]*>Maj\+Espace<\/kbd>/);
});

// Tabs (tranche 5)
import { Tabs, nextTabIndex } from "../src/components/ui/primitives/Tabs";

test("Tabs : flèches avec retour en boucle, Début et Fin", () => {
  assert.equal(nextTabIndex(0, 3, "ArrowRight"), 1);
  assert.equal(nextTabIndex(2, 3, "ArrowRight"), 0);
  assert.equal(nextTabIndex(0, 3, "ArrowLeft"), 2);
  assert.equal(nextTabIndex(1, 3, "Home"), 0);
  assert.equal(nextTabIndex(0, 3, "End"), 2);
});

test("Tabs : touche non reconnue ou aucun onglet ne déplacent rien", () => {
  assert.equal(nextTabIndex(1, 3, "a"), 1);
  assert.equal(nextTabIndex(0, 0, "ArrowRight"), -1);
});

test("Tabs : rôles tablist/tab et onglet actif annoncé", () => {
  const html = rendu(
    createElement(Tabs, {
      tabs: [{ id: "a", label: "Un" }, { id: "b", label: "Deux" }],
      value: "b",
      onChange: () => {},
      label: "Vue",
    }),
  );
  assert.match(html, /role="tablist"/);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 2);
  assert.match(html, /aria-selected="true"[^>]*>Deux</);
  assert.match(html, /aria-selected="false"[^>]*>Un</);
});

test("Tabs : seul l'onglet actif est dans l'ordre de tabulation", () => {
  const html = rendu(
    createElement(Tabs, {
      tabs: [{ id: "a", label: "Un" }, { id: "b", label: "Deux" }],
      value: "a",
      onChange: () => {},
      label: "Vue",
    }),
  );
  assert.equal((html.match(/tabindex="0"/g) ?? []).length, 1);
  assert.equal((html.match(/tabindex="-1"/g) ?? []).length, 1);
});

if (echecs > 0) {
  console.error(`\n❌ primitives : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ primitives : tous les checks passent");
