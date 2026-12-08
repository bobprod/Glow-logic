// ============================================================
// serialPolicy — règles pures pour les sorties DMX sur port série (PHASE 1)
// ------------------------------------------------------------
// S1 : un seul émetteur sur le port série à la fois. Le bridge Python et l'USB DMX
//      direct visent le même port : activer l'un coupe l'autre.
// S8 : traduire les erreurs de port brutes en action pour l'opérateur.
// Aucune dépendance : fonctions testables sans matériel.
// ============================================================

export interface SerialOutputFlags {
  python: boolean;
  usbDmx: boolean;
}

export interface SerialExclusionResult extends SerialOutputFlags {
  /** Sortie désactivée par la règle, ou null si rien n'a été coupé. */
  disabled: keyof SerialOutputFlags | null;
}

/**
 * Applique « un seul émetteur série ».
 * - Une seule des deux sorties active : rien à faire.
 * - Les deux actives : celle qui vient d'être activée gagne (c'est l'intention la plus
 *   récente de l'opérateur). Si les deux sont nouvelles, ou au démarrage, le bridge
 *   Python gagne (configuration par défaut actuelle).
 */
export function resolveSerialExclusion(
  current: SerialOutputFlags,
  requested: Partial<SerialOutputFlags>,
): SerialExclusionResult {
  const next: SerialOutputFlags = {
    python: requested.python ?? current.python,
    usbDmx: requested.usbDmx ?? current.usbDmx,
  };
  if (!(next.python && next.usbDmx)) return { ...next, disabled: null };

  const pythonIsNew = requested.python === true && !current.python;
  const usbIsNew = requested.usbDmx === true && !current.usbDmx;

  if (usbIsNew && !pythonIsNew) return { python: false, usbDmx: true, disabled: "python" };
  return { python: true, usbDmx: false, disabled: "usbDmx" };
}

/**
 * Traduit une erreur brute de port (texte du bridge ou exception) en message d'action.
 * Retourne null si le texte ne correspond à aucun cas connu (le message d'origine reste utilisé).
 */
export function describeSerialError(raw: string, port: string): string | null {
  const text = raw.toLowerCase();
  if (/access is denied|permissionerror|busy|occup|acc[eè]s refus|in use|could not open/.test(text)) {
    return `Port ${port} occupé par une autre application : fermez le logiciel DMX qui l'utilise (QLC+, MyStrow…), puis réessayez.`;
  }
  if (/filenotfound|no such file|cannot find|introuvable|n'existe pas|does not exist/.test(text)) {
    return `Port ${port} introuvable : vérifiez que l'adaptateur USB est branché et le numéro COM dans les réglages.`;
  }
  return null;
}
