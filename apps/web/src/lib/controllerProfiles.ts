// ─────────────────────────────────────────────────────────────────────────
// controllerProfiles.ts — Profils de contrôleurs + mapping couleur → LED.
//
// Le feedback LED (allumer les pads d'un APC/Launchpad à la couleur du Look,
// faire clignoter le pad actif) a besoin de traduire une couleur de scène
// (classe Tailwind "bg-cyan-500" OU hex "#22d3ee") en une VÉLOCITÉ MIDI
// comprise par le contrôleur. Chaque modèle a son modèle de LED :
//   - velocity3 : APC mini d'origine = 3 couleurs (vert/rouge/jaune) + variantes
//                 clignotantes. On réduit toute couleur à la plus proche.
//   - rgb       : APC mini mk2 / Launchpad = palette indexée par vélocité.
//   - none      : pas de feedback.
//
// Tout est PUR et testable sous node (aucune API navigateur). La sortie MIDI
// réelle (output.send) vit dans MidiListener et consomme ce module.
// ─────────────────────────────────────────────────────────────────────────

export type LedModel = "velocity3" | "rgb" | "none";

// Famille de couleur grossière, déduite d'une classe Tailwind ou d'un hex.
export type ColorFamily =
  | "off" | "red" | "orange" | "amber" | "yellow" | "lime"
  | "green" | "teal" | "cyan" | "blue" | "indigo" | "purple" | "pink" | "white";

export interface ControllerProfile {
  id: string;
  label: string;
  // Sous-chaînes (minuscule) pour reconnaître le port MIDI par son nom.
  matchPatterns: string[];
  grid: { cols: number; rows: number };
  ledModel: LedModel;
  // Pour les modèles RGB : le clignotement/pulsation se fait via le CANAL MIDI
  // (status byte), pas la vélocité. solidStatus = pad fixe pleine luminosité ;
  // activeStatus = pad pulsé/clignotant (scène active). La vélocité porte la
  // couleur (palette). Absent pour velocity3 (status toujours 0x90, le
  // clignotement est encodé dans la vélocité).
  rgb?: { solidStatus: number; activeStatus: number };
  // Carte des contrôles physiques hors grille (entrées + LED). Voir ApcInputMap.
  input?: ApcInputMap;
}

// Contrôles d'un APC mini hors pads. Les pads 8x8 sont les notes 0–63 sur les
// deux révisions ; seuls les boutons de piste/scène et Shift changent.
//   mk1 : boutons de piste (rangée du bas) 64–71, scène (colonne de droite) 82–89, Shift 98.
//   mk2 : boutons de piste 100–107, scène 112–119, Shift 122.
// Les faders sont les CC 48–56 (le 9e = master) sur les deux.
export interface ApcInputMap {
  faderCcBase: number;
  faderCount: number;
  muteNoteBase: number;
  muteCount: number;
  sceneNoteBase: number;
  shiftNote: number;
  // LED des boutons de piste : true = bicolore (vert/rouge, mk1), false = mono (mk2).
  muteLedBicolor: boolean;
}

const APC_MINI_INPUT: ApcInputMap = {
  faderCcBase: 48, faderCount: 9, muteNoteBase: 64, muteCount: 8,
  sceneNoteBase: 82, shiftNote: 98, muteLedBicolor: true,
};
const APC_MINI_MK2_INPUT: ApcInputMap = {
  faderCcBase: 48, faderCount: 9, muteNoteBase: 100, muteCount: 8,
  sceneNoteBase: 112, shiftNote: 122, muteLedBicolor: false,
};

