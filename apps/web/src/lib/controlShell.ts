// controlShell.ts — logique du shell de contrôle V3 (un seul conteneur, onglets selon la famille).
// PUR : aucune API navigateur, testable sous node.
//
// Le shell reçoit trois choses : la SÉLECTION, le MODE (design ou perform) et le DOCK.
// Il calcule les onglets à afficher, lesquels sont actifs, et le message d'état.
// Le contenu ne dépend pas de la fenêtre où le shell s'ouvre.
//
// Décisions appliquées (docs/decisions/controls-shell.md) :
//  - onglets : Mouvement, Couleur, Faisceau, Effet, Strobe, Avancé ; 5 visibles au maximum ;
//  - sélection multiple : intersection des modules, onglets absents grisés (ou aucun si rien en commun) ;
//  - effets à armer : jamais en sélection multiple, panneau d'armement seul ;
//  - dock en bas partout ; Perform réduit par défaut, Design ouvert ;
//  - COB : onglets Couleur (RVB, blancs chaud et froid, présets) et Effet (strobe, effets COB et RVB) ;
//  - famille non détectée : repli sur « generic » avec un bandeau de choix.
//
// Note : les modules COB sont complétés ici (couleur et strobe), sans modifier FAMILY_PROFILES,
// pour ne pas changer le rendu de l'interface existante (ControlsDrawer / CobControls).

import {
  fixtureFamily,
  modulesForFixture,
  planSelection,
  type ControlModuleId,
  type FixtureLike,
} from "./controlProfiles";
import { isArmingRequired, type FixtureCategoryId } from "./fixtureCategories";

export type ShellTab = "movement" | "color" | "beam" | "effect" | "strobe" | "advanced";
export type ShellMode = "design" | "perform";
export type DockPosition = "bottom" | "right";

export const SHELL_TAB_ORDER: ShellTab[] = ["movement", "color", "beam", "effect", "strobe", "advanced"];
export const SHELL_TAB_LABEL: Record<ShellTab, string> = {
  movement: "Mouvement",
  color: "Couleur",
  beam: "Faisceau",
  effect: "Effet",
  strobe: "Strobe",
  advanced: "Avancé",
};
export const MAX_VISIBLE_TABS = 5;

// Module de contrôle → onglet du shell.
const TAB_OF_MODULE: Record<ControlModuleId, ShellTab | null> = {
  movement: "movement",
  color: "color",
  colorWheel: "color",
  gobo: "beam",
  optics: "beam",
  strobe: "strobe",
  cob: "effect",
  arming: null, // traité à part (panneau d'armement)
  advanced: "advanced",
};

const COLOR_TYPES = new Set(["red", "green", "blue", "white", "amber", "uv"]);

// Ouverture par défaut du dock.
export const DEFAULT_COLLAPSED: Record<ShellMode, boolean> = { design: false, perform: true };

export interface ShellTabView {
  id: ShellTab;
  label: string;
  enabled: boolean;
  reason?: string; // explication affichée au survol d'un onglet grisé
}

export type ShellStatus = "empty" | "hazard" | "single" | "homogeneous" | "mixed" | "nocommon";

export interface ShellView {
  status: ShellStatus;
  title: string;
  message?: string;
  // Bandeau « famille non détectée : choisir ».
  familyChoiceNeeded: boolean;
  // Projecteurs exclus de la commande groupée (effets à armer).
  excludedIds: string[];
  // Onglets visibles dans l'ordre d'affichage (vides si rien à montrer).
  tabs: ShellTabView[];
  // Onglets accessibles par le menu « … » quand il y en a plus de MAX_VISIBLE_TABS.
  overflowTabs: ShellTab[];
  activeTab: ShellTab | null;
  mode: ShellMode;
  position: DockPosition;
  collapsed: boolean;
}

export interface ShellInput {
  fixtures: FixtureLike[];
  mode: ShellMode;
  position?: DockPosition;
  collapsed?: boolean;
  activeTab?: ShellTab | null;
}

// Modules d'un projecteur pour le shell : ceux de son profil, complétés pour le COB.
export function shellModulesOf(fixture: FixtureLike): ControlModuleId[] {
  const family = fixtureFamily(fixture);
  const modules = modulesForFixture(fixture);
  if (family !== "cob") return modules;
  const types = new Set((fixture.channels ?? []).map((channel) => String(channel.type)));
  // Le COB n'a pas de module strobe : son strobe est dans l'onglet Effet (CobControls, partie effet).
  const extra: ControlModuleId[] = [];
  if ([...types].some((type) => COLOR_TYPES.has(type))) extra.push("color");
  return [...new Set<ControlModuleId>([...extra, ...modules])];
}

// Modules communs à une sélection, au sens du shell : mêmes règles que les onglets (effets à armer exclus).
export function commonShellModules(fixtures: FixtureLike[]): ControlModuleId[] {
  const eligible = fixtures.filter((fixture) => !isArmingRequired(fixtureFamily(fixture)));
  if (eligible.length === 0) return [];
  return groupModules(eligible).common;
}

