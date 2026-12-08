// Registre des raccourcis clavier (phase 4) : une seule liste déclarative, avec des fonctions
// pures de correspondance et de détection de doublons. Le hook useSmartHotkeys s'appuiera
// dessus dans une tranche ultérieure ; cette tranche ne change aucun comportement.

export type ShortcutScope = "global" | "smart";

export type ShortcutDef = {
  id: string;
  // Format : « Shift+Space », « b », « ArrowRight », « 1 ». Modificateurs : Shift, Ctrl, Alt, Meta.
  keys: string;
  scope: ShortcutScope;
  // Clé de libellé dans lib/i18n (à résoudre dans la langue active).
  labelKey: string;
  // « exact » (défaut) : Ctrl, Alt, Meta doivent être absents ; Maj ignorée pour une lettre.
  // « any » : Ctrl, Alt, Meta ignorés ; Maj seulement si le raccourci l’écrit (ex. Maj+Espace).
  mods?: "exact" | "any";
};

export type KeyEventLike = {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
};

type ParsedKeys = { key: string; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean };

export function parseKeys(keys: string): ParsedKeys {
  const parts = keys.split("+");
  const key = parts.pop() ?? "";
  const mods = new Set(parts.map((p) => p.toLowerCase()));
  return {
    key: key === "Space" ? " " : key,
    shift: mods.has("shift"),
    ctrl: mods.has("ctrl"),
    alt: mods.has("alt"),
    meta: mods.has("meta"),
  };
}

const isLetter = (key: string) => key.length === 1 && /[a-z]/i.test(key);

// Une lettre se compare sans casse ; la majuscule (Maj) ne change pas la lettre : « b » = « B ».
export function matchesKeys(keys: string, e: KeyEventLike, mods: "exact" | "any" = "exact"): boolean {
  const p = parseKeys(keys);
  const meme = isLetter(p.key) ? p.key.toLowerCase() === e.key.toLowerCase() : p.key === e.key;
  if (!meme) return false;
  if (mods === "any") return !p.shift || !!e.shiftKey;
  if (!!e.ctrlKey !== p.ctrl || !!e.altKey !== p.alt || !!e.metaKey !== p.meta) return false;
  if (isLetter(p.key)) return !p.shift || !!e.shiftKey;
  return !!e.shiftKey === p.shift;
}

export function findShortcut(e: KeyEventLike, defs: ShortcutDef[], scope?: ShortcutScope): ShortcutDef | undefined {
  return defs.find((d) => (scope === undefined || d.scope === scope) && matchesKeys(d.keys, e, d.mods ?? "exact"));
}

// Forme canonique d'une combinaison, pour repérer deux raccourcis identiques dans un même périmètre.
function canonique(keys: string): string {
  const p = parseKeys(keys);
  const key = isLetter(p.key) ? p.key.toLowerCase() : p.key;
  return [p.ctrl && "ctrl", p.alt && "alt", p.meta && "meta", p.shift && "shift", key]
    .filter(Boolean)
    .join("+");
}

// Renvoie les identifiants de raccourcis qui se disputent la même touche dans le même périmètre.
export function findDuplicates(defs: ShortcutDef[]): string[] {
  const vus = new Map<string, string>();
  const doublons: string[] = [];
  for (const d of defs) {
    const cle = `${d.scope}|${canonique(d.keys)}`;
    if (vus.has(cle)) doublons.push(`${vus.get(cle)} / ${d.id}`);
    else vus.set(cle, d.id);
  }
  return doublons;
}

// Raccourcis actuels de Smart (repris de useSmartHotkeys, à l'identique).
export const SHORTCUTS: ShortcutDef[] = [
  { id: "blackout-shift-space", keys: "Shift+Space", scope: "smart", labelKey: "shortcut.blackout", mods: "any" },
  { id: "blackout-b", keys: "b", scope: "smart", labelKey: "shortcut.blackout" },
  { id: "playlist-next", keys: "ArrowRight", scope: "smart", labelKey: "shortcut.playlistNext", mods: "any" },
  { id: "playlist-prev", keys: "ArrowLeft", scope: "smart", labelKey: "shortcut.playlistPrev", mods: "any" },
  { id: "show-lock", keys: "l", scope: "smart", labelKey: "shortcut.showLock", mods: "any" },
  { id: "exit-edit", keys: "Escape", scope: "smart", labelKey: "shortcut.exitEdit", mods: "any" },
  ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => ({
    id: `pad-${n}`,
    keys: n,
    scope: "smart" as const,
    labelKey: "shortcut.pad",
    mods: "any" as const,
  })),
];
