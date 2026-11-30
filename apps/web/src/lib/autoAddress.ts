// ─────────────────────────────────────────────────────────────────────────
// autoAddress.ts — calcul PUR de l'Auto Adresse (aucun effet de bord).
// Donne les nouvelles adresses DMX des fixtures ; l'appelant affiche l'aperçu
// puis applique. Règles : une fixture n'est jamais coupée entre deux univers,
// et une adresse ne dépasse jamais 512.
// ─────────────────────────────────────────────────────────────────────────

export type AutoAddressOrder = "list" | "universe" | "plan";

export interface AutoAddressItem {
  nodeId: string;
  /** Nom affiché dans l'aperçu (facultatif). */
  label?: string;
  universe: number;
  address: number;
  totalChannels: number;
  /** Position sur le plan de feu (facultative, utilisée pour l'ordre « plan »). */
  x?: number;
  y?: number;
}

export interface AutoAddressChange {
  nodeId: string;
  fromUniverse: number;
  fromAddress: number;
  universe: number;
  address: number;
}

export interface AutoAddressResult {
  /** Seulement les fixtures dont l'univers ou l'adresse change. */
  changes: AutoAddressChange[];
  /** Fixtures qui ne tiennent dans aucun univers (plus de 512 canaux, ou univers pleins). */
  unplaced: string[];
}

export const DMX_UNIVERSE_SIZE = 512;
export const MAX_UNIVERSE = 4;

function orderItems(items: AutoAddressItem[], order: AutoAddressOrder): AutoAddressItem[] {
  if (order === "plan") {
    // Gauche → droite, puis haut → bas. Sans position, on garde l'ordre de la liste.
    return items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        const ax = a.item.x ?? a.index;
        const bx = b.item.x ?? b.index;
        if (ax !== bx) return ax - bx;
        return (a.item.y ?? 0) - (b.item.y ?? 0);
      })
      .map(({ item }) => item);
  }
  if (order === "universe") {
    // Regroupe par univers actuel, en gardant l'ordre de la liste dans chaque univers.
    return items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => (a.item.universe - b.item.universe) || (a.index - b.index))
      .map(({ item }) => item);
  }
  return items;
}

/**
 * - « list » : à la suite, en partant de l'univers 1 ; passage à l'univers suivant quand la fixture ne tient plus.
 * - « plan » : à la suite, en suivant la position sur le plan de feu.
 * - « universe » : repart de 1 dans chaque univers actuel, sans changer d'univers.
 */
export function computeAutoAddress(items: AutoAddressItem[], order: AutoAddressOrder): AutoAddressResult {
  const sorted = orderItems(items, order);
  const placed: Array<{ item: AutoAddressItem; universe: number; address: number }> = [];
  const unplaced: string[] = [];

  if (order === "universe") {
    const cursor = new Map<number, number>();
    for (const item of sorted) {
      const address = cursor.get(item.universe) ?? 1;
      if (item.totalChannels < 1 || address + item.totalChannels - 1 > DMX_UNIVERSE_SIZE) {
        unplaced.push(item.nodeId);
        continue;
      }
      cursor.set(item.universe, address + item.totalChannels);
      placed.push({ item, universe: item.universe, address });
    }
  } else {
    let universe = 1;
    let address = 1;
    for (const item of sorted) {
      if (item.totalChannels < 1 || item.totalChannels > DMX_UNIVERSE_SIZE) {
        unplaced.push(item.nodeId);
        continue;
      }
      if (address + item.totalChannels - 1 > DMX_UNIVERSE_SIZE) {
        universe += 1;
        address = 1;
      }
      if (universe > MAX_UNIVERSE) {
        unplaced.push(item.nodeId);
        continue;
      }
      placed.push({ item, universe, address });
      address += item.totalChannels;
    }
  }

  const changes = placed
    .filter(({ item, universe, address }) => item.universe !== universe || item.address !== address)
    .map(({ item, universe, address }) => ({
      nodeId: item.nodeId,
      fromUniverse: item.universe,
      fromAddress: item.address,
      universe,
      address,
    }));

  return { changes, unplaced };
}
