// ─────────────────────────────────────────────────────────────────────────
// gamepadRuntime.ts — état partagé entre GamepadController (qui lit la manette)
// et le panneau de réglages (qui affiche l'état et modifie la config).
// Config persistée en localStorage ("glowlogic_gamepad"), jamais bloquante.
// ─────────────────────────────────────────────────────────────────────────

import {
  DEFAULT_GAMEPAD_CONFIG,
  normalizeGamepadConfig,
  type GamepadConfig,
} from "./gamepad";

export const GAMEPAD_STORAGE_KEY = "glowlogic_gamepad";

export interface GamepadStatus {
  connected: boolean;
  name: string;
  warning: string | null;
  // Commande instantanée des axes (−1…1), pour l'indicateur du panneau.
  pan: number;
  tilt: number;
  precision: boolean;
  // Nombre de fixtures actuellement ciblées par les sticks.
  targets: number;
}

const EMPTY_STATUS: GamepadStatus = {
  connected: false, name: "", warning: null, pan: 0, tilt: 0, precision: false, targets: 0,
};

let status: GamepadStatus = EMPTY_STATUS;
let config: GamepadConfig | null = null;
const statusListeners = new Set<() => void>();
const configListeners = new Set<() => void>();

export function loadGamepadConfig(): GamepadConfig {
  try {
    const raw = localStorage.getItem(GAMEPAD_STORAGE_KEY);
    return normalizeGamepadConfig(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_GAMEPAD_CONFIG;
  }
}

export function getGamepadConfig(): GamepadConfig {
  if (!config) config = loadGamepadConfig();
  return config;
}

export function saveGamepadConfig(next: GamepadConfig): void {
  config = normalizeGamepadConfig(next);
  try {
    localStorage.setItem(GAMEPAD_STORAGE_KEY, JSON.stringify(config));
  } catch {
    /* stockage indisponible : la config reste valable pour la session */
  }
  configListeners.forEach((listener) => listener());
}

export function subscribeGamepadConfig(listener: () => void): () => void {
  configListeners.add(listener);
  return () => configListeners.delete(listener);
}

export function getGamepadStatus(): GamepadStatus {
  return status;
}

// Évite de notifier à chaque trame si rien de visible n'a changé.
export function setGamepadStatus(next: GamepadStatus): void {
  const same =
    status.connected === next.connected &&
    status.name === next.name &&
    status.warning === next.warning &&
    status.precision === next.precision &&
    status.targets === next.targets &&
    Math.abs(status.pan - next.pan) < 0.02 &&
    Math.abs(status.tilt - next.tilt) < 0.02;
  if (same) return;
  status = next;
  statusListeners.forEach((listener) => listener());
}

export function resetGamepadStatus(): void {
  setGamepadStatus(EMPTY_STATUS);
}

export function subscribeGamepadStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}