export const CONTROLLER_PROFILES: Record<string, ControllerProfile> = {
  apc_mini: {
    id: "apc_mini", label: "Akai APC mini",
    matchPatterns: ["apc mini", "apc_mini", "apcmini"],
    grid: { cols: 8, rows: 8 }, ledModel: "velocity3",
    input: APC_MINI_INPUT,
  },
  apc_mini_mk2: {
    id: "apc_mini_mk2", label: "Akai APC mini mk2",
    matchPatterns: ["apc mini mk2", "apc mini mkii", "mk2"],
    grid: { cols: 8, rows: 8 }, ledModel: "rgb",
    // Protocole Akai : canal 6 = fixe 100% (0x96=150), canal 10 = pulse 1/2 (0x9A=154).
    rgb: { solidStatus: 0x96, activeStatus: 0x9a },
    input: APC_MINI_MK2_INPUT,
  },
  apc40_mk2: {
    id: "apc40_mk2", label: "Akai APC40 mk2",
    matchPatterns: ["apc40", "apc 40"],
    grid: { cols: 8, rows: 5 }, ledModel: "rgb",
    // Best-effort : canal 0 fixe (0x90), canal 6 clignotant (0x96).
    rgb: { solidStatus: 0x90, activeStatus: 0x96 },
  },
  launchpad_mk3: {
    id: "launchpad_mk3", label: "Novation Launchpad (mini/X mk3)",
    matchPatterns: ["launchpad"],
    grid: { cols: 8, rows: 8 }, ledModel: "rgb",
    // Protocole Novation : canal 0 = statique (0x90), canal 2 = pulse (0x92).
    rgb: { solidStatus: 0x90, activeStatus: 0x92 },
  },
  generic: {
    id: "generic", label: "Générique (Note On)",
    matchPatterns: [],
    grid: { cols: 8, rows: 8 }, ledModel: "velocity3",
  },
};

export const CONTROLLER_PROFILE_LIST: ControllerProfile[] = Object.values(CONTROLLER_PROFILES);

export function getControllerProfile(id: string | undefined | null): ControllerProfile {
  return (id && CONTROLLER_PROFILES[id]) || CONTROLLER_PROFILES.generic;
}

// Reconnaît un profil depuis le nom d'un port MIDI (ex: "APC mini MIDI 1").
export function matchControllerByPortName(portName: string): ControllerProfile | null {
  const hay = (portName || "").toLowerCase();
  // mk2 avant apc_mini pour éviter qu'"apc mini" capture le mk2.
  for (const id of ["apc_mini_mk2", "apc40_mk2", "launchpad_mk3", "apc_mini"]) {
    const p = CONTROLLER_PROFILES[id];
    if (p.matchPatterns.some((m) => m && hay.includes(m))) return p;
  }
  return null;
}

// ─── Classification de couleur ───────────────────────────────────────────
// Accepte une classe Tailwind ("bg-cyan-500", "text-rose-400") OU un hex.
// PARTIE TESTÉE.
const TAILWIND_FAMILY: Record<string, ColorFamily> = {
  red: "red", rose: "pink", pink: "pink", fuchsia: "purple", purple: "purple",
  violet: "purple", indigo: "indigo", blue: "blue", sky: "cyan", cyan: "cyan",
  teal: "teal", emerald: "green", green: "green", lime: "lime", yellow: "yellow",
  amber: "amber", orange: "orange", white: "white", slate: "off", gray: "off",
  zinc: "off", neutral: "off", stone: "off", black: "off",
};

export function classifyColor(input: string): ColorFamily {
  if (!input) return "off";
  const raw = input.trim().toLowerCase();

  // Hex (#rgb / #rrggbb) → classification par teinte.
  const hex = raw.startsWith("#") ? raw.slice(1) : /^[0-9a-f]{6}$/.test(raw) ? raw : "";
  if (hex) {
    const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    if (full.length === 6) {
      const r = parseInt(full.slice(0, 2), 16);
      const g = parseInt(full.slice(2, 4), 16);
      const b = parseInt(full.slice(4, 6), 16);
      return classifyRgb(r, g, b);
    }
  }

  // Classe Tailwind : on cherche un nom de famille connu dans la chaîne.
  for (const [name, fam] of Object.entries(TAILWIND_FAMILY)) {
    if (raw.includes(name)) return fam;
  }
  return "off";
}

export function classifyRgb(r: number, g: number, b: number): ColorFamily {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 24) return "off";
  if (max - min < 24) return "white"; // gris/blanc désaturé

  const rn = r / 255, gn = g / 255, bn = b / 255;
  const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn);
  const d = mx - mn;
  let h = 0;
  if (mx === rn) h = ((gn - bn) / d) % 6;
  else if (mx === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  if (h < 15 || h >= 345) return "red";
  if (h < 40) return "orange";
  if (h < 55) return "amber";
  if (h < 70) return "yellow";
  if (h < 90) return "lime";
  if (h < 160) return "green";
  if (h < 185) return "teal";
  if (h < 200) return "cyan";
  if (h < 250) return "blue";
  if (h < 270) return "indigo";
  if (h < 320) return "purple";
  return "pink";
}

