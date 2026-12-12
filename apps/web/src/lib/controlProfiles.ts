// controlProfiles.ts — quels modules de contrôle afficher selon la famille du projecteur
// et selon la sélection (un seul projecteur, plusieurs de même famille, sélection mixte).
// PUR : aucune API navigateur, testable sous node.
//
// Règles :
//  - un module n'apparaît que si le projecteur a les canaux correspondants ;
//  - une sélection multiple affiche l'INTERSECTION des modules (rien d'ignoré en silence) ;
//  - les familles dangereuses (laser, pyro) et les effets à armer (fumée, hazer, CO2,
//    ventilateur) ne suivent JAMAIS une sélection multiple : ils se pilotent seuls.

import {
  inferFixtureCategory,
  isArmingRequired,
  type FixtureCategoryId,
} from "./fixtureCategories";

export type ControlModuleId =
  | "movement"
  | "color"
  | "colorWheel"
  | "gobo"
  | "optics"
  | "strobe"
  | "cob"
  | "arming"
  | "advanced";

export const MODULE_LABELS: Record<ControlModuleId, string> = {
  movement: "Mouvement",
  color: "Couleur",
  colorWheel: "Couleur",
  gobo: "Gobos",
  optics: "Optiques",
  strobe: "Strobe",
  cob: "COB",
  arming: "Sécurité",
  advanced: "Avancé",
};

// Canaux que le module COB pilote lui-même (effets et son) : ils ne doivent pas aussi apparaître dans « Avancé ».
export const COB_COVERED_TYPES = new Set(["macro", "sound"]);

// Canaux (types) qui rendent un module utile. « any-of » : un seul suffit.
const MODULE_CHANNELS: Record<ControlModuleId, string[] | null> = {
  movement: ["pan", "tilt"],
  color: ["red", "green", "blue", "white", "amber", "uv"],
  colorWheel: ["color_wheel", "color"],
  gobo: ["gobo"],
  optics: ["prism", "focus", "zoom"],
  strobe: ["strobe", "shutter", "speed"],
  cob: ["white", "macro"],
  arming: null, // toujours disponible pour une famille à armer
  advanced: null, // calculé : canaux non couverts par les autres modules
};

// Canaux déjà gérés par la bande rapide ou par un module : ils ne vont pas dans « Avancé ».
const COVERED_TYPES = new Set([
  "dimmer", "intensity",
  "pan", "tilt", "pan_fine", "tilt_fine",
  "red", "green", "blue", "white", "amber", "uv",
  "color_wheel", "color",
  "gobo", "prism", "focus", "zoom",
  "strobe", "shutter", "speed",
]);

// Ordre d'affichage des modules par famille (le premier est ouvert au départ).
export const FAMILY_PROFILES: Record<FixtureCategoryId, ControlModuleId[]> = {
  lyre_spot: ["movement", "colorWheel", "gobo", "optics", "strobe", "advanced"],
  lyre_wash: ["movement", "color", "colorWheel", "optics", "strobe", "advanced"],
  lyre_beam: ["movement", "colorWheel", "gobo", "optics", "strobe", "advanced"],
  scanner: ["movement", "colorWheel", "gobo", "strobe", "advanced"],
  par_led: ["color", "strobe", "advanced"],
  cob: ["cob", "advanced"],
  led_bar: ["color", "strobe", "advanced"],
  strobe: ["strobe", "advanced"],
  blinder: ["color", "strobe", "advanced"],
  uv: ["color", "strobe", "advanced"],
  conventional: ["strobe", "advanced"],
  gobo_projector: ["colorWheel", "gobo", "optics", "strobe", "advanced"],
  laser: ["arming", "advanced"],
  smoke: ["arming"],
  hazer: ["arming"],
  co2: ["arming"],
  fan: ["arming"],
  pyro: ["arming"],
  video: ["advanced"],
  generic: ["color", "colorWheel", "movement", "gobo", "optics", "strobe", "advanced"],
};

