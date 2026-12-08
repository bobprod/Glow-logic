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

if (echecs > 0) {
  console.error(`\n❌ primitives : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ primitives : tous les checks passent");
