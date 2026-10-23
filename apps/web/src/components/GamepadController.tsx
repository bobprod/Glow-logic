"use client";

import { useEffect } from "react";
import useStore from "../store/useStore";
import { socket } from "../lib/socket";
import { dmxEngine } from "../lib/dmxEngine";
import {
  ButtonEdgeTracker,
  PanTiltIntegrator,
  actionFor,
  axisCommand,
  gamepadWarning,
  joinPosition16,
  scaledCommand,
  splitPosition16,
  type ButtonEvent,
  type GamepadAction,
} from "../lib/gamepad";
import {
  getGamepadConfig,
  resetGamepadStatus,
  setGamepadStatus,
} from "../lib/gamepadRuntime";

const FRAME_MS = 20; // 50 Hz, comme la boucle d'écriture DMX locale
const CENTER = 32768;

interface MovingAxis {
  universe: number;
  coarse: number;
  fine: number | null;
}

interface MovingHead {
  key: string;
  pan: MovingAxis | null;
  tilt: MovingAxis | null;
}

function fixtureKey(fixture: any): string {
  return String(fixture.nodeId || fixture.id);
}

// Adresse DMX absolue d'un canal typé de la fixture (même règle que MidiListener).
function channelAddress(fixture: any, type: string): number | null {
  const def = fixture.channels?.find((candidate: any) => candidate.type === type);
  if (!def) return null;
  const start = fixture.startAddress || fixture.start_address || 1;
  return Number(start + def.channel - 1);
}

function axisOf(fixture: any, coarseType: "pan" | "tilt"): MovingAxis | null {
  const coarse = channelAddress(fixture, coarseType);
  if (coarse === null) return null;
  return {
    universe: Number(fixture.universe || 1),
    coarse,
    fine: channelAddress(fixture, `${coarseType}_fine`),
  };
}

function movingHeadsFor(state: any, target: "selection" | "all"): MovingHead[] {
  const selected = new Set<string>([
    ...(state.selectedFixtureIds || []).map(String),
    ...(state.selectedFixtureId ? [String(state.selectedFixtureId)] : []),
  ]);
  const heads: MovingHead[] = [];
  for (const fixture of state.fixtures || []) {
    const key = fixtureKey(fixture);
    if (target === "selection" && !selected.has(key) && !selected.has(String(fixture.id))) continue;
    const pan = axisOf(fixture, "pan");
    const tilt = axisOf(fixture, "tilt");
    if (!pan && !tilt) continue; // seules les têtes mobiles bougent
    heads.push({ key, pan, tilt });
  }
  return heads;
}

// Écrit une position 16 bits : octet fin en plus si la fixture a un canal fin
// (c'est ce qui donne une vraie précision sur une lyre), sinon 8 bits.
function writeAxis(axis: MovingAxis, position: number) {
  const { coarse, fine } = splitPosition16(position);
  dmxEngine.setChannel(axis.universe, axis.coarse, coarse, { source: "manual" });
  if (axis.fine !== null) dmxEngine.setChannel(axis.universe, axis.fine, fine, { source: "manual" });
}

function readAxis(axis: MovingAxis): number {
  const coarse = dmxEngine.getChannel(axis.universe, axis.coarse);
  const fine = axis.fine !== null ? dmxEngine.getChannel(axis.universe, axis.fine) : undefined;
  return joinPosition16(coarse, fine);
}

