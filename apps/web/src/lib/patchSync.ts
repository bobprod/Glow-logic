// Synchronisation fiches (base) → nœuds du Patch.
// Une fiche enregistrée en base doit toujours apparaître dans la fenêtre Patch : si elle n'a pas de nœud
// sur le canevas, on en crée un avec son numéro et son univers. Fonction pure, sans effet de bord.

export type SyncFixture = {
  id: number;
  name: string;
  universe: number;
  startAddress: number;
  totalChannels: number;
  channels?: unknown[];
};

export type SyncNode = {
  id: string;
  type?: string;
  data?: { fixtureId?: number };
};

export type NewFixtureNode = {
  id: string;
  type: 'fixtureNode';
  position: { x: number; y: number };
  data: {
    label: string;
    fixtureName: string;
    fixtureId: number;
    totalChannels: number;
    startAddress: number;
    universe: number;
    channels: unknown[];
  };
};

/**
 * Nœuds liés à une fiche qui n'existe plus en base (fiche supprimée). Vide si la liste de fiches est vide,
 * pour ne jamais effacer le patch parce que le chargement a échoué.
 */
export function orphanFixtureNodeIds(fixtures: SyncFixture[], nodes: SyncNode[]): string[] {
  if (fixtures.length === 0) return [];
  const known = new Set(fixtures.map((fixture) => fixture.id));
  return nodes
    .filter((node) => (node.type === 'fixtureNode' || node.type === 'dmxOutput' || node.type === 'artnetOut')
      && typeof node.data?.fixtureId === 'number'
      && !known.has(node.data.fixtureId))
    .map((node) => node.id);
}

/**
 * Ancien projecteur fictif « PAR LED 1 » (id dmx-1) créé par défaut avant la synchronisation avec la base.
 * Il n'a jamais de fiche : on le repère uniquement par son id d'origine et l'absence de fiche liée.
 */
export function legacyPlaceholderNodeIds(nodes: SyncNode[]): string[] {
  return nodes
    .filter((node) => node.id === 'dmx-1' && node.type === 'dmxOutput' && node.data?.fixtureId === undefined)
    .map((node) => node.id);
}

/** Renvoie les nœuds à créer pour les fiches qui n'en ont pas encore (ordre conservé, sans doublon). */
export function missingFixtureNodes(fixtures: SyncFixture[], nodes: SyncNode[]): NewFixtureNode[] {
  const linked = new Set(
    nodes
      .filter((node) => node.type === 'fixtureNode' || node.type === 'dmxOutput' || node.type === 'artnetOut')
      .map((node) => node.data?.fixtureId)
      .filter((id): id is number => typeof id === 'number'),
  );
  const created: NewFixtureNode[] = [];
  fixtures.forEach((fixture, index) => {
    if (linked.has(fixture.id)) return;
    linked.add(fixture.id);
    created.push({
      id: `fixture-${fixture.id}`,
      type: 'fixtureNode',
      // Grille de placement simple, même logique que l'ajout de projecteurs
      position: { x: 120 + (index % 6) * 120, y: 120 + Math.floor(index / 6) * 110 },
      data: {
        label: fixture.name,
        fixtureName: fixture.name,
        fixtureId: fixture.id,
        totalChannels: fixture.totalChannels,
        startAddress: fixture.startAddress,
        universe: fixture.universe,
        channels: Array.isArray(fixture.channels) ? fixture.channels : [],
      },
    });
  });
  return created;
}
