// ─────────────────────────────────────────────────────────────────────────
// gamepad.ts — logique PURE du contrôle par manette USB (Web Gamepad API).
//
// Les sticks pilotent la VITESSE de pan/tilt (pas la position) : pousser à
// fond balaie toute la course en `sweepSeconds`. Le stick gauche est le réglage
// grossier, le droit le réglage fin (÷ FINE_DIVISOR). Les boutons déclenchent
// des actions sur deux pages (L2 maintenu = page 2).
//
// Aucune API navigateur ici : le composant GamepadController lit
// navigator.getGamepads() et appelle ces fonctions. Testé sous node.
// ─────────────────────────────────────────────────────────────────────────

// Noms des boutons du mapping « standard » de la Gamepad API (Chrome/Edge/Firefox
// l'appliquent aux manettes Xbox, PlayStation et génériques reconnues).
export const STANDARD_BUTTON_NAMES = [
  "a", "b", "x", "y", "l1", "r1", "l2", "r2",
  "select", "start", "l3", "r3", "up", "down", "left", "right",
] as const;
export type GamepadButtonName = (typeof STANDARD_BUTTON_NAMES)[number];

// L2 est le modificateur de page, R2 le modificateur de PRÉCISION (mouvement
// ralenti tant qu'il est tenu) : aucun des deux ne porte d'action.
export const MODIFIER_BUTTON: GamepadButtonName = "l2";
export const PRECISION_BUTTON: GamepadButtonName = "r2";
export const ASSIGNABLE_BUTTONS: GamepadButtonName[] =
  STANDARD_BUTTON_NAMES.filter((name) => name !== MODIFIER_BUTTON && name !== PRECISION_BUTTON);

export type GamepadAction =
  | { type: "pad"; padId: number }   // déclenche un pad Smart (comme un pad MIDI)
  | { type: "blackout" }             // bascule le blackout
  | { type: "centerHeads" };         // recentre pan/tilt des têtes ciblées

export type GamepadTarget = "selection" | "all";

export interface GamepadConfig {
  enabled: boolean;
  deadzone: number;       // 0–0.9 (défaut 0.12)
  sweepSeconds: number;   // 0.5–15 s pour une course complète à pleine poussée
  precisionFactor: number; // 0.05–1 : multiplicateur de vitesse tant que R2 est tenu
  invertPan: boolean;
  invertTilt: boolean;
  target: GamepadTarget;
  buttonsEnabled: boolean;
  // Aucune assignation par défaut : l'opérateur choisit.
  buttons: { page1: Partial<Record<GamepadButtonName, GamepadAction>>; page2: Partial<Record<GamepadButtonName, GamepadAction>> };
}

export const DEFAULT_GAMEPAD_CONFIG: GamepadConfig = {
  enabled: false,
  deadzone: 0.12,
  sweepSeconds: 3,
  precisionFactor: 0.25,
  invertPan: false,
  invertTilt: false,
  target: "selection",
  buttonsEnabled: true,
  buttons: { page1: {}, page2: {} },
};

export const FINE_DIVISOR = 8;
export const TRIGGER_PRESS = 0.6;
export const TRIGGER_RELEASE = 0.4;
export const MAX_FRAME_DT = 0.1; // s — évite un saut si l'onglet a été figé
export const PAN_TILT_MAX = 65535;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function num(value: unknown, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeAction(raw: unknown): GamepadAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (a.type === "pad") {
    const padId = Number(a.padId);
    return Number.isInteger(padId) ? { type: "pad", padId } : null;
  }
  if (a.type === "blackout") return { type: "blackout" };
  if (a.type === "centerHeads") return { type: "centerHeads" };
  return null;
}

function normalizePage(raw: unknown): Partial<Record<GamepadButtonName, GamepadAction>> {
  const out: Partial<Record<GamepadButtonName, GamepadAction>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const name of ASSIGNABLE_BUTTONS) {
    const action = normalizeAction((raw as Record<string, unknown>)[name]);
    if (action) out[name] = action; // une action invalide est ignorée, jamais fatale
  }
  return out;
}

