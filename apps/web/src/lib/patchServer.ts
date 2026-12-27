// Le patch (univers, numéro DMX, nom, présence) est enregistré sur le serveur. L'écran Patch ne fait que l'afficher :
//   • un réglage fait ici part au serveur, quel que soit le geste (glisser, champ, Ctrl+Z, projet ouvert) ;
//   • tout autre navigateur reçoit `patch_changed`, relit les fiches et prend les valeurs du serveur.
// Seule exception : une fiche d'avant l'enregistrement du patch (`patchSaved: false`). Son vrai patch n'existe que
// dans le navigateur, on l'envoie donc au serveur au lieu de l'écraser.

export type PatchValues = { name: string; universe: number; startAddress: number };
export type PatchUpdate = Partial<PatchValues> & { patched?: boolean };

export type ServerFixture = {
  id: number;
  name: string;
  universe?: number;
  start_address?: number;
  patched?: boolean;
  patchSaved?: boolean;
};

export type PatchNode = { id: string; data?: Record<string, unknown> };
type LinkedNode = PatchNode & { data: Record<string, unknown> & { fixtureId: number } };

/** Réponse du serveur à un enregistrement : accepté, refusé (inutile de réessayer), ou injoignable. */
export type SendResult = "ok" | "refused" | "offline";

const SEND_DELAY_MS = 250; // un glisser ou une frappe donne un seul envoi

const isLinked = (node: PatchNode): node is LinkedNode => typeof node.data?.fixtureId === "number";

const serverValues = (fixture: ServerFixture): PatchValues => ({
  name: fixture.name,
  universe: Number(fixture.universe) || 1,
  startAddress: Number(fixture.start_address) || 1,
});

function nodeValues(node: LinkedNode, fallback: PatchValues): PatchValues {
  const { data } = node;
  return {
    name: String(data.fixtureName ?? data.label ?? "").trim() || fallback.name,
    universe: Number(data.universe) || fallback.universe,
    startAddress: Number(data.startAddress ?? data.channel) || fallback.startAddress,
  };
}

function difference(wanted: PatchValues, known: PatchValues): PatchUpdate {
  const update: PatchUpdate = {};
  if (wanted.name !== known.name) update.name = wanted.name;
  if (wanted.universe !== known.universe) update.universe = wanted.universe;
  if (wanted.startAddress !== known.startAddress) update.startAddress = wanted.startAddress;
  return update;
}

