// Création des projecteurs du Patch : un seul chemin pour l'assistant, la feuille « Ajouter des projecteurs » et la copie.
import useStore from '../store/useStore';
import { API_BASE } from './config';
import { fixtureNodeId } from './patchSync';
import { normalizeFixtureRecord, patchSync } from '../store/slices/smartModeSlice';
import { DEFAULT_GROUPS, type FixtureGroup } from '../components/patch/patchPanelData';

type Position = { x: number; y: number };

/** Ce qui décrit un modèle de projecteur, sans son nom ni son adresse. */
export type FixtureModel = {
  manufacturer?: string | null;
  channels: Array<{ channel?: number; type?: string }>;
  modes?: unknown;
  notes?: string | null;
  category?: string | null;
  gridPosition?: unknown;
};

/**
 * Pose une fiche enregistrée sur le patch. Son nœud porte l'id que le store donne au projecteur : c'est lui que
 * la sélection partage avec Programmer et le plan. La fiche entre dans le store en même temps que le nœud, sinon
 * la synchronisation prend ce nœud pour celui d'une fiche supprimée et le retire.
 */
export function placeFixture(fixtureId: number, type: string | undefined, position: Position, data: Record<string, any>): string {
  const { fixtures: known, nodes, addNode, updateNodeData } = useStore.getState();
  patchSync.place(fixtureId);
  if (!known.some((fixture) => fixture.id === fixtureId)) {
    const { fixtureName: name, universe, startAddress, totalChannels, channels, modes } = data;
    useStore.setState({ fixtures: [...known, normalizeFixtureRecord({ id: fixtureId, name, universe, startAddress, totalChannels, channels, modes })] });
  }
  const linked = nodes.find((node) => node.data?.fixtureId === fixtureId);
  if (linked) {
    updateNodeData(linked.id, data);
    return linked.id;
  }
  const nodeId = fixtureNodeId(fixtureId);
  addNode({ id: nodeId, type, position, data: { ...data, fixtureId } });
  return nodeId;
}

/** Enregistre une nouvelle fiche avec son patch, puis la pose. Lève une erreur si le serveur la refuse. */
export async function createFixture(
  model: FixtureModel,
  patch: { name: string; universe: number; startAddress: number },
  node: { type?: string; position: Position; data?: Record<string, any> },
): Promise<{ fixtureId: number; nodeId: string }> {
  const response = await fetch(`${API_BASE}/api/fixtures`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...model, ...patch }),
  });
  if (!response.ok) throw new Error('fixture_create_failed');
  const fixtureId = Number((await response.json()).id);
  const nodeId = placeFixture(fixtureId, node.type ?? 'fixtureNode', node.position, {
    ...node.data,
    label: patch.name,
    fixtureName: patch.name,
    fixtureId,
    totalChannels: model.channels.length,
    startAddress: patch.startAddress,
    channel: patch.startAddress,
    universe: patch.universe,
    channels: model.channels,
    modes: model.modes,
  });
  return { fixtureId, nodeId };
}

/** Crée plusieurs projecteurs du même modèle et les range dans un groupe (créé au besoin). */
export async function createFixtures(options: {
  model: FixtureModel;
  names: string[];
  starts: number[];
  universe: number;
  /** Nombre de projecteurs déjà posés : les nouveaux se placent à la suite sur la grille. */
  firstIndex: number;
  groupName: string | null;
  groups: FixtureGroup[];
}): Promise<string[]> {
  const { model, names, starts, universe, firstIndex, groupName, groups } = options;
  const fixtureIds: number[] = [];
  const nodeIds: string[] = [];
  for (let index = 0; index < names.length; index++) {
    const slot = firstIndex + index;
    const created = await createFixture(model, { name: names[index], universe, startAddress: starts[index] }, {
      position: { x: 120 + (slot % 6) * 120, y: 120 + Math.floor(slot / 6) * 110 },
    });
    fixtureIds.push(created.fixtureId);
    nodeIds.push(created.nodeId);
  }
  if (groupName) {
    const definition = DEFAULT_GROUPS.find((group) => group.name === groupName) ?? { role: 'custom', color: '#06b6d4' };
    const existing = groups.find((group) => group.name.toLowerCase() === groupName.toLowerCase());
    await fetch(`${API_BASE}/api/fixture-groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: existing?.id,
        name: groupName,
        role: definition.role,
        color: definition.color,
        fixtureIds: Array.from(new Set([...(existing?.fixtureIds ?? []), ...fixtureIds])),
      }),
    });
  }
  return nodeIds;
}
