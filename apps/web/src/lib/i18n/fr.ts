// Textes français de l'interface (phase 4). Une seule source pour les libellés partagés.
// Accents et apostrophes typographiques : le français est la langue de référence.
export const fr = {
  "shortcut.blackout": "Blackout",
  "shortcut.playlistNext": "Morceau suivant",
  "shortcut.playlistPrev": "Morceau précédent",
  "shortcut.showLock": "Verrouiller le spectacle",
  "shortcut.exitEdit": "Quitter le mode édition",
  "shortcut.pad": "Déclencher le pad",
} as const;

export type TranslationKey = keyof typeof fr;