// ─── Réduction famille → vélocité ────────────────────────────────────────
// APC mini d'origine : 0 off, 1 vert, 2 vert clignotant, 3 rouge, 4 rouge
// clignotant, 5 jaune, 6 jaune clignotant.
const V3_STATIC: Record<"green" | "red" | "yellow", number> = { green: 1, red: 3, yellow: 5 };
const V3_BLINK: Record<"green" | "red" | "yellow", number> = { green: 2, red: 4, yellow: 6 };

function familyToV3(fam: ColorFamily): "off" | "green" | "red" | "yellow" {
  switch (fam) {
    case "off": return "off";
    case "red": case "orange": case "pink": case "purple": case "indigo": return "red";
    case "amber": case "yellow": case "lime": case "white": return "yellow";
    default: return "green"; // green/teal/cyan/blue
  }
}

// Palette RGB approximative (vélocités type Launchpad mk3 / APC mini mk2,
// mode programmer). Best-effort : couleurs distinctes et visibles.
const RGB_VELOCITY: Record<ColorFamily, number> = {
  off: 0, red: 5, orange: 9, amber: 96, yellow: 13, lime: 17,
  green: 21, teal: 33, cyan: 37, blue: 45, indigo: 49, purple: 53,
  pink: 57, white: 3,
};

// ─── API principale : couleur → vélocité MIDI ────────────────────────────
// PARTIE TESTÉE. `active` ⇒ variante clignotante (velocity3) si dispo.
export function colorToVelocity(
  profileId: string | undefined | null,
  color: string,
  active = false,
): number {
  const profile = getControllerProfile(profileId);
  if (profile.ledModel === "none") return 0;

  const fam = classifyColor(color);

  if (profile.ledModel === "velocity3") {
    const v3 = familyToV3(fam);
    if (v3 === "off") return 0;
    return active ? V3_BLINK[v3] : V3_STATIC[v3];
  }

  // rgb : vélocité de palette (le clignotement est géré par le canal MIDI,
  // cf. ledNoteMessage / le champ rgb du profil).
  return RGB_VELOCITY[fam] ?? RGB_VELOCITY.green;
}

// ─── Message MIDI complet d'allumage d'un pad ────────────────────────────
// PARTIE TESTÉE. Retourne [status, note, velocity] prêt pour output.send().
// - velocity3 (APC mini d'origine) : status 0x90, le clignotement (pad actif)
//   est encodé dans la vélocité.
// - rgb (APC mini mk2 / Launchpad…) : la couleur est la vélocité (palette) et
//   le comportement fixe/pulsé est porté par le CANAL (status byte du profil).
export function ledNoteMessage(
  profileId: string | undefined | null,
  note: number,
  color: string,
  active = false,
): [number, number, number] {
  const profile = getControllerProfile(profileId);

  if (profile.ledModel === "rgb" && profile.rgb) {
    const velocity = colorToVelocity(profileId, color, false);
    const status = velocity === 0
      ? 0x90 // éteint : note off "solide" canal 0
      : active ? profile.rgb.activeStatus : profile.rgb.solidStatus;
    return [status, note, velocity];
  }

  // velocity3 / generic / none : canal 0, clignotement encodé dans la vélocité.
  return [0x90, note, colorToVelocity(profileId, color, active)];
}

// Profil dont la CARTE D'ENTRÉE (faders, boutons de piste) s'applique à un port.
// Un port APC/Akai reconnu mais sans carte propre (APC40, APC20…) garde le
// comportement historique : la carte de l'APC mini d'origine. Autre port : null.
export function inputProfileFor(portName: string): ControllerProfile | null {
  const matched = matchControllerByPortName(portName);
  if (matched?.input) return matched;
  const lower = (portName || "").toLowerCase();
  if (lower.includes("apc") || lower.includes("akai")) return CONTROLLER_PROFILES.apc_mini;
  return null;
}

// ─── Entrées : pads, faders, boutons de piste, relâchement ───────────────
// PARTIE TESTÉE.

