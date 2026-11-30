// ─────────────────────────────────────────────────────────────────────────
// stagePlanTools.ts — outils PURS du plan de feu : lasso, zoom/déplacement de la
// vue, annulation, déplacement aux flèches, alignement et répartition.
//
// Les positions sont en POURCENTAGE du plan (0–100, comme gridPosition). Aucune
// API navigateur ici : StagePlan convertit les pointeurs en pourcentages puis
// appelle ces fonctions. Testé sous node.
// ─────────────────────────────────────────────────────────────────────────

export interface Pt { x: number; y: number }
export interface PlanItem extends Pt { id: string }
export interface Rect { x1: number; y1: number; x2: number; y2: number }

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 8;
export const SNAP_PERCENT = 2;
export const NUDGE_FINE = SNAP_PERCENT;
export const NUDGE_COARSE = 10;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function finite(value: number, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

export function clampPercent(value: number): number {
  return clamp(finite(value), 0, 100);
}

// ─── Lasso ───────────────────────────────────────────────────────────────
// Rectangle normalisé quel que soit le sens du glissement.
export function normalizeRect(a: Pt, b: Pt): Rect {
  return {
    x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y),
    x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y),
  };
}

// Ids dont le CENTRE est dans le rectangle (bords inclus).
export function itemsInRect(rect: Rect, items: PlanItem[]): string[] {
  return items
    .filter((it) => it.x >= rect.x1 && it.x <= rect.x2 && it.y >= rect.y1 && it.y <= rect.y2)
    .map((it) => it.id);
}

// Un glissement trop court est un simple clic, pas un lasso.
export function isLassoDrag(start: Pt, end: Pt, thresholdPx = 4): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) >= thresholdPx;
}

// Combine un lasso avec la sélection existante (Maj/Ctrl = on ajoute).
export function mergeSelection(current: string[], lassoed: string[], additive: boolean): string[] {
  if (!additive) return [...lassoed];
  return Array.from(new Set([...current, ...lassoed]));
}

// ─── Vue : zoom et déplacement ───────────────────────────────────────────
// pan est en PIXELS, relatif au coin haut-gauche du plan ; size = taille du plan.
export interface View { zoom: number; panX: number; panY: number }
export interface Size { w: number; h: number }

export const IDENTITY_VIEW: View = { zoom: 1, panX: 0, panY: 0 };

// Garde le contenu zoomé couvrant tout le plan (pas de bord vide).
export function clampView(view: View, size: Size): View {
  const zoom = clamp(finite(view.zoom, 1), ZOOM_MIN, ZOOM_MAX);
  const minX = Math.min(0, size.w * (1 - zoom));
  const minY = Math.min(0, size.h * (1 - zoom));
  return {
    zoom,
    panX: clamp(finite(view.panX), minX, 0),
    panY: clamp(finite(view.panY), minY, 0),
  };
}

// Zoome autour d'un point (le point sous le curseur reste sous le curseur).
export function zoomAt(view: View, factor: number, anchor: Pt, size: Size): View {
  const zoom = clamp(view.zoom * (factor > 0 ? factor : 1), ZOOM_MIN, ZOOM_MAX);
  const contentX = (anchor.x - view.panX) / view.zoom;
  const contentY = (anchor.y - view.panY) / view.zoom;
  return clampView({ zoom, panX: anchor.x - contentX * zoom, panY: anchor.y - contentY * zoom }, size);
}

export function panBy(view: View, dx: number, dy: number, size: Size): View {
  return clampView({ ...view, panX: view.panX + dx, panY: view.panY + dy }, size);
}

// Pixel du plan (déjà dans le repère de l'écran) → pourcentage du CONTENU.
export function screenToPercent(point: Pt, view: View, size: Size): Pt {
  return {
    x: clampPercent((((point.x - view.panX) / view.zoom) / Math.max(1, size.w)) * 100),
    y: clampPercent((((point.y - view.panY) / view.zoom) / Math.max(1, size.h)) * 100),
  };
}

// Facteur de zoom d'une molette (deltaY > 0 = on s'éloigne).
export function wheelFactor(deltaY: number): number {
  return Math.exp(-clamp(finite(deltaY), -400, 400) * 0.0015);
}

// ─── Déplacements ────────────────────────────────────────────────────────
// Un « patch » de positions : avant/après par fixture. L'annulation est gérée par
// l'historique global du store (store/history.ts), pas ici.
export interface PositionPatch { id: string; before: Pt; after: Pt }

// ─── Déplacement aux flèches ─────────────────────────────────────────────
export function nudgeItems(items: PlanItem[], dx: number, dy: number): PositionPatch[] {
  return items.map((it) => ({
    id: it.id,
    before: { x: it.x, y: it.y },
    after: { x: clampPercent(it.x + dx), y: clampPercent(it.y + dy) },
  }));
}

// Pas d'un appui sur une flèche : fin (snap) ou grossier avec Maj.
export function nudgeStep(shift: boolean): number {
  return shift ? NUDGE_COARSE : NUDGE_FINE;
}

// ─── Alignement et répartition ───────────────────────────────────────────
export type AlignMode = "left" | "right" | "top" | "bottom" | "centerX" | "centerY";

export function alignItems(items: PlanItem[], mode: AlignMode): PositionPatch[] {
  if (items.length < 2) return [];
  const xs = items.map((i) => i.x);
  const ys = items.map((i) => i.y);
  const target = {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    centerX: (Math.min(...xs) + Math.max(...xs)) / 2,
    centerY: (Math.min(...ys) + Math.max(...ys)) / 2,
  }[mode];
  const horizontal = mode === "left" || mode === "right" || mode === "centerX";
  return items.map((it) => ({
    id: it.id,
    before: { x: it.x, y: it.y },
    after: horizontal ? { x: target, y: it.y } : { x: it.x, y: target },
  }));
}

// Répartit à intervalles réguliers entre les deux extrémités (≥ 3 éléments).
// L'ordre est celui des positions, pas celui de la sélection.
export function distributeItems(items: PlanItem[], axis: "x" | "y"): PositionPatch[] {
  if (items.length < 3) return [];
  const sorted = [...items].sort((a, b) => a[axis] - b[axis]);
  const first = sorted[0][axis];
  const last = sorted[sorted.length - 1][axis];
  const step = (last - first) / (sorted.length - 1);
  return sorted.map((it, index) => {
    const value = first + step * index;
    return {
      id: it.id,
      before: { x: it.x, y: it.y },
      after: axis === "x" ? { x: value, y: it.y } : { x: it.x, y: value },
    };
  });
}
