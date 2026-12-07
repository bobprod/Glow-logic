// ─────────────────────────────────────────────────────────────────────────
// groupSelectors.ts — fonctions pures sur les groupes de projecteurs.
// Aucune dépendance au store : testables sous node (tests/groupSelectors.test.ts).
//
// Règle : la clé d'un projecteur dans un groupe est son id DB numérique
// (PatchedFixture.id). Un projecteur n'appartient qu'à UN groupe.
// ─────────────────────────────────────────────────────────────────────────

// Forme minimale d'un projecteur du store (sous-ensemble de PatchedFixture).
export interface FixtureRef {
  id: number;
  nodeId?: string;
}

// Forme minimale d'un nœud du canevas (PatchPanel : node.id = fixture-<timestamp>, data.fixtureId = id DB).
export interface CanvasNodeRef {
  id: string;
  data?: { fixtureId?: number };
}

// Forme minimale d'un groupe (sous-ensemble de DmxGroup de showPlayerSlice).
export interface GroupRef {
  id: string;
  fixtureIds: string[];
}

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;

export function isDbId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// Id DB numérique d'un projecteur du store, ou null si ce n'est pas un entier positif.
export function fixtureDbId(fixture: FixtureRef): number | null {
  return isDbId(fixture.id) ? fixture.id : null;
}

// Convertit une clé de sélection en id DB. Ne devine jamais : null si introuvable.
// Ordre : nodeId du store (ou fixture-<id>), nœud du canevas, puis id numérique brut.
export function dbIdFromSelectionKey(
  key: string,
  fixtures: FixtureRef[],
  canvasNodes: CanvasNodeRef[] = [],
): number | null {
  const normalized = String(key);

  const byNodeId = fixtures.find((fixture) => (fixture.nodeId ?? `fixture-${fixture.id}`) === normalized);
  if (byNodeId) return fixtureDbId(byNodeId);

  const canvasNode = canvasNodes.find((node) => node.id === normalized);
  if (canvasNode) {
    const linked = canvasNode.data?.fixtureId;
    return isDbId(linked) && fixtures.some((fixture) => fixture.id === linked) ? linked : null;
  }

  if (POSITIVE_INT_PATTERN.test(normalized)) {
    const numeric = Number(normalized);
    return fixtures.some((fixture) => fixture.id === numeric) ? numeric : null;
  }

  return null;
}

export interface ResolvedSelection {
  ids: number[];
  refused: string[];
}

// Convertit une liste de clés de sélection. Les clés refusées sont renvoyées, jamais ignorées en silence.
export function resolveSelectionKeys(
  keys: string[],
  fixtures: FixtureRef[],
  canvasNodes: CanvasNodeRef[] = [],
): ResolvedSelection {
  const ids = new Set<number>();
  const refused: string[] = [];
  keys.forEach((key) => {
    const id = dbIdFromSelectionKey(key, fixtures, canvasNodes);
    if (id === null) refused.push(String(key));
    else ids.add(id);
  });
  return { ids: [...ids], refused };
}

// Le groupe qui contient cet id DB (au plus un, grâce à l'exclusivité), sinon undefined.
export function getGroupForFixture<G extends GroupRef>(groups: G[], fixtureDbIdValue: number): G | undefined {
  const key = String(fixtureDbIdValue);
  return groups.find((group) => group.fixtureIds.includes(key));
}

export function getGroupById<G extends GroupRef>(groups: G[], id: string | number): G | undefined {
  const key = String(id);
  return groups.find((group) => group.id === key);
}

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

// Retire les ids de tous les groupes puis les ajoute au groupe cible (sans doublon).
// Renvoie null si le groupe cible n'existe pas. `changed` = groupes dont les membres ont bougé.
export function moveFixturesToGroup<G extends GroupRef>(
  groups: G[],
  fixtureIds: string[],
  targetId: string,
): { groups: G[]; changed: G[] } | null {
  if (!groups.some((group) => group.id === targetId)) return null;
  const moving = [...new Set(fixtureIds.map(String))];
  const movingSet = new Set(moving);

  const next = groups.map((group) => {
    const fixtureIdsNext = group.id === targetId
      // La cible garde l'ordre de ses membres existants et n'ajoute que les absents.
      ? [...group.fixtureIds, ...moving.filter((id) => !group.fixtureIds.includes(id))]
      : group.fixtureIds.filter((id) => !movingSet.has(id));
    return sameIds(fixtureIdsNext, group.fixtureIds) ? group : { ...group, fixtureIds: fixtureIdsNext };
  });

  const changed = next.filter((group, index) => group !== groups[index]);
  return { groups: next, changed };
}

