// ─────────────────────────────────────────────────────────────────────────
// stagePlanTools.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:stageplan  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  IDENTITY_VIEW,
  ZOOM_MAX,
  ZOOM_MIN,
  alignItems,
  clampView,
  distributeItems,
  isLassoDrag,
  itemsInRect,
  mergeSelection,
  normalizeRect,
  nudgeItems,
  nudgeStep,
  panBy,
  screenToPercent,
  wheelFactor,
  zoomAt,
  type PlanItem,
} from "../src/lib/stagePlanTools";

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

const SIZE = { w: 800, h: 400 };
const items: PlanItem[] = [
  { id: "a", x: 10, y: 10 },
  { id: "b", x: 50, y: 50 },
  { id: "c", x: 90, y: 20 },
  { id: "d", x: 30, y: 80 },
];

// ─── Lasso ───────────────────────────────────────────────────────────────
test("Lasso : rectangle normalisé quel que soit le sens", () => {
  assert.deepEqual(normalizeRect({ x: 80, y: 70 }, { x: 20, y: 5 }), { x1: 20, y1: 5, x2: 80, y2: 70 });
});

test("Lasso : sélectionne les centres dans le rectangle, bords inclus", () => {
  assert.deepEqual(itemsInRect({ x1: 0, y1: 0, x2: 50, y2: 50 }, items), ["a", "b"]);
  assert.deepEqual(itemsInRect({ x1: 60, y1: 0, x2: 100, y2: 30 }, items), ["c"]);
  assert.deepEqual(itemsInRect({ x1: 95, y1: 95, x2: 100, y2: 100 }, items), []);
});

test("Lasso : un glissement court est un clic", () => {
  assert.equal(isLassoDrag({ x: 10, y: 10 }, { x: 12, y: 11 }), false);
  assert.equal(isLassoDrag({ x: 10, y: 10 }, { x: 20, y: 10 }), true);
});

test("Sélection : lasso remplace, Maj/Ctrl ajoute sans doublon", () => {
  assert.deepEqual(mergeSelection(["a"], ["b", "c"], false), ["b", "c"]);
  assert.deepEqual(mergeSelection(["a", "b"], ["b", "c"], true), ["a", "b", "c"]);
});

// ─── Zoom / vue ──────────────────────────────────────────────────────────
test("Zoom : borné entre 1× et 8×", () => {
  assert.equal(zoomAt(IDENTITY_VIEW, 0.1, { x: 0, y: 0 }, SIZE).zoom, ZOOM_MIN);
  assert.equal(zoomAt(IDENTITY_VIEW, 100, { x: 0, y: 0 }, SIZE).zoom, ZOOM_MAX);
});

test("Zoom : le point sous le curseur reste sous le curseur", () => {
  const anchor = { x: 400, y: 200 };
  const before = screenToPercent(anchor, IDENTITY_VIEW, SIZE);
  const view = zoomAt(IDENTITY_VIEW, 4, anchor, SIZE);
  const after = screenToPercent(anchor, view, SIZE);
  assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
  assert.equal(view.zoom, 4);
});

test("Vue : le contenu couvre toujours le plan (pas de bord vide)", () => {
  const view = clampView({ zoom: 2, panX: 500, panY: -9999 }, SIZE);
  assert.equal(view.panX, 0);
  assert.equal(view.panY, SIZE.h * (1 - 2));
  assert.deepEqual(clampView({ zoom: 1, panX: 50, panY: 50 }, SIZE), IDENTITY_VIEW);
});

test("Déplacement de la vue : borné aussi", () => {
  const zoomed = zoomAt(IDENTITY_VIEW, 2, { x: 0, y: 0 }, SIZE);
  const moved = panBy(zoomed, -100000, -100000, SIZE);
  assert.equal(moved.panX, SIZE.w * (1 - 2));
  assert.equal(moved.panY, SIZE.h * (1 - 2));
});

test("Pixel → pourcentage tient compte du zoom et du déplacement", () => {
  // Zoom ×2 décalé de 400 px : la fenêtre visible couvre 25 % → 75 % du plan.
  const view = { zoom: 2, panX: -400, panY: 0 };
  assert.deepEqual(screenToPercent({ x: 0, y: 0 }, view, SIZE), { x: 25, y: 0 });
  assert.deepEqual(screenToPercent({ x: 400, y: 0 }, view, SIZE), { x: 50, y: 0 });
  assert.deepEqual(screenToPercent({ x: 800, y: 0 }, view, SIZE), { x: 75, y: 0 });
});

test("Molette : vers le haut zoome, vers le bas dézoome, valeurs aberrantes bornées", () => {
  assert.ok(wheelFactor(-100) > 1);
  assert.ok(wheelFactor(100) < 1);
  assert.equal(wheelFactor(NaN), 1);
  assert.equal(wheelFactor(1e9), wheelFactor(400));
});

// ─── Flèches ─────────────────────────────────────────────────────────────
test("Flèches : pas fin 2 %, Maj = 10 %, bornes 0–100", () => {
  assert.equal(nudgeStep(false), 2);
  assert.equal(nudgeStep(true), 10);
  const p = nudgeItems([{ id: "a", x: 99, y: 1 }], 5, -5)[0];
  assert.deepEqual(p.after, { x: 100, y: 0 });
});

// ─── Alignement / répartition ────────────────────────────────────────────
test("Alignement : bords et centres", () => {
  const sel = items.slice(0, 3); // a(10,10) b(50,50) c(90,20)
  assert.deepEqual(alignItems(sel, "left").map((p) => p.after.x), [10, 10, 10]);
  assert.deepEqual(alignItems(sel, "right").map((p) => p.after.x), [90, 90, 90]);
  assert.deepEqual(alignItems(sel, "top").map((p) => p.after.y), [10, 10, 10]);
  assert.deepEqual(alignItems(sel, "bottom").map((p) => p.after.y), [50, 50, 50]);
  assert.deepEqual(alignItems(sel, "centerX").map((p) => p.after.x), [50, 50, 50]);
  // L'autre axe n'est pas touché
  assert.deepEqual(alignItems(sel, "left").map((p) => p.after.y), [10, 50, 20]);
});

test("Alignement : il faut au moins 2 éléments", () => {
  assert.deepEqual(alignItems([items[0]], "left"), []);
});

test("Répartition : intervalles réguliers, extrémités fixes, ordre par position", () => {
  const sel: PlanItem[] = [
    { id: "far", x: 100, y: 0 }, { id: "mid", x: 20, y: 0 }, { id: "near", x: 0, y: 0 },
  ];
  const out = distributeItems(sel, "x");
  const byId = Object.fromEntries(out.map((p) => [p.id, p.after.x]));
  assert.deepEqual(byId, { near: 0, mid: 50, far: 100 });
});

test("Répartition : il faut au moins 3 éléments", () => {
  assert.deepEqual(distributeItems(items.slice(0, 2), "x"), []);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
