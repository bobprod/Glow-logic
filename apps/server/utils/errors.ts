// Convertit n'importe quelle erreur capturée en message lisible.
// Utilisé par les routes et les services (une seule implémentation pour tout le serveur).
export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
