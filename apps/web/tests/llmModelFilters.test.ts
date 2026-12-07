// Filtres de la liste des modèles LLM (fonctions pures, sans réseau).
import assert from "node:assert/strict";
import { filterModels, modelLabel, CHEAP_INPUT_PRICE, type LLMModelInfo } from "../src/lib/llmModelFilters";

const models: LLMModelInfo[] = [
  { id: "cheap-vision", name: "a", vision: true, priceIn: 0.15, priceOut: 0.6, context: 1, free: false },
  { id: "pricey-vision", name: "b", vision: true, priceIn: 2, priceOut: 6, context: 1, free: false },
  { id: "cheap-text", name: "c", vision: false, priceIn: 0.1, priceOut: 0.2, context: 1, free: false },
  { id: "unknown-price", name: "d", vision: true, priceIn: null, priceOut: null, context: null, free: false },
];

assert.equal(filterModels(models, {}).length, 4, "sans filtre : tout");
assert.deepEqual(filterModels(models, { vision: true }).map((m) => m.id), ["cheap-vision", "pricey-vision", "unknown-price"]);
// Pas cher : prix connu et <= seuil ; un prix inconnu n'est pas considéré comme pas cher
assert.deepEqual(filterModels(models, { cheap: true }).map((m) => m.id), ["cheap-vision", "cheap-text"]);
assert.deepEqual(filterModels(models, { vision: true, cheap: true }).map((m) => m.id), ["cheap-vision"]);
assert.equal(CHEAP_INPUT_PRICE, 0.2);

assert.equal(modelLabel(models[0]), "cheap-vision · image · 0.15 $/M entrée");
assert.equal(modelLabel(models[2]), "cheap-text · 0.1 $/M entrée");
assert.equal(modelLabel(models[3]), "unknown-price · image");

console.log("llmModelFilters tests: OK");
