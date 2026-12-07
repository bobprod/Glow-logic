// apcPanel.ts — logique pure du panneau APC mini (faders, mutes, boutons de scène).
// Partagée par le panneau à l'écran et par MidiListener (manette réelle) pour que
// souris et matériel fassent exactement la même chose.

export const APC_FADER_COUNT = 9; // 8 groupes + 1 master
export const APC_MASTER_INDEX = 8;

type GroupLike = { id: string; order: number };

export type FaderTarget =
  | { kind: "group"; groupId: string }
  | { kind: "master" }
  | { kind: "none" };

// Fader 0–7 = groupes triés par ordre, fader 8 = master dimmer.
export function faderTarget(index: number, groups: GroupLike[]): FaderTarget {
  if (index === APC_MASTER_INDEX) return { kind: "master" };
  const sorted = [...groups].sort((a, b) => a.order - b.order);
  const group = index >= 0 && index < APC_MASTER_INDEX ? sorted[index] : undefined;
  return group ? { kind: "group", groupId: group.id } : { kind: "none" };
}

// CC 0–127 → pourcentage 0–100.
export function ccToPercent(value: number): number {
  return Math.round((Math.max(0, Math.min(127, value)) / 127) * 100);
}

// CC 0–127 → master dimmer 0–255.
export function ccToMaster(value: number): number {
  return Math.round((Math.max(0, Math.min(127, value)) / 127) * 255);
}

type PadLike = { id: number; page: number; slot: number; qlcWidget: number };

// Rangée r (0–7) de la grille 8×8 : pads dont l'index global (page*16+slot) est dans [r*8, r*8+7].
export function padsInRow(pads: PadLike[], row: number): PadLike[] {
  return pads
    .filter((pad) => {
      const index = pad.page * 16 + pad.slot;
      return index >= row * 8 && index < row * 8 + 8;
    })
    .sort((a, b) => a.page * 16 + a.slot - (b.page * 16 + b.slot));
}

// Bouton de scène = lancer une rangée, comme sur Ableton :
// des pads de la rangée sont actifs → on les arrête ; sinon on lance le premier.
export function rowLaunchTargets(pads: PadLike[], row: number, isActive: (pad: PadLike) => boolean): PadLike[] {
  const inRow = padsInRow(pads, row);
  if (inRow.length === 0) return [];
  const active = inRow.filter(isActive);
  return active.length > 0 ? active : [inRow[0]];
}

// Index de bouton de scène (0–7) pour une note, ou -1.
export function sceneButtonIndex(sceneNoteBase: number, note: number): number {
  const idx = note - sceneNoteBase;
  return idx >= 0 && idx < 8 ? idx : -1;
}
