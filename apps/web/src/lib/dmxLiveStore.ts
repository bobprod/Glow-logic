// ─────────────────────────────────────────────────────────────────────────
// dmxLiveStore — ce que la lumière montre à l'écran (plan 2D, 3D, timeline).
// Source unique alimentée par :
//   • le serveur : dmx_snapshot (état complet à la connexion), dmx_sync (chaque changement),
//     dmx_blackout (coupure globale) ;
//   • le moteur DMX local, tout de suite (écriture optimiste : on voit l'effet même hors ligne).
// Pas de dépendance à React ni à socket.io : testable sous node.
// ─────────────────────────────────────────────────────────────────────────

export const dmxChannelStore = new Map<string, number>();

const subscribers = new Set<() => void>();
let blackout = false;

function notify(): void {
  subscribers.forEach((fn) => fn());
}

export function subscribeDmxStore(fn: () => void): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** Valeur affichée : 0 pendant un blackout (comme la sortie réelle). */
export function getDmxChannel(universe: number, channel: number): number {
  if (blackout) return 0;
  return dmxChannelStore.get(`${universe}:${channel}`) ?? 0;
}

export function setDmxChannel(universe: number, channel: number, value: number): void {
  dmxChannelStore.set(`${universe}:${channel}`, value);
  notify();
}

export function isDmxBlackout(): boolean {
  return blackout;
}

export function setDmxBlackout(active: boolean): void {
  if (blackout === active) return;
  blackout = active;
  notify();
}

export interface DmxSnapshot {
  blackout?: boolean;
  universes?: Record<string, Record<string, number>>;
}

/** Remplace tout l'état affiché par l'image complète du serveur (une seule notification). */
export function applyDmxSnapshot(snapshot: DmxSnapshot): void {
  dmxChannelStore.clear();
  for (const [universe, channels] of Object.entries(snapshot.universes ?? {})) {
    for (const [channel, value] of Object.entries(channels)) {
      dmxChannelStore.set(`${universe}:${channel}`, Number(value));
    }
  }
  blackout = snapshot.blackout === true;
  notify();
}