// Un relâchement MIDI est un Note Off (0x8n) OU un Note On de vélocité 0.
export function isNoteRelease(status: number, velocity: number): boolean {
  const type = status & 0xf0;
  return type === 0x80 || (type === 0x90 && velocity === 0);
}

// Index du fader (0 = premier groupe … 8 = master) pour un CC, ou -1.
export function faderIndex(profile: ControllerProfile, cc: number): number {
  const m = profile.input;
  if (!m) return -1;
  const idx = cc - m.faderCcBase;
  return idx >= 0 && idx < m.faderCount ? idx : -1;
}

// Index du bouton de piste (mute) pour une note, ou -1.
export function muteButtonIndex(profile: ControllerProfile, note: number): number {
  const m = profile.input;
  if (!m) return -1;
  const idx = note - m.muteNoteBase;
  return idx >= 0 && idx < m.muteCount ? idx : -1;
}

// Coordonnées d'un pad (note 0–63) : row 0 = rangée du HAUT, col 0 = gauche.
// La note 0 est en bas à gauche sur le matériel.
export function padCoord(note: number): { row: number; col: number } | null {
  if (!Number.isInteger(note) || note < 0 || note > 63) return null;
  return { row: 7 - Math.floor(note / 8), col: note % 8 };
}

// Correspondance par défaut grille matérielle 8x8 <-> pads de l'application (même repère que la
// mini-grille MIDI : rangée du haut = pads 0-7, 16 pads par page). Sert tant qu'aucun MIDI Learn
// n'a été fait pour la note : la manette est utilisable dès le branchement.
export const PADS_PER_PAGE = 16;

export function apcNoteToPageSlot(note: number): { page: number; slot: number } | null {
  const coord = padCoord(note);
  if (!coord) return null;
  const globalSlot = coord.row * 8 + coord.col;
  return { page: Math.floor(globalSlot / PADS_PER_PAGE), slot: globalSlot % PADS_PER_PAGE };
}

export function apcPageSlotToNote(page: number, slot: number): number | null {
  if (!Number.isInteger(page) || !Number.isInteger(slot) || page < 0 || slot < 0 || slot >= PADS_PER_PAGE) return null;
  const globalSlot = page * PADS_PER_PAGE + slot;
  if (globalSlot > 63) return null;
  return (7 - Math.floor(globalSlot / 8)) * 8 + (globalSlot % 8);
}

// LED d'un bouton de piste : allumée quand le groupe est actif, éteinte/rouge
// quand il est coupé. Bicolore (mk1) : vert=1 actif, rouge=3 coupé. Mono (mk2) :
// 1 = allumé, 0 = éteint.
export function muteLedMessage(
  profile: ControllerProfile,
  index: number,
  muted: boolean,
): [number, number, number] | null {
  const m = profile.input;
  if (!m || index < 0 || index >= m.muteCount) return null;
  const note = m.muteNoteBase + index;
  if (m.muteLedBicolor) return [0x90, note, muted ? 3 : 1];
  return [0x90, note, muted ? 0 : 1];
}

// Messages qui éteignent tous les voyants (pads 0–63 + boutons de piste/scène).
export function allLedsOffMessages(profile: ControllerProfile): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let note = 0; note < 64; note++) out.push([0x90, note, 0]);
  const m = profile.input;
  if (m) {
    for (let i = 0; i < m.muteCount; i++) out.push([0x90, m.muteNoteBase + i, 0]);
    for (let i = 0; i < 8; i++) out.push([0x90, m.sceneNoteBase + i, 0]);
  }
  return out;
}

// Cache de différentiel LED : n'envoie un message que s'il diffère du dernier
// envoyé pour la même clé (typiquement la note). Évite de réécrire tous les
// pads à chaque changement du store.
export class LedDiffCache {
  private last = new Map<string, string>();

  // true si le message doit être envoyé (nouveau ou différent), et le mémorise.
  shouldSend(key: string, msg: readonly number[]): boolean {
    const sig = msg.join(",");
    if (this.last.get(key) === sig) return false;
    this.last.set(key, sig);
    return true;
  }

  // À appeler quand le périphérique (re)branché a perdu son état : tout est à renvoyer.
  clear(): void {
    this.last.clear();
  }
}
