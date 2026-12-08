// Tests des fonctions pures de la liste des modèles LLM (sans réseau).
import assert from "node:assert/strict";
import { modelsUrlFor, mapModelsResponse } from "../services/llmModels";
import { llmAuthHeaders } from "../services/llmHeaders";

// 1. URL /models dérivée de l'URL de chat
assert.equal(
  modelsUrlFor("https://opencode.ai/zen/go/v1/chat/completions"),
  "https://opencode.ai/zen/go/v1/models",
);
assert.equal(
  modelsUrlFor("https://opencode.ai/zen/v1/chat/completions/"),
  "https://opencode.ai/zen/v1/models",
);

// 2. Mapping : chat seulement, vision, prix, gratuit
const models = mapModelsResponse({
  data: [
    {
      id: "minimax-m3.1-flash", type: "chat", name: "MiniMax M3.1 Flash",
      modalities: { input: ["text", "image/png"] },
      cost: { text: { input: { price: 0.15 }, output: { price: 0.6 } } },
      limit: { context: 1000000 },
    },
    {
      id: "gratuit-text-free", type: "chat", modalities: { input: ["text"] },
      cost: { text: { input: { price: 0 }, output: { price: 0 } } },
    },
    { id: "some-embedding", type: "embedding", modalities: { input: ["text"] } },
    { type: "chat", name: "sans identifiant" },
    null,
  ],
});
assert.equal(models.length, 1, "embedding, -free et entrees invalides ecartees");
assert.equal(models.some((m) => m.id.endsWith("-free")), false);
assert.deepEqual(models[0], {
  id: "minimax-m3.1-flash", name: "MiniMax M3.1 Flash", vision: true,
  priceIn: 0.15, priceOut: 0.6, context: 1000000, free: false,
});


// 3. Réponse inattendue : liste vide, pas d'exception
assert.deepEqual(mapModelsResponse({ foo: 1 }), []);
assert.deepEqual(mapModelsResponse(null), []);

// 4. En-tête x-opencode-session seulement pour OpenCode
const oc = llmAuthHeaders("k", "https://opencode.ai/zen/go/v1/models");
assert.ok(oc["x-opencode-session"]?.startsWith("ses_"));
assert.equal(oc["x-opencode-session"], llmAuthHeaders("k", "https://opencode.ai/zen/go/v1/models")["x-opencode-session"], "session stable");
assert.equal(oc.Authorization, "Bearer k");
const other = llmAuthHeaders("k", "https://api.openai.com/v1/chat/completions");
assert.equal(other["x-opencode-session"], undefined);

console.log("llmModels tests: OK");
