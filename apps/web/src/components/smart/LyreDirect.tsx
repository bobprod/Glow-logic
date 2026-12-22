"use client";

// Onglet « Direct » d'une lyre (ou d'un groupe de lyres) : la direction et la couleur dans la même fenêtre.
// Deux blocs seulement : Direction (pad Pan/Tilt, Miroir, Centrer, Vitesse) et Couleur (roue en cases + barre de teinte).
// Wireframe : docs/wireframes/lyre-widget-wireframe.html et selection-widgets-wireframe.html.

import React from "react";
import type { DmxChannel, PatchedFixture } from "../../types/dmx";
import { channelRange, findChannelOf, toPercent } from "../../lib/fixtureChannels";
import { WHEEL_SLOTS, nearestWheelSlot, wheelLabelOfValue, wheelSlotOfValue, wheelValueOfSlot } from "../../lib/lyreWheel";
import XYPad from "../widgets/XYPad";
import MidiTarget from "./MidiTarget";

// ── Couleurs : teinte ↔ RVB ─────────────────────────────────────────────────

const HUE_GRADIENT = "linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)";

/** RVB d'une teinte 0..360, saturation et valeur au maximum. */
export function rgbOfHue(hue: number): [number, number, number] {
  const h = ((hue % 360) + 360) % 360 / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/** Teinte 0..360 d'une couleur RVB (0 pour un gris). */
export function hueOfRgb(red: number, green: number, blue: number): number {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue: number;
  if (max === red) hue = ((green - blue) / delta) % 6;
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return Math.round(((hue * 60) + 360) % 360);
}

const thumb =
  "[&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-slate-900 [&::-webkit-slider-thumb]:bg-white";

/** Barre de teinte : fait choisir une couleur libre, convertie par l'appelant. */
export function HueBar({ hue, dimmed, onHue, label }: { hue: number; dimmed?: boolean; onHue: (hue: number) => void; label: string }) {
  return (
    <input
      type="range"
      min={0}
      max={360}
      value={hue}
      onChange={(event) => onHue(Number(event.target.value))}
      aria-label={label}
      className={`h-3.5 w-full cursor-pointer appearance-none rounded-full ${thumb} ${dimmed ? "opacity-60" : ""}`}
      style={{ background: HUE_GRADIENT }}
    />
  );
}

/** Rangée de petites pastilles rondes (une par cran de roue), comme les couleurs rapides du PAR. */
export function SwatchRow({ selected, onPick }: { selected: number | null; onPick: (index: number) => void }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Couleurs de la roue">
      {WHEEL_SLOTS.map((slot, index) => (
        <button
          key={slot.id}
          type="button"
          onClick={() => onPick(index)}
          aria-pressed={index === selected}
          aria-label={slot.label}
          title={slot.label}
          className={`h-5 w-7 shrink-0 touch-manipulation rounded-full border hover:scale-110 ${
            index === selected ? "border-white ring-2 ring-cyan-300" : "border-white/25"
          }`}
          style={{ backgroundColor: `rgb(${slot.rgb[0]}, ${slot.rgb[1]}, ${slot.rgb[2]})` }}
        />
      ))}
    </div>
  );
}

/** Roue de couleur d'une lyre : barre de teinte (une position = une valeur DMX de 0 à 159) + petites pastilles. */
export function LyreWheelPicker({ value, onPickSlot, onPickValue }: { value: number; onPickSlot: (index: number) => void; onPickValue?: (value: number) => void }) {
  const active = wheelSlotOfValue(value);
  const dmx = Math.max(0, Math.min(159, Math.round(value)));
  // La barre couvre 0 à 159 : la position du curseur suit la valeur DMX exacte.
  const barHue = (dmx / 159) * 360;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-[150px] flex-1">
          <HueBar
            hue={barHue}
            dimmed={dmx < 20}
            label="Roue : chaque position envoie une valeur DMX (0–159)"
            onHue={(hue) => {
              const raw = Math.round((Math.max(0, Math.min(360, hue)) / 360) * 159);
              if (onPickValue) onPickValue(raw);
              else onPickSlot(Math.max(0, wheelSlotOfValue(raw)));
            }}
          />
        </div>
        <SwatchRow selected={active} onPick={onPickSlot} />
      </div>
      <p className="text-[10px] text-slate-500">
        <b className="text-slate-300">DMX {dmx}</b> · {wheelLabelOfValue(dmx)}
      </p>
    </div>
  );
}

// ── Onglet Direct ───────────────────────────────────────────────────────────