// Valide une config relue du stockage (édition manuelle, ancienne version…).
export function normalizeGamepadConfig(raw: unknown): GamepadConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const buttons = (r.buttons && typeof r.buttons === "object" ? r.buttons : {}) as Record<string, unknown>;
  return {
    enabled: r.enabled === true,
    deadzone: clamp(num(r.deadzone, DEFAULT_GAMEPAD_CONFIG.deadzone), 0, 0.9),
    sweepSeconds: clamp(num(r.sweepSeconds, DEFAULT_GAMEPAD_CONFIG.sweepSeconds), 0.5, 15),
    precisionFactor: clamp(num(r.precisionFactor, DEFAULT_GAMEPAD_CONFIG.precisionFactor), 0.05, 1),
    invertPan: r.invertPan === true,
    invertTilt: r.invertTilt === true,
    target: r.target === "all" ? "all" : "selection",
    buttonsEnabled: r.buttonsEnabled !== false,
    buttons: { page1: normalizePage(buttons.page1), page2: normalizePage(buttons.page2) },
  };
}

// Courbe d'un axe : zéro sous la zone morte, puis quadratique (précis au centre,
// rapide en butée). Sortie signée dans [-1, 1].
export function stickCurve(value: number, deadzone: number): number {
  const v = clamp(num(value, 0), -1, 1);
  const dz = clamp(deadzone, 0, 0.9);
  const abs = Math.abs(v);
  if (abs <= dz) return 0;
  const u = (abs - dz) / (1 - dz);
  return Math.sign(v) * u * u;
}

// Commande finale d'un axe = stick grossier + stick fin (ralenti).
export function axisCommand(coarse: number, fine: number, deadzone: number): number {
  return clamp(stickCurve(coarse, deadzone) + stickCurve(fine, deadzone) / FINE_DIVISOR, -1, 1);
}

// Vitesse effective d'un axe : la commande, ralentie par le mode précision.
export function scaledCommand(command: number, precisionHeld: boolean, precisionFactor: number): number {
  return precisionHeld ? command * clamp(precisionFactor, 0.05, 1) : command;
}

// Intègre la vitesse commandée en position 16 bits, par fixture. La position est
// gardée en flottant : une poussée lente (< 1 pas/trame) finit quand même par
// bouger. Poussée contre une butée = la position reste clampée (pas d'accumulation).
export class PanTiltIntegrator {
  private positions = new Map<string, number>();

  has(key: string): boolean {
    return this.positions.has(key);
  }

  // Position initiale (lue sur la sortie DMX actuelle) pour ne pas sauter.
  seed(key: string, position: number): void {
    this.positions.set(key, clamp(position, 0, PAN_TILT_MAX));
  }

  get(key: string): number | undefined {
    return this.positions.get(key);
  }

  set(key: string, position: number): void {
    this.positions.set(key, clamp(position, 0, PAN_TILT_MAX));
  }

  // command ∈ [-1,1] ; dt en secondes ; min/max = limites 16 bits de la fixture.
  advance(key: string, command: number, sweepSeconds: number, dt: number, min = 0, max = PAN_TILT_MAX): number {
    const lo = clamp(min, 0, PAN_TILT_MAX);
    const hi = clamp(max, lo, PAN_TILT_MAX);
    const current = clamp(this.positions.get(key) ?? PAN_TILT_MAX / 2, lo, hi);
    const step = (command * PAN_TILT_MAX / Math.max(0.1, sweepSeconds)) * clamp(dt, 0, MAX_FRAME_DT);
    const next = clamp(current + step, lo, hi);
    this.positions.set(key, next);
    return next;
  }

  forget(key: string): void {
    this.positions.delete(key);
  }
}

// Position 16 bits → octets grossier/fin d'un couple pan|tilt + pan_fine|tilt_fine.
export function splitPosition16(position: number): { coarse: number; fine: number } {
  const p = Math.round(clamp(position, 0, PAN_TILT_MAX));
  return { coarse: p >> 8, fine: p & 0xff };
}

