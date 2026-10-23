"use client";

import { useSyncExternalStore } from "react";
import useStore from "../../store/useStore";
import {
  ASSIGNABLE_BUTTONS,
  type GamepadAction,
  type GamepadButtonName,
  type GamepadConfig,
} from "../../lib/gamepad";
import {
  getGamepadConfig,
  getGamepadStatus,
  saveGamepadConfig,
  subscribeGamepadConfig,
  subscribeGamepadStatus,
} from "../../lib/gamepadRuntime";

const BUTTON_LABELS: Record<string, string> = {
  a: "A / ✕", b: "B / ○", x: "X / □", y: "Y / △",
  l1: "L1 / LB", r1: "R1 / RB", select: "Select", start: "Start",
  l3: "Stick G (clic)", r3: "Stick D (clic)",
  up: "Croix ↑", down: "Croix ↓", left: "Croix ←", right: "Croix →",
};

function encode(action: GamepadAction | undefined): string {
  if (!action) return "none";
  if (action.type === "pad") return `pad:${action.padId}`;
  return action.type;
}

function decode(value: string): GamepadAction | null {
  if (value === "blackout") return { type: "blackout" };
  if (value === "centerHeads") return { type: "centerHeads" };
  if (value.startsWith("pad:")) {
    const padId = Number(value.slice(4));
    return Number.isInteger(padId) ? { type: "pad", padId } : null;
  }
  return null;
}

function AxisBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(((value + 1) / 2) * 100);
  return (
    <div className="flex items-center gap-2 text-[10px] text-slate-400">
      <span className="w-8 font-bold uppercase tracking-widest">{label}</span>
      <div className="relative h-2 flex-1 rounded bg-black/50">
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/20" />
        <div className="absolute top-0 h-2 w-1.5 -translate-x-1/2 rounded bg-cyan-400" style={{ left: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function GamepadSettings() {
  const config = useSyncExternalStore(subscribeGamepadConfig, getGamepadConfig, getGamepadConfig);
  const status = useSyncExternalStore(subscribeGamepadStatus, getGamepadStatus, getGamepadStatus);
  const smartPads = useStore((state: any) => state.smartPads) as Array<{ id: number; name: string }>;

  const update = (patch: Partial<GamepadConfig>) => saveGamepadConfig({ ...config, ...patch });
  const setButton = (page: "page1" | "page2", button: GamepadButtonName, value: string) => {
    const nextPage = { ...config.buttons[page] };
    const action = decode(value);
    if (action) nextPage[button] = action;
    else delete nextPage[button];
    update({ buttons: { ...config.buttons, [page]: nextPage } });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-black/30 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white">Manette de jeu (USB)</h3>
          <p className="mt-1 text-xs text-slate-400">
            Sticks = vitesse pan/tilt des lyres (gauche : grossier, droit : fin). R2 maintenu = mode précision.
            L2 maintenu = page 2 des boutons.
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-xs font-bold text-slate-300">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(event) => update({ enabled: event.target.checked })}
          />
          Activer
        </label>
      </div>

      <div className="rounded-xl border border-white/5 bg-black/40 p-3 text-xs">
        {status.connected ? (
          <div className="space-y-2">
            <div className="text-green-400 font-bold">Connectée : {status.name}</div>
            {status.warning && <div className="text-amber-400">{status.warning}</div>}
            <AxisBar label="Pan" value={status.pan} />
            <AxisBar label="Tilt" value={status.tilt} />
            <div className="text-slate-500">
              {status.targets === 0
                ? config.target === "selection"
                  ? "Aucune tête mobile sélectionnée : sélectionnez une lyre sur le plan de feu."
                  : "Aucune tête mobile patchée."
                : `${status.targets} tête(s) mobile(s) pilotée(s)${status.precision ? " · précision" : ""}`}
            </div>
          </div>
        ) : (
          <div className="text-slate-500">
            {config.enabled
              ? "Aucune manette détectée. Branchez-la en USB puis appuyez sur un bouton."
              : "Désactivée."}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs text-slate-300">
        <label className="space-y-1">
          <span className="font-bold">Cible des sticks</span>
          <select
            className="w-full rounded bg-black/50 p-1.5"
            value={config.target}
            onChange={(event) => update({ target: event.target.value === "all" ? "all" : "selection" })}
          >
            <option value="selection">Lyres sélectionnées</option>
            <option value="all">Toutes les lyres</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-bold">Zone morte : {Math.round(config.deadzone * 100)} %</span>
          <input
            type="range" min={0} max={40} value={Math.round(config.deadzone * 100)}
            onChange={(event) => update({ deadzone: Number(event.target.value) / 100 })}
            className="w-full"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold">Course complète : {config.sweepSeconds.toFixed(1)} s</span>
          <input
            type="range" min={5} max={150} value={Math.round(config.sweepSeconds * 10)}
            onChange={(event) => update({ sweepSeconds: Number(event.target.value) / 10 })}
            className="w-full"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold">Précision (R2) : ×{config.precisionFactor.toFixed(2)}</span>
          <input
            type="range" min={5} max={100} value={Math.round(config.precisionFactor * 100)}
            onChange={(event) => update({ precisionFactor: Number(event.target.value) / 100 })}
            className="w-full"
          />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={config.invertPan} onChange={(event) => update({ invertPan: event.target.checked })} />
          Inverser pan
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={config.invertTilt} onChange={(event) => update({ invertTilt: event.target.checked })} />
          Inverser tilt
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500">Boutons</h4>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox" checked={config.buttonsEnabled}
              onChange={(event) => update({ buttonsEnabled: event.target.checked })}
            />
            Boutons actifs
          </label>
        </div>
        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-x-3 gap-y-1 text-xs text-slate-300">
          <span />
          <span className="font-bold text-slate-500">Page 1</span>
          <span className="font-bold text-slate-500">Page 2 (L2)</span>
          {ASSIGNABLE_BUTTONS.map((button) => (
            <div key={button} className="contents">
              <span className="font-bold">{BUTTON_LABELS[button] ?? button}</span>
              {(["page1", "page2"] as const).map((page) => (
                <select
                  key={page}
                  className="rounded bg-black/50 p-1"
                  value={encode(config.buttons[page][button])}
                  onChange={(event) => setButton(page, button, event.target.value)}
                >
                  <option value="none">Non assigné</option>
                  <option value="blackout">Blackout</option>
                  <option value="centerHeads">Recentrer les lyres</option>
                  {smartPads.map((pad) => (
                    <option key={pad.id} value={`pad:${pad.id}`}>Pad : {pad.name}</option>
                  ))}
                </select>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