export interface GroupIdRemapState<G extends GroupRef & { color: string }> {
  dmxGroups: G[];
  groupLevels: Record<string, number>;
  groupMutes: Record<string, boolean>;
  groupColors: Record<string, string>;
  selectedStageGroup: string | null;
}

// Remappe l'id d'un groupe (id local -> id serveur) sans perdre niveaux, mutes, couleurs ni la sélection.
// Les valeurs de l'ancien id sont copiées vers le nouveau AVANT suppression de l'ancien.
export function remapGroupId<S extends GroupIdRemapState<GroupRef & { color: string }>>(
  state: S,
  oldId: string,
  newId: string,
): S {
  if (oldId === newId) return state;
  const previous = state.dmxGroups.find((group) => group.id === oldId);

  const groupLevels = { ...state.groupLevels, [newId]: state.groupLevels[oldId] ?? 80 };
  const groupMutes = { ...state.groupMutes, [newId]: state.groupMutes[oldId] ?? false };
  const groupColors = { ...state.groupColors, [newId]: state.groupColors[oldId] ?? previous?.color ?? "#22d3ee" };
  delete groupLevels[oldId];
  delete groupMutes[oldId];
  delete groupColors[oldId];

  return {
    ...state,
    dmxGroups: state.dmxGroups.map((group) => (group.id === oldId ? { ...group, id: newId } : group)),
    groupLevels,
    groupMutes,
    groupColors,
    selectedStageGroup: state.selectedStageGroup === oldId ? newId : state.selectedStageGroup,
  };
}

export interface GroupApiPayload {
  id: number | undefined;
  name: string;
  role: string | null;
  color: string;
  fixtureIds: number[];
}

// Construit le corps envoyé au serveur. Ne filtre jamais en silence : les clés refusées sont renvoyées.
// id non numérique = groupe local pas encore créé côté serveur (id omis, création).
export function buildGroupPayload(
  group: GroupRef & { name: string; color: string; backendZone?: string },
  fixtures: FixtureRef[],
  canvasNodes: CanvasNodeRef[] = [],
): { ok: true; payload: GroupApiPayload } | { ok: false; refused: string[] } {
  const { ids, refused } = resolveSelectionKeys(group.fixtureIds, fixtures, canvasNodes);
  if (refused.length > 0) return { ok: false, refused };
  return {
    ok: true,
    payload: {
      id: POSITIVE_INT_PATTERN.test(group.id) ? Number(group.id) : undefined,
      name: group.name,
      role: group.backendZone ?? null,
      color: group.color,
      fixtureIds: ids,
    },
  };
}

// Geste sur la pastille texte d'un projecteur du plan : 'group' si le projecteur appartient à un groupe,
// sinon 'fixture'. Le cercle FX, lui, sélectionne toujours le projecteur.
export type FixtureClickTarget = "group" | "fixture";

export function resolveFixtureClick<G extends GroupRef>(
  fixture: FixtureRef,
  groups: G[],
): { target: FixtureClickTarget; group?: G } {
  const dbId = fixtureDbId(fixture);
  const group = dbId === null ? undefined : getGroupForFixture(groups, dbId);
  return group ? { target: "group", group } : { target: "fixture" };
}

// ── Annulation / rétablissement des groupes ──────────────────────────────

// Vrai si l'id est celui d'un groupe créé sur le serveur (entier positif). Un id local ne l'est jamais.
export function isServerGroupId(id: string): boolean {
  return POSITIVE_INT_PATTERN.test(id);
}