// Contenu d'un onglet : le module à afficher. « beam » et « color » peuvent afficher plusieurs blocs
// (voir ControlsDrawer) ; ce mapping donne le module principal.
export function moduleOfTab(tab: ShellTab, modules: ControlModuleId[]): ControlModuleId | null {
  switch (tab) {
    case "movement": return modules.includes("movement") ? "movement" : null;
    case "color": return modules.includes("color") ? "color" : modules.includes("cob") ? "cob" : modules.includes("colorWheel") ? "colorWheel" : null;
    case "beam": return modules.includes("gobo") ? "gobo" : modules.includes("optics") ? "optics" : null;
    case "effect": return modules.includes("cob") ? "cob" : null;
    case "strobe": return modules.includes("strobe") ? "strobe" : null;
    case "advanced": return modules.includes("advanced") ? "advanced" : null;
  }
}

// Onglets issus d'une liste de modules, dans l'ordre fixe du shell.
// Un projecteur qui bouge (lyre) regroupe la couleur avec le mouvement dans un seul onglet « Direct » :
// on oriente et on colore sans changer d'onglet.
export function tabsOfModules(modules: ControlModuleId[], family?: FixtureCategoryId): ShellTab[] {
  const mover = modules.includes("movement");
  const found = new Set<ShellTab>();
  for (const moduleId of modules) {
    let tab = TAB_OF_MODULE[moduleId];
    if (mover && tab === "color") tab = "movement";
    if (tab) found.add(tab);
  }
  return SHELL_TAB_ORDER.filter((tab) => found.has(tab));
}

// Nom affiché d'un onglet. Lyres : Direct (direction + couleur), Look (gobo, optiques), Effet (strobe).
// Sélection mixte : le strobe commun s'appelle aussi Effet.
function labelOfTab(id: ShellTab, modules: ControlModuleId[], mixed: boolean): string {
  const mover = modules.includes("movement");
  if (mover && id === "movement") return "Direct";
  if (mover && id === "beam") return "Look";
  if ((mover || mixed) && id === "strobe") return "Effet";
  return SHELL_TAB_LABEL[id];
}

// Ce que sait faire un projecteur, vu d'une sélection MIXTE : une couleur (RVB ou roue) et un strobe.
// Le mouvement, les gobos, etc. ne sont pas communs à tous : on les laisse aux widgets de famille.
function capabilitiesOf(fixture: FixtureLike): ControlModuleId[] {
  const modules = shellModulesOf(fixture);
  const types = new Set((fixture.channels ?? []).map((channel) => String(channel.type)));
  const out: ControlModuleId[] = [];
  if (modules.includes("color") || modules.includes("colorWheel")) out.push("color");
  if (types.has("strobe") || types.has("shutter")) out.push("strobe");
  return out;
}

// Modules d'une sélection groupable. Même famille : intersection des modules de la famille.
// Familles mélangées : intersection des capacités (couleur, strobe). `union` garde tous les modules,
// pour griser les onglets qui n'existent que sur une partie de la sélection.
function groupModules(eligible: FixtureLike[]): { common: ControlModuleId[]; union: ControlModuleId[]; mixed: boolean } {
  const mixed = new Set(eligible.map(fixtureFamily)).size > 1;
  const per = eligible.map(mixed ? capabilitiesOf : shellModulesOf);
  const common = per.length ? per[0].filter((module) => per.every((modules) => modules.includes(module))) : [];
  const union = [...new Set(eligible.map(shellModulesOf).flat())];
  return { common, union, mixed };
}

function visibleAndOverflow(tabs: ShellTabView[]): { visible: ShellTabView[]; overflow: ShellTab[] } {
  if (tabs.length <= MAX_VISIBLE_TABS) return { visible: tabs, overflow: [] };
  return {
    visible: tabs.slice(0, MAX_VISIBLE_TABS - 1),
    overflow: tabs.slice(MAX_VISIBLE_TABS - 1).map((tab) => tab.id),
  };
}

function pickActiveTab(tabs: ShellTabView[], requested: ShellTab | null | undefined): ShellTab | null {
  const enabled = tabs.filter((tab) => tab.enabled);
  if (requested && enabled.some((tab) => tab.id === requested)) return requested;
  return enabled[0]?.id ?? null;
}

const FAMILY_LABEL: Record<FixtureCategoryId, string> = {
  lyre_spot: "Lyre spot",
  lyre_wash: "Lyre wash",
  lyre_beam: "Lyre beam",
  scanner: "Scanner",
  par_led: "PAR LED",
  led_bar: "Barre LED",
  strobe: "Stroboscope",
  blinder: "Blinder",
  uv: "UV",
  conventional: "Projecteur",
  gobo_projector: "Gobo",
  cob: "COB",
  laser: "Laser",
  smoke: "Machine à fumée",
  hazer: "Hazer",
  co2: "CO₂",
  fan: "Ventilateur",
  pyro: "Pyro",
  video: "Vidéo",
  generic: "Projecteur",
};