function Block({ title, aside, children, className = "" }: { title: string; aside?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-lg border border-white/10 bg-black/20 ${className}`}>
      <header className="flex items-center justify-between border-b border-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        <span>{title}</span>
        {aside && <span className="normal-case tracking-normal">{aside}</span>}
      </header>
      <div className="p-2.5">{children}</div>
    </section>
  );
}

export default function LyreDirect({
  reference,
  targets,
  valueAt,
  send,
  symmetry,
  onToggleSymmetry,
  colorSlot,
  midi = false,
}: {
  reference: PatchedFixture;
  targets: PatchedFixture[];
  valueAt: (fixture: PatchedFixture, channel: DmxChannel) => number;
  send: (types: string[], value: number) => void;
  symmetry: boolean;
  onToggleSymmetry: () => void;
  /** Bloc couleur propre au projecteur (roue en cases, ou sélecteur RVB pour une lyre wash). */
  colorSlot: React.ReactNode;
  midi?: boolean;
}) {
  // Verrous P / T : état partagé entre le pad et la ligne de boutons (avant le return conditionnel).
  const [lockPan, setLockPan] = React.useState(false);
  const [lockTilt, setLockTilt] = React.useState(false);
  const pan = findChannelOf(reference, ["pan"]);
  const tilt = findChannelOf(reference, ["tilt"]);
  if (!pan || !tilt) return <>{colorSlot}</>;
  const panFine = findChannelOf(reference, ["pan_fine"]);
  const tiltFine = findChannelOf(reference, ["tilt_fine"]);
  const speed = findChannelOf(reference, ["speed"]);
  const group = targets.length > 1;
  const panPercent = toPercent(valueAt(reference, pan), channelRange(pan));
  const tiltPercent = toPercent(valueAt(reference, tilt), channelRange(tilt));

  return (
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[auto_minmax(0,1fr)]">
      <Block title="Direction" aside={group ? `${targets.length} lyres` : "Pan / Tilt"}>
        <div className="flex gap-3">
          <XYPad
            panValue={valueAt(reference, pan)}
            tiltValue={valueAt(reference, tilt)}
            onPanChange={(value) => send(["pan"], value)}
            onTiltChange={(value) => send(["tilt"], value)}
            onPanFineChange={panFine ? (value) => send(["pan_fine"], value) : undefined}
            onTiltFineChange={tiltFine ? (value) => send(["tilt_fine"], value) : undefined}
            // Pas de panChannel / tiltChannel : le pad n'affiche pas ses formes de mouvement (Cercle, 8, Sweep, Random).
            // Wireframe validé : le mouvement auto est retiré de Direct, il reviendra dans Effet (phase 2).
            size={108}
            showLabels={false}
            // Centre / P / T : rangés sous Vitesse (à côté de Centrer), pas sous le pad.
            hideControls
            lockPan={lockPan}
            lockTilt={lockTilt}
            onLockPanChange={setLockPan}
            onLockTiltChange={setLockTilt}
          />
          <div className="flex min-w-[132px] flex-col justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-slate-400">
              <span>Pan <b className="text-cyan-300">{panPercent}%</b></span>
              {midi && <MidiTarget fixtureId={String(reference.nodeId)} target="pan" label="Pan" />}
              <span>Tilt <b className="text-cyan-300">{tiltPercent}%</b></span>
              {midi && <MidiTarget fixtureId={String(reference.nodeId)} target="tilt" label="Tilt" />}
            </div>
            {speed && (
              <label className="flex items-center gap-2 text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Vitesse</span>
                <input
                  type="range"
                  min={channelRange(speed).min}
                  max={channelRange(speed).max}
                  value={valueAt(reference, speed)}
                  onChange={(event) => send(["speed"], Number(event.target.value))}
                  className="min-w-0 flex-1 accent-cyan-400"
                  aria-label="Vitesse de déplacement"
                />
                <span className="w-9 text-right font-mono text-cyan-300">{toPercent(valueAt(reference, speed), channelRange(speed))}%</span>
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              {group && (
                <button
                  type="button"
                  onClick={onToggleSymmetry}
                  aria-pressed={symmetry}
                  title="Miroir : la lyre de gauche garde son Pan, celle de droite l'inverse"
                  className={`min-h-[44px] touch-manipulation rounded-lg border px-3 text-[11px] font-bold ${
                    symmetry ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-white/15 text-slate-300 hover:bg-white/5"
                  }`}
                >
                  Miroir
                </button>
              )}
              <button
                type="button"
                onClick={() => { send(["pan"], 127); send(["tilt"], 127); }}
                className="min-h-[44px] touch-manipulation rounded-lg border border-white/15 px-3 text-[11px] font-bold text-slate-300 hover:bg-white/5"
              >
                Centrer
              </button>
              <button
                type="button"
                onClick={() => setLockPan(!lockPan)}
                aria-pressed={lockPan}
                title="Verrouiller Pan"
                className={`min-h-[44px] touch-manipulation rounded-lg border px-3 text-[11px] font-bold ${
                  lockPan ? "border-red-500/40 bg-red-500/10 text-red-300" : "border-white/15 text-slate-300 hover:bg-white/5"
                }`}
              >
                P
              </button>
              <button
                type="button"
                onClick={() => setLockTilt(!lockTilt)}
                aria-pressed={lockTilt}
                title="Verrouiller Tilt"
                className={`min-h-[44px] touch-manipulation rounded-lg border px-3 text-[11px] font-bold ${
                  lockTilt ? "border-red-500/40 bg-red-500/10 text-red-300" : "border-white/15 text-slate-300 hover:bg-white/5"
                }`}
              >
                T
              </button>
            </div>
          </div>
        </div>
      </Block>

      <Block title="Couleur" aside={group ? `appliquée aux ${targets.length} lyres` : undefined}>
        {colorSlot}
      </Block>
    </div>
  );
}