// Id local temporaire (jamais numérique) pour un groupe pas encore synchronisé.
export function makeLocalGroupId(prefix: string, seed: number, salt: string): string {
  return `${prefix}-${seed.toString(36)}-${salt}`;
}

// Suit un id local remappé vers son id serveur (alias id -> id, chaînés). Boucle protégée.
export function resolveGroupAlias(aliases: ReadonlyMap<string, string>, id: string): string {
  let current = id;
  const visited = new Set<string>();
  while (aliases.has(current) && !visited.has(current)) {
    visited.add(current);
    current = aliases.get(current) as string;
  }
  return current;
}

// Une affectation « groupe -> projecteurs » (ids DB en chaînes), utilisée par l'historique.
export interface FixtureAssignment {
  id: string;
  fixtureIds: string[];
}

// Remplace les projecteurs des groupes listés. Les autres groupes ne bougent pas.
export function setGroupFixtureIds<G extends GroupRef>(groups: G[], assignments: FixtureAssignment[]): G[] {
  const byId = new Map<string, string[]>(assignments.map((assignment) => [assignment.id, assignment.fixtureIds]));
  return groups.map((group) => {
    const next = byId.get(group.id);
    return next ? { ...group, fixtureIds: [...next] } : group;
  });
}

// Corps de RECRÉATION (annulation d'une suppression ou d'une création) : l'ancien id serveur n'existe
// plus, donc l'id est toujours omis (le serveur attribue un nouvel id). Les clés refusées sont renvoyées.
export function buildGroupCreatePayload(
  group: GroupRef & { name: string; color: string; backendZone?: string },
  fixtures: FixtureRef[],
  canvasNodes: CanvasNodeRef[] = [],
): { ok: true; payload: GroupApiPayload } | { ok: false; refused: string[] } {
  return buildGroupPayload({ ...group, id: "" }, fixtures, canvasNodes);
}

export interface GroupStateLike<G extends GroupRef & { order: number }> {
  dmxGroups: G[];
  groupLevels: Record<string, number>;
  groupMutes: Record<string, boolean>;
  groupColors: Record<string, string>;
  selectedStageGroup: string | null;
}

function renumberGroups<G extends { order: number }>(groups: G[]): G[] {
  return [...groups].sort((a, b) => a.order - b.order).map((group, order) => ({ ...group, order }));
}

// Retire un groupe de l'état : son niveau, son mute et sa couleur partent avec lui ; la sélection est vidée si elle le visait.
export function removeGroupState<G extends GroupRef & { order: number }, S extends GroupStateLike<G>>(
  state: S,
  id: string,
): S {
  const groupLevels = { ...state.groupLevels };
  const groupMutes = { ...state.groupMutes };
  const groupColors = { ...state.groupColors };
  delete groupLevels[id];
  delete groupMutes[id];
  delete groupColors[id];
  return {
    ...state,
    dmxGroups: renumberGroups(state.dmxGroups.filter((group) => group.id !== id)),
    groupLevels,
    groupMutes,
    groupColors,
    selectedStageGroup: state.selectedStageGroup === id ? null : state.selectedStageGroup,
  };
}

// Réinsère un groupe à sa position d'origine, avec ses niveau/mute/couleur. Ne fait rien si l'id existe déjà.
export function insertGroupState<G extends GroupRef & { order: number }, S extends GroupStateLike<G>>(
  state: S,
  group: G,
  index: number,
  levels: { level: number; mute: boolean; color: string },
  select: boolean,
): S {
  if (state.dmxGroups.some((candidate) => candidate.id === group.id)) return state;
  const groups = [...state.dmxGroups].sort((a, b) => a.order - b.order);
  groups.splice(Math.max(0, Math.min(index, groups.length)), 0, group);
  return {
    ...state,
    dmxGroups: renumberGroups(groups),
    groupLevels: { ...state.groupLevels, [group.id]: levels.level },
    groupMutes: { ...state.groupMutes, [group.id]: levels.mute },
    groupColors: { ...state.groupColors, [group.id]: levels.color },
    selectedStageGroup: select ? group.id : state.selectedStageGroup,
  };
}
