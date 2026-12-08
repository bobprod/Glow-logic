// Liste des modèles d'un fournisseur OpenAI-compatible (OpenCode Go / Zen).
// Les fonctions pures (modelsUrlFor, mapModelsResponse) sont testées sans réseau.
import { llmAuthHeaders } from "./llmHeaders";

export interface LLMModelInfo {
  id: string;
  name: string;
  vision: boolean;          // accepte des images en entrée
  priceIn: number | null;   // USD par million de tokens d'entrée
  priceOut: number | null;  // USD par million de tokens de sortie
  context: number | null;   // taille du contexte en tokens
  free: boolean;            // prix nul en entrée et sortie
}

/** Dérive l'URL /models à partir de l'URL de chat configurée. */
export function modelsUrlFor(chatUrl: string): string {
  return chatUrl.replace(/\/chat\/completions\/?$/, "").replace(/\/$/, "") + "/models";
}

/** Transforme la réponse brute /models en liste utilisable par l'interface. */
export function mapModelsResponse(json: unknown): LLMModelInfo[] {
  const data = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(data)) return [];
  const out: LLMModelInfo[] = [];
  for (const raw of data) {
    const m = raw as Record<string, any>;
    if (!m || typeof m.id !== "string") continue;
    // On ne garde que les modèles de chat (pas embeddings, images, temps réel).
    if (m.type && m.type !== "chat") continue;
    // Les modeles -free ne sont servis que depuis OpenCode lui-meme (HTTP 403 ailleurs).
    if (m.id.endsWith("-free")) continue;
    const inputs: string[] = Array.isArray(m.modalities?.input) ? m.modalities.input : [];
    const priceIn = typeof m.cost?.text?.input?.price === "number" ? m.cost.text.input.price : null;
    const priceOut = typeof m.cost?.text?.output?.price === "number" ? m.cost.text.output.price : null;
    out.push({
      id: m.id,
      name: typeof m.name === "string" ? m.name : m.id,
      vision: inputs.some((x) => x.startsWith("image/")),
      priceIn,
      priceOut,
      context: typeof m.limit?.context === "number" ? m.limit.context : null,
      free: priceIn === 0 && priceOut === 0,
    });
  }
  return out;
}

// Cache par fournisseur : une heure. En cas d'échec, on garde la dernière liste connue.
const TTL_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; models: LLMModelInfo[] }>();

export async function listProviderModels(
  provider: string,
  apiKey: string,
  chatUrl: string,
  force = false,
): Promise<{ models: LLMModelInfo[]; stale: boolean; fetchedAt: number }> {
  const cached = cache.get(provider);
  if (!force && cached && Date.now() - cached.at < TTL_MS) {
    return { models: cached.models, stale: false, fetchedAt: cached.at };
  }
  const url = modelsUrlFor(chatUrl);
  try {
    const res = await fetch(url, { headers: llmAuthHeaders(apiKey, url) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const models = mapModelsResponse(await res.json());
    if (models.length === 0) throw new Error("liste vide");
    cache.set(provider, { at: Date.now(), models });
    return { models, stale: false, fetchedAt: Date.now() };
  } catch (err) {
    if (cached) return { models: cached.models, stale: true, fetchedAt: cached.at };
    throw err;
  }
}
