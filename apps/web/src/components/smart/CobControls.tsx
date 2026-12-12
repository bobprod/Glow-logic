"use client";

// Module COB LED compact : une colonne, une ligne par réglage.
// Couleurs en premier (pastilles), RVB fin replié, strobe avec l'intensité, effets COB et RVB
// sur une ligne chacun (liste, sens avant / arrière, vitesse).
// Écrit canal par canal sur chaque projecteur du même profil et mode.

import React, { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { dmxEngine } from "../../lib/dmxEngine";
import { absChannel } from "../../lib/fixtureChannels";
import {
  COB_EFFECT_COUNT,
  COB_SOUND_FROM,
  RGB_EFFECT_COUNT,
  cobEffectStart,
  describeCobSpeed,
  encodeCobSpeed,
  isWarmWhiteName,
  rgbEffectStart,
  snapCobEffect,
  snapCobStrobe,
  snapRgbEffect,
} from "../../lib/cobLed";
import type { DmxChannel, PatchedFixture } from "../../types/dmx";

const QUICK_COLORS: Array<[number, number, number]> = [
  [255, 255, 255], [255, 51, 51], [255, 136, 0], [255, 238, 51], [51, 204, 51], [51, 204, 204], [51, 102, 255],
];

const NOTE =
  "Effet COB : pas de 9, 24 effets (fiche 13CH). Effet RGB : pas de 7, 29 effets. " +
  "Mode son : début à 245 selon le tableau des canaux, 221 selon l'annexe (à vérifier sur l'appareil).";

type Option = { value: number; label: string };

// « Aucun », les effets 1..N de la table propre à la famille, et le mode son si le canal le prend en charge.
function effectOptions(count: number, start: (index: number) => number, withSound: boolean): Option[] {
  const opts: Option[] = [{ value: 0, label: "Aucun" }];
  for (let i = 1; i <= count; i++) opts.push({ value: start(i), label: `Effet ${i}` });
  if (withSound) opts.push({ value: COB_SOUND_FROM, label: "Mode son" });
  return opts;
}
const COB_EFFECT_OPTIONS = effectOptions(COB_EFFECT_COUNT, cobEffectStart, true);
const RGB_EFFECT_OPTIONS = effectOptions(RGB_EFFECT_COUNT, rgbEffectStart, false);

type Writer = (channel: DmxChannel | undefined, value: number) => void;
type Reader = (channel: DmxChannel | undefined) => number;

const ROW = "flex h-7 items-center gap-2 text-[11px]";
const LABEL = "w-24 shrink-0 truncate font-bold text-slate-300";
const VALUE = "w-12 text-right font-mono text-cyan-300";

function SliderRow({
  label, channel, read, write, hint,
}: {
  label: string; channel?: DmxChannel; read: Reader; write: Writer; hint?: string;
}) {
  const value = read(channel);
  return (
    <label className={ROW}>
      <span className={LABEL} title={label}>{label}</span>
      <input
        type="range"
        min={0}
        max={255}
        value={value}
        disabled={!channel}
        onChange={(e) => write(channel, Number(e.target.value))}
        className="min-w-0 flex-1 accent-cyan-400 disabled:opacity-30"
        aria-label={label}
      />
      <span className={VALUE}>{hint ?? `${Math.round((value / 255) * 100)}%`}</span>
    </label>
  );
}

// Groupe de canaux d'un même rôle (ex. les deux blancs chauds) : un seul curseur, écrit sur tous.
function GroupSliderRow({
  label, channels, read, write,
}: {
  label: string; channels: DmxChannel[]; read: Reader; write: (list: DmxChannel[], value: number) => void;
}) {
  const value = channels.length ? Math.max(...channels.map((c) => read(c))) : 0;
  return (
    <label className={ROW}>
      <span className={LABEL} title={label}>{label}</span>
      <input
        type="range"
        min={0}
        max={255}
        value={value}
        disabled={channels.length === 0}
        onChange={(e) => write(channels, Number(e.target.value))}
        className="min-w-0 flex-1 accent-cyan-400 disabled:opacity-30"
        aria-label={label}
      />
      <span className={VALUE}>{Math.round((value / 255) * 100)}%</span>
    </label>
  );
}

// Effet (liste) + sens (bouton bascule) + vitesse, sur une seule ligne.
function EffectRow({
  label, channel, options, snap, read, write, speedChannel,
}: {
  label: string; channel?: DmxChannel; options: Option[]; snap: (value: number) => number;
  read: Reader; write: Writer; speedChannel?: DmxChannel;
}) {
  const current = snap(read(channel));
  const { forward, speed } = describeCobSpeed(read(speedChannel));
  return (
    <div className={ROW}>
      <span className={LABEL}>{label}</span>
      <select
        value={current}
        disabled={!channel}
        onChange={(e) => write(channel, Number(e.target.value))}
        aria-label={`${label} : effet`}
        className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 text-[11px] text-white focus:outline-none focus:border-cyan-500/60 disabled:opacity-30"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <button
        type="button"
        disabled={!speedChannel}
        onClick={() => write(speedChannel, encodeCobSpeed(!forward, speed))}
        aria-label={`${label} : sens ${forward ? "avant" : "arrière"}`}
        title={forward ? "Sens avant" : "Sens arrière"}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/10 bg-black/30 text-slate-300 hover:text-white disabled:opacity-30"
      >
        {forward ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={127}
        value={speed}
        disabled={!speedChannel}
        onChange={(e) => write(speedChannel, encodeCobSpeed(forward, Number(e.target.value)))}
        className="w-20 accent-cyan-400 disabled:opacity-30"
        aria-label={`${label} : vitesse`}
      />
      <span className="w-6 text-right font-mono text-cyan-300">{speed}</span>
    </div>
  );
}

// part "effect" : seulement strobe et effets (l'onglet Couleur du shell passe par le sélecteur de couleur).
export default function CobControls({
  targets,
  reference,
  part = "all",
}: {
  targets: PatchedFixture[];
  reference: PatchedFixture;
  part?: "all" | "effect";
}) {
  // Valeurs affichées pendant le réglage : le curseur ne revient pas en arrière entre deux rendus.
  const [local, setLocal] = useState<Record<number, number>>({});

  // Projecteurs commandés : même profil et même mode que la référence.
  const sameProfile = targets.filter(
    (t) => t.profileId === reference.profileId && t.activeMode === reference.activeMode,
  );

  // Canaux de la référence, par rôle (l'ordre suit la fiche : CH10 = effet COB, CH12 = effet RGB…).
  const chans = reference.channels ?? [];
  const byType = (type: string) => chans.filter((c) => String(c.type) === type);
  const whites = byType("white");
  const warm = whites.filter((c) => isWarmWhiteName(String(c.name ?? "")));
  const cool = whites.filter((c) => !isWarmWhiteName(String(c.name ?? "")));
  const red = byType("red")[0];
  const green = byType("green")[0];
  const blue = byType("blue")[0];
  const dimmer = byType("dimmer")[0] ?? byType("intensity")[0];
  const strobe = byType("strobe")[0];
  const macros = byType("macro");
  const speeds = byType("speed");
  const cobEffect = macros[0];
  const rgbEffect = macros[1];
  const cobSpeed = speeds[0];
  const rgbSpeed = speeds[1];

  const readRaw = (c?: DmxChannel) =>
    c ? dmxEngine.getChannel(Number(reference.universe || 1), absChannel(reference, c)) : 0;
  const read: Reader = (c) => (c ? local[c.channel] ?? readRaw(c) : 0);

  // Écrit une valeur sur le canal correspondant de chaque projecteur commandé.
  const write: Writer = (c, value) => {
    if (!c) return;
    const v = Math.max(0, Math.min(255, Math.round(value)));
    setLocal((prev) => ({ ...prev, [c.channel]: v }));
    sameProfile.forEach((t) => {
      const match = t.channels.find((candidate) => candidate.channel === c.channel);
      if (match) dmxEngine.setChannel(Number(t.universe || 1), absChannel(t, match), v, { source: "manual" });
    });
  };
  const writeGroup = (list: DmxChannel[], value: number) => list.forEach((c) => write(c, value));

  // Une pastille remet les deux blancs à 0 : sinon le blanc résiduel délave la couleur choisie.
  const sendColor = (r: number, g: number, b: number) => {
    writeGroup(whites, 0);
    write(red, r);
    write(green, g);
    write(blue, b);
  };

  const strobeValue = snapCobStrobe(read(strobe));

  return (
    <div className="flex flex-col gap-1">
      {part !== "effect" && (<>
      <GroupSliderRow label="Blanc chaud" channels={warm} read={read} write={writeGroup} />
      <GroupSliderRow label="Blanc froid" channels={cool} read={read} write={writeGroup} />

      <div className="my-1 border-t border-white/5" />

      <div className={ROW} role="group" aria-label="Couleurs rapides">
        <span className={LABEL}>Couleur</span>
        <div className="flex flex-1 items-center gap-1.5">
          {QUICK_COLORS.map(([r, g, b]) => (
            <button
              key={`${r}-${g}-${b}`}
              type="button"
              onClick={() => sendColor(r, g, b)}
              aria-label={`Couleur ${r}, ${g}, ${b}`}
              className="h-4 w-4 rounded-full border border-white/20 hover:scale-110"
              style={{ backgroundColor: `rgb(${r}, ${g}, ${b})` }}
            />
          ))}
        </div>
      </div>

      <details className="ml-[6.5rem] text-[11px] text-slate-400">
        <summary className="h-6 cursor-pointer select-none hover:text-white">Réglage fin ▸</summary>
        <div className="flex flex-col gap-1 pb-1">
          <SliderRow label="Rouge" channel={red} read={read} write={write} />
          <SliderRow label="Vert" channel={green} read={read} write={write} />
          <SliderRow label="Bleu" channel={blue} read={read} write={write} />
        </div>
      </details>

      <SliderRow label="Intensité" channel={dimmer} read={read} write={write} />
      </>)}
      <SliderRow
        label="Strobe"
        channel={strobe}
        read={(c) => snapCobStrobe(read(c))}
        write={(c, v) => write(c, snapCobStrobe(v))}
        hint={strobeValue === 0 ? "Arrêté" : `${Math.round((strobeValue / 255) * 100)}%`}
      />

      <div className="my-1 border-t border-white/5" />

      <EffectRow label="Effet COB" channel={cobEffect} options={COB_EFFECT_OPTIONS} snap={snapCobEffect} read={read} write={write} speedChannel={cobSpeed} />
      <EffectRow label="Effet RGB" channel={rgbEffect} options={RGB_EFFECT_OPTIONS} snap={snapRgbEffect} read={read} write={write} speedChannel={rgbSpeed} />

      <p className="pt-1 text-[10px] text-slate-500" title={NOTE}>
        Effets : nom inconnu, vérifier sur l'appareil. <span className="underline decoration-dotted">Détails</span>
      </p>
    </div>
  );
}
