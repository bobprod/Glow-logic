// ─────────────────────────────────────────────────────────────────────────
// padActivity.ts — un pad est « actif » s'il est la scène courante OU l'une des
// scènes superposées (mode « scènes superposables » du moteur d'état).
// ─────────────────────────────────────────────────────────────────────────

export function isPadActive(
  activeScene: number | null | undefined,
  activeLayers: readonly number[] | null | undefined,
  widget: number,
): boolean {
  return activeScene === widget || (Array.isArray(activeLayers) && activeLayers.includes(widget));
}

// Nouvelle liste de couches après un appui sur un pad : retire s'il est déjà actif, sinon
// l'ajoute en dernier (c'est la scène « dernière lancée »). Ne modifie pas l'entrée.
export function toggleLayer(layers: readonly number[], widget: number): number[] {
  return layers.includes(widget) ? layers.filter((id) => id !== widget) : [...layers, widget];
}