export interface FixtureLike {
  nodeId?: string | null;
  name: string;
  category?: FixtureCategoryId | null;
  channels?: Array<{ type: string }> | null;
}

export function fixtureId(fixture: FixtureLike): string {
  return String(fixture.nodeId ?? fixture.name);
}

export function fixtureFamily(fixture: FixtureLike): FixtureCategoryId {
  return (
    fixture.category ??
    inferFixtureCategory(fixture.name, (fixture.channels ?? []).map((channel) => String(channel.type)))
  );
}

// Modules d'un projecteur : profil de sa famille ∩ canaux qu'il possède.
export function modulesForFixture(fixture: FixtureLike): ControlModuleId[] {
  const family = fixtureFamily(fixture);
  const types = new Set((fixture.channels ?? []).map((channel) => String(channel.type)));
  return FAMILY_PROFILES[family].filter((module) => {
    if (module === "arming") return isArmingRequired(family);
    if (module === "advanced") {
      const cob = family === "cob";
      return [...types].some((type) => !COVERED_TYPES.has(type) && !(cob && COB_COVERED_TYPES.has(type)));
    }
    const needed = MODULE_CHANNELS[module];
    return needed ? needed.some((type) => types.has(type)) : true;
  });
}

export type SelectionMode = "none" | "single" | "homogeneous" | "mixed" | "hazard";

export interface FamilyGroup {
  id: FixtureCategoryId;
  count: number;
  ids: string[];
}

export interface SelectionPlan {
  mode: SelectionMode;
  // Familles présentes (pastilles « 6 PAR · 2 Lyres »), dans l'ordre d'apparition.
  families: FamilyGroup[];
  // Projecteurs à armer (laser, pyro…) exclus des commandes groupées.
  excluded: string[];
  // Modules communs à tous les projecteurs groupables (intersection), dans l'ordre du premier.
  modules: ControlModuleId[];
  // Modules présents sur une partie seulement de la sélection : aide « cliquer la famille ».
  partialModules: ControlModuleId[];
}

export function planSelection(fixtures: FixtureLike[]): SelectionPlan {
  const empty: SelectionPlan = { mode: "none", families: [], excluded: [], modules: [], partialModules: [] };
  if (fixtures.length === 0) return empty;

  const groups = new Map<FixtureCategoryId, FamilyGroup>();
  for (const fixture of fixtures) {
    const id = fixtureFamily(fixture);
    const group = groups.get(id) ?? { id, count: 0, ids: [] };
    group.count += 1;
    group.ids.push(fixtureId(fixture));
    groups.set(id, group);
  }
  const families = [...groups.values()];

  if (fixtures.length === 1) {
    return { ...empty, mode: "single", families, modules: modulesForFixture(fixtures[0]) };
  }

  const excluded = fixtures.filter((f) => isArmingRequired(fixtureFamily(f))).map(fixtureId);
  const eligible = fixtures.filter((f) => !isArmingRequired(fixtureFamily(f)));

  if (eligible.length === 0) {
    return { ...empty, mode: "hazard", families, excluded, modules: ["arming"] };
  }

  const perFixture = eligible.map(modulesForFixture);
  const common = perFixture[0].filter((module) => perFixture.every((modules) => modules.includes(module)));
  const union = new Set<ControlModuleId>(perFixture.flat());
  const partialModules = [...union].filter((module) => !common.includes(module));
  const eligibleFamilies = new Set(eligible.map(fixtureFamily));

  return {
    mode: eligibleFamilies.size === 1 ? "homogeneous" : "mixed",
    families,
    excluded,
    modules: common,
    partialModules,
  };
}

// Sous-sélection par famille : la pastille « 2 Lyres » réduit la sélection à ces projecteurs.
export function idsOfFamily(plan: SelectionPlan, family: FixtureCategoryId): string[] {
  return plan.families.find((group) => group.id === family)?.ids ?? [];
}