// Octets lus sur la sortie DMX → position 16 bits (fine absent = 8 bits étendu).
export function joinPosition16(coarse: number, fine?: number): number {
  const c = clamp(Math.round(num(coarse, 0)), 0, 255);
  if (fine === undefined) return c * 257;
  return c * 256 + clamp(Math.round(num(fine, 0)), 0, 255);
}

// Les gâchettes analogiques (L2/R2) sont « appuyées » au-dessus de 0,6 et
// « relâchées » sous 0,4 : l'hystérésis évite le rebond autour du seuil.
export function nextTriggerState(previouslyPressed: boolean, value: number): boolean {
  if (previouslyPressed) return value > TRIGGER_RELEASE;
  return value >= TRIGGER_PRESS;
}

export interface GamepadSnapshot {
  // État pressé de chaque bouton standard (index = STANDARD_BUTTON_NAMES).
  pressed: boolean[];
}

export interface ButtonEvent {
  button: GamepadButtonName;
  down: boolean;
  page: 1 | 2;
}

// Compare deux trames et produit les fronts (appui/relâchement). La page est lue
// au moment de l'événement : L2 enfoncé = page 2, quel que soit l'ordre d'appui.
export class ButtonEdgeTracker {
  private previous: boolean[] = [];
  private triggers: boolean[] = [];
  private precisionHeld = false;

  // Mode précision actif (R2 tenu) à la dernière trame.
  get precision(): boolean {
    return this.precisionHeld;
  }

  // rawButtons : { pressed, value } du navigateur ; triggers analogiques passent par l'hystérésis.
  update(rawButtons: ReadonlyArray<{ pressed: boolean; value: number }>): ButtonEvent[] {
    const now: boolean[] = [];
    for (let i = 0; i < STANDARD_BUTTON_NAMES.length; i++) {
      const raw = rawButtons[i];
      if (!raw) { now.push(false); continue; }
      if (STANDARD_BUTTON_NAMES[i] === "l2" || STANDARD_BUTTON_NAMES[i] === "r2") {
        this.triggers[i] = nextTriggerState(this.triggers[i] === true, raw.value);
        now.push(this.triggers[i]);
      } else {
        now.push(raw.pressed);
      }
    }
    const modifierIdx = STANDARD_BUTTON_NAMES.indexOf(MODIFIER_BUTTON);
    const precisionIdx = STANDARD_BUTTON_NAMES.indexOf(PRECISION_BUTTON);
    const page: 1 | 2 = now[modifierIdx] ? 2 : 1;
    this.precisionHeld = now[precisionIdx] === true;
    const events: ButtonEvent[] = [];
    for (let i = 0; i < now.length; i++) {
      if (i === modifierIdx || i === precisionIdx) continue;
      if (now[i] !== (this.previous[i] === true)) {
        events.push({ button: STANDARD_BUTTON_NAMES[i], down: now[i], page });
      }
    }
    this.previous = now;
    return events;
  }

  // À appeler au débranchement : plus rien n'est considéré comme tenu.
  reset(): ButtonEvent[] {
    const events: ButtonEvent[] = [];
    this.previous.forEach((wasDown, i) => {
      if (wasDown && STANDARD_BUTTON_NAMES[i] !== MODIFIER_BUTTON && STANDARD_BUTTON_NAMES[i] !== PRECISION_BUTTON) {
        events.push({ button: STANDARD_BUTTON_NAMES[i], down: false, page: 1 });
      }
    });
    this.previous = [];
    this.triggers = [];
    this.precisionHeld = false;
    return events;
  }
}

// Action assignée à un appui, ou null.
export function actionFor(config: GamepadConfig, event: ButtonEvent): GamepadAction | null {
  if (!event.down || !config.buttonsEnabled) return null;
  const page = event.page === 2 ? config.buttons.page2 : config.buttons.page1;
  return page[event.button] ?? null;
}

// Avertissement lisible si la manette n'a pas le mapping standard (axes/boutons
// non fiables) ; null = OK.
export function gamepadWarning(pad: { mapping?: string; id?: string } | null | undefined): string | null {
  if (!pad) return null;
  if (pad.mapping !== "standard") {
    return "Manette non reconnue (mapping non standard) : les boutons peuvent ne pas correspondre.";
  }
  return null;
}