export default function GamepadController() {
  useEffect(() => {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return;

    const integrator = new PanTiltIntegrator();
    const tracker = new ButtonEdgeTracker();
    let lastTime = performance.now();
    let activeIndex: number | null = null;

    const runAction = (action: GamepadAction) => {
      const state = useStore.getState() as any;
      if (action.type === "pad") {
        const pad = state.smartPads.find((candidate: any) => candidate.id === action.padId);
        if (pad) state.triggerSmartPad(pad);
      } else if (action.type === "blackout") {
        const active = !state.smartBlackout;
        state.setSmartBlackout(active);
        socket.emit("smart:blackout", { active });
      } else if (action.type === "centerHeads") {
        const cfg = getGamepadConfig();
        for (const head of movingHeadsFor(state, cfg.target)) {
          if (head.pan) { integrator.set(`${head.key}:pan`, CENTER); writeAxis(head.pan, CENTER); }
          if (head.tilt) { integrator.set(`${head.key}:tilt`, CENTER); writeAxis(head.tilt, CENTER); }
        }
      }
    };

    const pickGamepad = (): Gamepad | null => {
      const pads = Array.from(navigator.getGamepads()).filter((pad): pad is Gamepad => Boolean(pad && pad.connected));
      if (pads.length === 0) return null;
      // On reste sur la même manette tant qu'elle est là ; sinon la première.
      return pads.find((pad) => pad.index === activeIndex) ?? pads[0];
    };

    const release = () => {
      // Plus de manette : on relâche tout ce qui était tenu et on oublie les positions.
      tracker.reset().forEach((event: ButtonEvent) => { void event; });
      activeIndex = null;
      resetGamepadStatus();
    };

    const tick = () => {
      const cfg = getGamepadConfig();
      const now = performance.now();
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (!cfg.enabled) {
        if (activeIndex !== null) release();
        return;
      }

      const pad = pickGamepad();
      if (!pad) {
        if (activeIndex !== null) release();
        return;
      }
      activeIndex = pad.index;

      const axes = pad.axes;
      const state = useStore.getState() as any;
      const heads = movingHeadsFor(state, cfg.target);

      // ── Boutons (fronts) ────────────────────────────────────────────
      const events = tracker.update(pad.buttons.map((button) => ({ pressed: button.pressed, value: button.value })));
      for (const event of events) {
        const action = actionFor(cfg, event);
        if (action) runAction(action);
      }

      // ── Sticks → pan/tilt : vitesse, grossier (gauche) + fin (droit) ─
      const panRaw = axisCommand(axes[0] ?? 0, axes[2] ?? 0, cfg.deadzone) * (cfg.invertPan ? -1 : 1);
      // Stick vers le haut = valeur négative : on l'inverse pour que « haut » monte.
      const tiltRaw = axisCommand(-(axes[1] ?? 0), -(axes[3] ?? 0), cfg.deadzone) * (cfg.invertTilt ? -1 : 1);
      const precision = tracker.precision;
      const panCmd = scaledCommand(panRaw, precision, cfg.precisionFactor);
      const tiltCmd = scaledCommand(tiltRaw, precision, cfg.precisionFactor);

      if (panCmd !== 0 || tiltCmd !== 0) {
        for (const head of heads) {
          if (head.pan && panCmd !== 0) {
            const key = `${head.key}:pan`;
            if (!integrator.has(key)) integrator.seed(key, readAxis(head.pan));
            writeAxis(head.pan, integrator.advance(key, panCmd, cfg.sweepSeconds, dt));
          }
          if (head.tilt && tiltCmd !== 0) {
            const key = `${head.key}:tilt`;
            if (!integrator.has(key)) integrator.seed(key, readAxis(head.tilt));
            writeAxis(head.tilt, integrator.advance(key, tiltCmd, cfg.sweepSeconds, dt));
          }
        }
      } else {
        // Sticks au repos : au prochain mouvement on repart de la sortie DMX
        // réelle (une scène ou un autre contrôleur a pu déplacer la tête entre-temps).
        for (const head of heads) {
          integrator.forget(`${head.key}:pan`);
          integrator.forget(`${head.key}:tilt`);
        }
      }

      setGamepadStatus({
        connected: true,
        name: pad.id,
        warning: gamepadWarning(pad),
        pan: panRaw,
        tilt: tiltRaw,
        precision,
        targets: heads.length,
      });
    };

    const timer = window.setInterval(tick, FRAME_MS);
    const onDisconnect = () => release();
    window.addEventListener("gamepaddisconnected", onDisconnect);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
      resetGamepadStatus();
    };
  }, []);

  return null;
}
