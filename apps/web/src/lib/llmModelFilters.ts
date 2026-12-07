// Filtres et libellés de la liste des modèles LLM : fonctions pures, sans dépendance.
export type LLMModelInfo = {
  id: string;
  name: string;
  vision: boolean;
  priceIn: number | null;
  priceOut: number | null;
  context: number | null;
  free: boolean;
};

export type ModelFilter = { vision?: boolean; cheap?: boolean };

/** Seuil « pas cher » : USD par million de tokens d'entrée. */
export const CHEAP_INPUT_PRICE = 0.2;

export function filterModels(models: LLMModelInfo[], filter: ModelFilter): LLMModelInfo[] {
  return models.filter((m) => {
    if (filter.vision && !m.vision) return false;
    if (filter.cheap && (m.priceIn === null || m.priceIn > CHEAP_INPUT_PRICE)) return false;
    return true;
  });
}

/** Libellé lisible : identifiant, image, prix d'entrée si connu. */
export function modelLabel(m: LLMModelInfo): string {
  const price = m.priceIn === null ? "" : ` · ${m.priceIn} $/M entrée`;
  const img = m.vision ? " · image" : "";
  return `${m.id}${img}${price}`;
}