// Titre court : « Projecteur 03 · COB » ou « 3 projecteurs ».
function titleOf(fixtures: FixtureLike[]): string {
  if (fixtures.length === 1) return `${fixtures[0].name} · ${FAMILY_LABEL[fixtureFamily(fixtures[0])]}`;
  return `${fixtures.length} projecteurs`;
}

// Construit la vue du shell à partir de la sélection, du mode et du dock.
export function buildShellView(input: ShellInput): ShellView {
  const { fixtures, mode } = input;
  const position: DockPosition = input.position ?? "bottom";
  const collapsed = input.collapsed ?? DEFAULT_COLLAPSED[mode];
  const base = { mode, position, collapsed, overflowTabs: [] as ShellTab[], activeTab: null as ShellTab | null };

  if (fixtures.length === 0) {
    return {
      ...base,
      status: "empty",
      title: "Aucune sélection",
      message: "Sélectionne un projecteur pour afficher ses réglages.",
      familyChoiceNeeded: false,
      excludedIds: [],
      tabs: [],
    };
  }

  const plan = planSelection(fixtures);

  // Effets à armer : tous ceux de la sélection se pilotent seuls (aucun onglet).
  if (plan.mode === "hazard" || fixtures.every((fixture) => isArmingRequired(fixtureFamily(fixture)))) {
    return {
      ...base,
      status: "hazard",
      title: titleOf(fixtures),
      message: "Effet à armer : se pilote seul, dans son panneau d'armement.",
      familyChoiceNeeded: false,
      excludedIds: fixtures.filter((fixture) => isArmingRequired(fixtureFamily(fixture))).map((f) => String(f.nodeId ?? f.name)),
      tabs: [],
    };
  }

  if (plan.mode === "single") {
    const fixture = fixtures[0];
    const family = fixtureFamily(fixture);
    const familyChoiceNeeded = family === "generic";
    const fixtureModules = shellModulesOf(fixture);
    const tabs: ShellTabView[] = tabsOfModules(fixtureModules, family).map((id) => ({
      id,
      label: labelOfTab(id, fixtureModules, false),
      enabled: true,
    }));
    const { visible, overflow } = visibleAndOverflow(tabs);
    return {
      ...base,
      status: "single",
      title: titleOf(fixtures),
      message: familyChoiceNeeded ? "Famille non détectée : choisir la famille du projecteur." : undefined,
      familyChoiceNeeded,
      excludedIds: [],
      tabs: visible,
      overflowTabs: overflow,
      activeTab: pickActiveTab(visible, input.activeTab),
    };
  }

  // Sélection multiple : intersection sur les projecteurs groupables (les effets à armer sont exclus).
  const eligible = fixtures.filter((fixture) => !isArmingRequired(fixtureFamily(fixture)));
  const { common, union, mixed } = groupModules(eligible);
  const partialModules = union.filter((module) => !common.includes(module));
  // Les onglets sont nommés d'après tous les modules de la sélection (Direct / Look dès qu'une lyre est dedans).
  const commonTabs = tabsOfModules(common);
  // Mélange de familles : on grise « Direct » et « Look » (réservés aux lyres), pas les onglets propres au COB.
  const partialTabs = tabsOfModules(partialModules)
    .filter((tab) => !commonTabs.includes(tab))
    .filter((tab) => !mixed || tab === "movement" || tab === "beam");
  const status: ShellStatus = mixed ? "mixed" : "homogeneous";
  const labelModules = union;

  if (commonTabs.length === 0) {
    return {
      ...base,
      status: "nocommon",
      title: titleOf(fixtures),
      message: "Aucun réglage commun à ces projecteurs. Sélectionne une seule famille.",
      familyChoiceNeeded: false,
      excludedIds: plan.excluded,
      tabs: [],
    };
  }

  // Onglets communs actifs ; onglets présents seulement sur une partie grisés avec une explication.
  const tabs: ShellTabView[] = [
    ...commonTabs.map((id) => ({ id, label: labelOfTab(id, labelModules, mixed), enabled: true })),
    ...partialTabs.map((id) => ({
      id,
      label: labelOfTab(id, labelModules, mixed),
      enabled: false,
      reason: "Disponible seulement si la sélection ne contient que des projecteurs qui ont cette fonction.",
    })),
  ];
  const { visible, overflow } = visibleAndOverflow(tabs);

  return {
    ...base,
    status,
    title: titleOf(fixtures),
    message: plan.excluded.length > 0 ? `${plan.excluded.length} effet(s) à armer exclus de la sélection.` : undefined,
    familyChoiceNeeded: false,
    excludedIds: plan.excluded,
    tabs: visible,
    overflowTabs: overflow,
    activeTab: pickActiveTab(visible, input.activeTab),
  };
}
