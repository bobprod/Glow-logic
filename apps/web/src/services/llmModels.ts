// Liste des modèles d'un fournisseur, chargée depuis le serveur (qui interroge OpenCode).
import { API_BASE } from "../lib/config";
import type { LLMModelInfo } from "../lib/llmModelFilters";

export { filterModels, modelLabel, CHEAP_INPUT_PRICE } from "../lib/llmModelFilters";
export type { LLMModelInfo, ModelFilter } from "../lib/llmModelFilters";

export async function fetchProviderModels(
  provider: string,
  refresh = false,
): Promise<{ models: LLMModelInfo[]; stale: boolean }> {
  const qs = `provider=${encodeURIComponent(provider)}${refresh ? "&refresh=1" : ""}`;
  const res = await fetch(`${API_BASE}/api/llm/models?${qs}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  const json = await res.json();
  return { models: json.models as LLMModelInfo[], stale: Boolean(json.stale) };
}
