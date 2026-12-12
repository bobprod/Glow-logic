import { fr, type TranslationKey } from "./fr";
import { en } from "./en";

export type Locale = "fr" | "en";

const DICTIONNAIRES: Record<Locale, Record<TranslationKey, string>> = { fr, en };

// Texte d'une clé dans la langue demandée ; à défaut, le français (langue de référence).
export function translate(key: TranslationKey, locale: Locale = "fr"): string {
  return DICTIONNAIRES[locale][key] ?? fr[key];
}
