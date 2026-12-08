// Spécification S9 (docs/PLAN_MAITRE.md, section 3b) :
// conversion d'un niveau DMX 0–255 vers un pourcentage 0–100, avec bornage et arrondi.
//
// Règles :
// - une valeur hors plage est ramenée aux bornes (-20 → 0, 300 → 100 %) ;
// - le résultat est un entier (arrondi au plus proche, 127,5 → 50 %, 128 → 50 %) ;
// - une valeur non numérique (NaN, Infinity) donne 0 : un affichage ne doit jamais afficher « NaN ».

export const DMX_MAX = 255;

export function dmxToPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const borne = Math.min(DMX_MAX, Math.max(0, value));
  return Math.round((borne / DMX_MAX) * 100);
}
