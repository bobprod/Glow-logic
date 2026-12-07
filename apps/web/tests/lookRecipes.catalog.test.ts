import assert from "node:assert/strict";
import { CATEGORY_ORDER, getRecipe, needLabel, RECIPES, recipeStrobeLevel } from "../src/lib/lookRecipes/catalog";
import { iconSpecFor } from "../src/lib/lookRecipes/iconSpec";
import { padTintFor } from "../src/lib/lookRecipes/padTint";

// 20 recettes, identifiants uniques.
assert.equal(RECIPES.length, 20);
assert.equal(new Set(RECIPES.map((recipe) => recipe.id)).size, RECIPES.length);

for (const recipe of RECIPES) {
  assert.ok(recipe.name.trim().length > 0, `${recipe.id} : nom vide`);
  assert.ok(recipe.description.length > 0 && recipe.description.length <= 90, `${recipe.id} : description trop longue ou vide`);
  assert.ok(CATEGORY_ORDER.includes(recipe.category), `${recipe.id} : catégorie inconnue`);
  assert.ok(recipe.requires.length > 0, `${recipe.id} : aucune capacité requise`);
  assert.ok((recipe.level ?? 1) > 0 && (recipe.level ?? 1) <= 1, `${recipe.id} : niveau hors de 0 à 1`);
  if (recipe.strobe !== undefined) assert.ok(recipe.strobe > 0 && recipe.strobe <= 1, `${recipe.id} : strobe hors de 0 à 1`);

  // Une seule animation par recette : motif de lyre, arc-en-ciel ou respiration.
  const animations = [recipe.mover?.shape, recipe.color?.kind === "rainbow" ? "rainbow" : undefined, recipe.pulse].filter(Boolean);
  assert.ok(animations.length <= 1, `${recipe.id} : plusieurs animations`);

  // Une recette qui demande du mouvement le dit, une recette de couleur demande du RVB.
  if (recipe.mover) assert.ok(recipe.requires.includes("movement") || recipe.mover.shape === undefined, `${recipe.id} : mouvement non déclaré`);
  if (recipe.color) assert.ok(recipe.requires.includes("rgb") || recipe.affects === "movers", `${recipe.id} : RVB non déclaré`);
  if (recipe.strobe) assert.ok(recipe.requires.includes("strobe"), `${recipe.id} : strobe non déclaré`);
}

// Chaque catégorie affichée contient au moins une recette.
for (const category of CATEGORY_ORDER) {
  assert.ok(RECIPES.some((recipe) => recipe.category === category), `catégorie vide : ${category}`);
}

assert.equal(getRecipe("couleur-rouge")?.name, "Rouge");
assert.equal(getRecipe("inconnu"), undefined);

// Niveaux de strobe affichés sur la carte.
assert.equal(recipeStrobeLevel(getRecipe("couleur-rouge")!), "none");
assert.equal(recipeStrobeLevel(getRecipe("impact-rouge-sol")!), "mid");
assert.equal(recipeStrobeLevel(getRecipe("impact-flash-blanc")!), "fast");

assert.equal(needLabel([]), "");
assert.equal(needLabel(["movement"]), "Nécessite des lyres");
assert.equal(needLabel(["rgb", "strobe"]), "Nécessite des projecteurs RVB et un projecteur avec strobe");

// Icônes : la recette décide de ce qu'on voit.
const spectre = iconSpecFor(getRecipe("couleur-spectre")!);
assert.equal(spectre.wave, true);
assert.equal(spectre.colors.length, 3);
assert.equal(iconSpecFor(getRecipe("mouvement-cercle")!).motion, "circle");
assert.equal(iconSpecFor(getRecipe("impact-rouge-sol")!).aim, "down");
assert.equal(iconSpecFor(getRecipe("impact-rouge-sol")!).strobe, true);
assert.equal(iconSpecFor(getRecipe("couleur-respiration")!).pulse, true);
assert.deepEqual(iconSpecFor(getRecipe("couleur-alternance")!).colors, ["#ff1e1e", "#1e3cff"]);
assert.equal(iconSpecFor(getRecipe("ambiance-discrete")!).level, 0.25);

// Teinte du pad d'après la couleur dominante.
assert.deepEqual(padTintFor("#ff1e1e"), { color: "bg-red-500", textColor: "text-red-100" });
assert.deepEqual(padTintFor("#1e78ff"), { color: "bg-blue-500", textColor: "text-blue-100" });
assert.deepEqual(padTintFor("#ffffff"), { color: "bg-white", textColor: "text-slate-800" });
assert.deepEqual(padTintFor("#00e6ff"), { color: "bg-cyan-500", textColor: "text-cyan-100" });
assert.deepEqual(padTintFor("#ff0aa0"), { color: "bg-pink-500", textColor: "text-pink-100" });

console.log("lookRecipes.catalog tests OK");