export class PatchSync {
  /** Dernier état connu du serveur, par fiche. Vide tant que les fiches n'ont pas été lues : rien ne part avant. */
  private known = new Map<number, PatchValues & { patched: boolean }>();
  /** Fiches dont le réglage local n'est pas encore confirmé par le serveur. */
  private pending = new Map<number, PatchUpdate>();
  private removed = new Set<number>();
  /** Réglages refusés : la prochaine lecture remet la valeur du serveur. */
  private refused = new Set<number>();
  /** Moment du dernier réglage local de chaque fiche : une lecture partie avant ne doit pas l'écraser. */
  private touchedAt = new Map<number, number>();
  private clock = 0;
  private nodes: PatchNode[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending = false;

  constructor(
    private send: (fixtureId: number, update: PatchUpdate) => Promise<SendResult>,
    private onProblem: (result: Exclude<SendResult, "ok">) => void = () => {},
  ) {}

  /** À appeler avant de lire les fiches ; la valeur est rendue à `reconcile`. */
  beginRead(): number {
    return this.clock;
  }

  /**
   * Fiche posée sur le patch par un geste de l'utilisateur, à appeler avant de poser son nœud. Tout son réglage part
   * au serveur, même si la fiche n'a pas encore été lue (elle vient d'être créée).
   */
  place(fixtureId: number) {
    this.removed.delete(fixtureId);
    this.known.set(fixtureId, { name: "", universe: 0, startAddress: 0, patched: false });
    this.touchedAt.set(fixtureId, ++this.clock);
  }

  /** Les nœuds du Patch ont changé : programme l'envoi de ce qui diffère du serveur. */
  nodesChanged(nodes: PatchNode[]) {
    this.nodes = nodes;
    const seen = new Set<number>();
    for (const node of nodes) {
      // Ancienne copie liée à la même fiche : le premier nœud, l'original, fait foi.
      if (!isLinked(node) || seen.has(node.data.fixtureId)) continue;
      const id = node.data.fixtureId;
      seen.add(id);
      this.removed.delete(id);
      const known = this.known.get(id);
      if (!known) continue;
      const update = difference(nodeValues(node, known), known);
      if (!known.patched) update.patched = true;
      this.want(id, update);
    }
  }

  /** Retire une fiche du patch. Son nœud doit déjà être parti ; s'il revient (Ctrl+Z), la fiche est remise. */
  remove(fixtureId: number) {
    this.removed.add(fixtureId);
    this.want(fixtureId, { patched: false });
  }

  /**
   * Fiches lues sur le serveur : rend les nœuds alignés dessus et les ids des fiches présentes dans le patch.
   * Un réglage local pas encore confirmé est gardé. `newerIds` : fiches posées ici depuis le début de la lecture,
   * absentes de la réponse mais bien vivantes.
   */
  reconcile<N extends PatchNode>(fixtures: ServerFixture[], nodes: N[], readStartedAt: number): { nodes: N[]; patchedIds: Set<number>; newerIds: Set<number> } {
    const byId = new Map(fixtures.map((fixture) => [fixture.id, fixture]));
    const patchedIds = new Set<number>();
    const newerIds = new Set<number>();
    const fromServer = new Set<number>();
    const linkedIds = new Set(nodes.flatMap((node) => (isLinked(node) ? [node.data.fixtureId] : [])));

    for (const fixture of fixtures) {
      const id = fixture.id;
      const local = this.pending.has(id) || (this.touchedAt.get(id) ?? 0) > readStartedAt;
      const patched = local ? !this.removed.has(id) : fixture.patched !== false;
      if (patched) patchedIds.add(id);
      if (local) continue;
      this.removed.delete(id);
      this.known.set(id, { ...serverValues(fixture), patched });
      // Fiche ancienne déjà réglée ici : le navigateur garde ses valeurs, `nodesChanged` les enverra.
      if (this.refused.delete(id) || fixture.patchSaved !== false || !linkedIds.has(id)) fromServer.add(id);
    }
    for (const id of [...this.known.keys()]) {
      if (byId.has(id)) continue;
      if ((this.touchedAt.get(id) ?? 0) > readStartedAt && linkedIds.has(id)) { newerIds.add(id); continue; }
      this.known.delete(id);
      this.pending.delete(id);
    }

    let changed = false;
    const seen = new Set<number>();
    const next: N[] = [];
    for (const node of nodes) {
      if (!isLinked(node)) { next.push(node); continue; }
      const id = node.data.fixtureId;
      const fixture = byId.get(id);
      if (fixture && !patchedIds.has(id)) { changed = true; continue; }
      const first = !seen.has(id);
      seen.add(id);
      if (!fixture || !first || !fromServer.has(id)) { next.push(node); continue; }
      const values = serverValues(fixture);
      if (Object.keys(difference(values, nodeValues(node, values))).length === 0) { next.push(node); continue; }
      changed = true;
      next.push({
        ...node,
        data: {
          ...node.data,
          label: values.name,
          fixtureName: values.name,
          universe: values.universe,
          startAddress: values.startAddress,
          ...(node.data.channel === undefined ? {} : { channel: values.startAddress }),
        },
      });
    }
    const aligned = changed ? next : nodes;
    this.nodesChanged(aligned);
    if (this.pending.size > 0) this.schedule();
    return { nodes: aligned, patchedIds, newerIds };
  }

  private want(id: number, update: PatchUpdate) {
    if (Object.keys(update).length === 0) {
      if (this.pending.delete(id)) this.touchedAt.set(id, ++this.clock);
      return;
    }
    if (JSON.stringify(this.pending.get(id)) === JSON.stringify(update)) return;
    this.pending.set(id, update);
    this.touchedAt.set(id, ++this.clock);
    this.schedule();
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, SEND_DELAY_MS);
  }

  /** Envoie ce qui attend. Injoignable : le réglage reste en attente et repart à la prochaine lecture des fiches. */
  async flush() {
    if (this.sending) { this.schedule(); return; }
    this.sending = true;
    let problem: Exclude<SendResult, "ok"> | null = null;
    try {
      for (const [id, update] of [...this.pending]) {
        const result = await this.send(id, update);
        this.touchedAt.set(id, ++this.clock);
        if (result === "offline") { problem = result; break; }
        if (result === "refused") { problem = result; this.refused.add(id); }
        const known = this.known.get(id);
        if (result === "ok" && known) this.known.set(id, { ...known, ...update });
        // Réglage encore modifié pendant l'envoi : il garde sa place dans la file, recalculé juste après.
        if (this.pending.get(id) === update) this.pending.delete(id);
      }
    } finally {
      this.sending = false;
    }
    if (problem) this.onProblem(problem);
    else this.nodesChanged(this.nodes);
  }
}
