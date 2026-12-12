"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Crosshair, Music2, PenLine, Power } from "lucide-react";
import XYPad from "../widgets/XYPad";
import ColorPicker from "../widgets/ColorPicker";
import TrajectoryEditor from "./TrajectoryEditor";
import useStore from "../../store/useStore";
import { dmxEngine } from "../../lib/dmxEngine";
import { fixtureLight } from "../../lib/fixtureLightEngine";
import { lightChannelsOfFixture } from "../../lib/fixtureLight";
import { isMirroredChannel, symmetricPanValues } from "../../lib/symmetry";
import { simplifyKeyframes, type KeyframePoint } from "../../lib/simplifyKeyframes";
import { socket } from "../../lib/socket";
import type { DmxChannel, PatchedFixture } from "../../types/dmx";

type LayoutMode = "sidebar" | "page";

interface FixtureInspectorPanelProps {
  fixtureId: string;
  layout: LayoutMode;
  /** Navigateur Préc./Suiv. : restreint les réglages à ce projecteur, sans perdre la sélection. */
  focusId?: string | null;
}

// Roue de couleurs, gobos et prisme : les valeurs DMX de chaque cran dépendent du projecteur.
// On n'en invente plus (anciens « Rouge = 80 », « Gobo 1 = 15 » donnaient la mauvaise couleur,
// voire le défilement automatique) : on expose le canal tel que la fiche le décrit.

/** Valeur d'un canal en pourcentage de sa plage (pour afficher « 60 % » plutôt que « 153 »). */
function toPercent(value: number, range: { min: number; max: number }) {
  const span = range.max - range.min;
  return span > 0 ? Math.round(((value - range.min) / span) * 100) : 0;
}

function channelRange(channel: DmxChannel) {
  return {
    min: Number(channel.minValue ?? channel.minVal ?? channel.min ?? 0),
    max: Number(channel.maxValue ?? channel.maxVal ?? channel.max ?? 255),
  };
}

function absChannel(fixture: PatchedFixture, channel: DmxChannel) {
  return Number(fixture.startAddress || fixture.start_address || 1) + Number(channel.channel || 1) - 1;
}

function findChannel(fixture: PatchedFixture, types: string[]) {
  return fixture.channels.find((channel) => types.includes(channel.type));
}

function controlId(fixtureId: string, target: "pan" | "tilt" | "dimmer") {
  return `fixture_${fixtureId}_${target}`;
}

export function findFixtureControlChannel(
  fixtures: PatchedFixture[],
  fixtureId: string,
  target: "pan" | "tilt" | "dimmer",
) {
  const fixture = fixtures.find((candidate) => candidate.nodeId === fixtureId);
  if (!fixture) return null;
  const channel = target === "dimmer"
    ? findChannel(fixture, ["dimmer", "intensity"])
    : findChannel(fixture, [target]);
  if (!channel) return null;
  return {
    fixture,
    channel,
    universe: Number(fixture.universe || 1),
    absoluteChannel: absChannel(fixture, channel),
  };
}

export default function FixtureInspectorPanel({ fixtureId, layout, focusId }: FixtureInspectorPanelProps) {
  // Sélecteurs : le panneau ne se redessine plus à chaque changement du store.
  const fixtures = useStore((s) => s.fixtures);
  const fetchFixtures = useStore((s) => s.fetchFixtures);
  const selectedFixtureIds = useStore((s) => s.selectedFixtureIds);
  const midiLearnMode = useStore((s) => s.midiLearnMode);
  const midiLearnActiveControl = useStore((s) => s.midiLearnActiveControl);
  const setMidiLearnActiveControl = useStore((s) => s.setMidiLearnActiveControl);
  const midiMappings = useStore((s) => s.midiMappings);
  const removeMidiMapping = useStore((s) => s.removeMidiMapping);
  const automationRecArmed = useStore((s) => s.automationRecArmed);
  const recTargetFixtureId = useStore((s) => s.recTargetFixtureId);
  const setAutomationRecArmed = useStore((s) => s.setAutomationRecArmed);
  const setTimelinePlaybackState = useStore((s) => s.setTimelinePlaybackState);
  const getOrCreateAutomationTrack = useStore((s) => s.getOrCreateAutomationTrack);
  const recordKeyframeBatch = useStore((s) => s.recordKeyframeBatch);
  const addToast = useStore((s) => s.addToast);
  const recBuffersRef = useRef({
    recording: false,
    pan: [] as KeyframePoint[],
    tilt: [] as KeyframePoint[],
    fromMs: 0,
    toMs: 0,
    lastSampleAt: 0,
  });
  const [values, setValues] = useState<Record<string, number>>({});
  const [trajectoryOpen, setTrajectoryOpen] = useState(false);
  // Symétrie : moitié gauche en pan normal, moitié droite inversée (sélection de plusieurs lyres).
  const [symmetry, setSymmetry] = useState(false);
  // Sections « avancées » : repliées au départ, et absentes si le projecteur n'a pas ces canaux.
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    gobos: false,
    optics: false,
    beam: false,
  });

  useEffect(() => {
    if (fixtures.length === 0) void fetchFixtures();
  }, [fetchFixtures, fixtures.length]);

  const fixture = fixtures.find((candidate) => candidate.nodeId === fixtureId) || null;
  const fixtureKey = fixture?.nodeId || fixtureId;
  const targets = useMemo(() => {
    if (!fixture) return [];
    const ids = focusId ? [focusId] : selectedFixtureIds.length > 1 ? selectedFixtureIds : [fixture.nodeId || fixtureId];
    return fixtures.filter((candidate) => candidate.nodeId && ids.includes(candidate.nodeId));
  }, [fixture, fixtureId, fixtures, selectedFixtureIds, focusId]);

  useEffect(() => {
    if (!fixture) return;
    const initial: Record<string, number> = {};
    targets.forEach((target) => {
      target.channels.forEach((channel) => {
        initial[`${target.nodeId}-${channel.channel}`] = dmxEngine.getChannel(Number(target.universe || 1), absChannel(target, channel));
      });
    });
    setValues(initial);

    const onDmxSync = (data: { universe: number; channel: number; value: number }) => {
      targets.forEach((target) => {
        const localChannel = data.channel - Number(target.startAddress || target.start_address || 1) + 1;
        if (data.universe === Number(target.universe || 1) && localChannel >= 1 && localChannel <= Number(target.totalChannels || target.total_channels || 0)) {
          setValues((previous) => ({ ...previous, [`${target.nodeId}-${localChannel}`]: data.value }));
        }
      });
    };

    socket.on("dmx_sync", onDmxSync);
    return () => {
      socket.off("dmx_sync", onDmxSync);
    };
  }, [fixture, targets]);

  useEffect(() => {
    if (!automationRecArmed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAutomationRecArmed(false, null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [automationRecArmed, setAutomationRecArmed]);

  useEffect(() => {
    return () => {
      const state = useStore.getState();
      if (state.recTargetFixtureId === fixtureKey) {
        state.setAutomationRecArmed(false, null);
      }
    };
  }, [fixtureKey]);

  if (!fixture) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-white/5 bg-black/25 p-4 text-center text-xs font-semibold text-slate-500">
        Aucun projecteur selectionne.
      </div>
    );
  }

  const panCh = findChannel(fixture, ["pan"]);
  const tiltCh = findChannel(fixture, ["tilt"]);
  const panFineCh = findChannel(fixture, ["pan_fine"]);
  const tiltFineCh = findChannel(fixture, ["tilt_fine"]);
  const dimmerCh = findChannel(fixture, ["dimmer", "intensity"]);
  const redCh = findChannel(fixture, ["red"]);
  const greenCh = findChannel(fixture, ["green"]);
  const blueCh = findChannel(fixture, ["blue"]);
  const whiteCh = findChannel(fixture, ["white"]);
  const amberCh = findChannel(fixture, ["amber"]);
  const uvCh = findChannel(fixture, ["uv"]);
  const colorWheelCh = findChannel(fixture, ["color_wheel", "color"]);
  const goboCh = findChannel(fixture, ["gobo"]);
  const prismCh = findChannel(fixture, ["prism"]);
  const focusZoomChannels = fixture.channels.filter((channel) => ["focus", "zoom"].includes(channel.type));
  const strobeChannels = fixture.channels.filter((channel) => ["strobe", "shutter", "speed"].includes(channel.type));
  const xySize = layout === "sidebar" ? 214 : 180;
  const isSidebar = layout === "sidebar";
  // Tiroir « Réglages » : les cartes se répartissent dans la largeur disponible (jusqu'au bord de la colonne Looks)
  // et passent à la ligne, au lieu de déborder en défilement horizontal.
  const panelClass = isSidebar
    ? "space-y-3"
    : "grid h-full content-start gap-3 overflow-y-auto overflow-x-hidden custom-scrollbar [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]";
  const canRecordMovement = isSidebar && Boolean(panCh && tiltCh);
  const recActive = canRecordMovement && automationRecArmed && recTargetFixtureId === fixtureKey;

  const getValue = (channel: DmxChannel) => values[`${fixture.nodeId}-${channel.channel}`] ?? 0;

  const readDmxValue = (channel: DmxChannel) => {
    const universe = Number(fixture.universe || 1);
    return dmxEngine.getChannel(universe, absChannel(fixture, channel));
  };

  const captureAutomationSample = (force = false) => {
    if (!recActive || !panCh || !tiltCh || !recBuffersRef.current.recording) return;
    const now = Date.now();
    if (!force && recBuffersRef.current.pan.length > 0 && now - recBuffersRef.current.lastSampleAt < 50) return;
    const playhead = Math.max(0, Math.round(useStore.getState().playheadMs));
    const panValue = readDmxValue(panCh);
    const tiltValue = readDmxValue(tiltCh);
    recBuffersRef.current.pan.push({ timeMs: playhead, value: panValue });
    recBuffersRef.current.tilt.push({ timeMs: playhead, value: tiltValue });
    recBuffersRef.current.toMs = playhead;
    recBuffersRef.current.lastSampleAt = now;
  };

  const startAutomationRecording = () => {
    if (!recActive || !panCh || !tiltCh) return;
    const state = useStore.getState();
    const playhead = Math.max(0, Math.round(state.playheadMs));
    recBuffersRef.current = {
      recording: true,
      pan: [],
      tilt: [],
      fromMs: playhead,
      toMs: playhead,
      lastSampleAt: 0,
    };
    if (!state.timelinePlaying) {
      setTimelinePlaybackState(true, playhead);
    }
    captureAutomationSample(true);
  };

  const finishAutomationRecording = () => {
    if (!recBuffersRef.current.recording || !panCh || !tiltCh) return;
    captureAutomationSample(true);
    const buffers = recBuffersRef.current;
    recBuffersRef.current = { ...buffers, recording: false };

    const panKeyframes = simplifyKeyframes(buffers.pan, 2);
    const tiltKeyframes = simplifyKeyframes(buffers.tilt, 2);
    const fromMs = Math.min(buffers.fromMs, buffers.toMs);
    const toMs = Math.max(buffers.fromMs, buffers.toMs);
    const universe = Number(fixture.universe || 1);
    const panTrackId = getOrCreateAutomationTrack(fixtureKey, "pan", {
      label: `${fixture.name} Pan`,
      universe,
      channel: absChannel(fixture, panCh),
      color: "#ef4444",
    });
    const tiltTrackId = getOrCreateAutomationTrack(fixtureKey, "tilt", {
      label: `${fixture.name} Tilt`,
      universe,
      channel: absChannel(fixture, tiltCh),
      color: "#fb7185",
    });
    recordKeyframeBatch(panTrackId, panKeyframes, { fromMs, toMs });
    recordKeyframeBatch(tiltTrackId, tiltKeyframes, { fromMs, toMs });

    dmxEngine.setChannel(universe, absChannel(fixture, panCh), readDmxValue(panCh), { source: "manual", lockMs: 0 });
    dmxEngine.setChannel(universe, absChannel(fixture, tiltCh), readDmxValue(tiltCh), { source: "manual", lockMs: 0 });
    addToast({
      type: "success",
      message: "Automation REC enregistree",
      detail: `${panKeyframes.length + tiltKeyframes.length} keyframes Pan/Tilt`,
    });
  };

  const sendChannel = (channelType: string, value: number) => {
    const mirrored = symmetry && targets.length > 1 && isMirroredChannel(channelType)
      ? symmetricPanValues(value, targets.map((target) => ({ id: String(target.nodeId), x: target.gridPosition?.x })))
      : null;
    targets.forEach((target) => {
      const channel = target.channels.find((candidate) => candidate.type === channelType || (channelType === "dimmer" && candidate.type === "intensity"));
      if (!channel) return;
      const sent = mirrored ? mirrored[String(target.nodeId)] ?? value : value;
      dmxEngine.setChannel(Number(target.universe || 1), absChannel(target, channel), sent, { source: "manual" });
      setValues((previous) => ({ ...previous, [`${target.nodeId}-${channel.channel}`]: sent }));
    });
  };

  const sendColor = (red: number, green: number, blue: number, white?: number, amber?: number, uv?: number) => {
    const entries: Array<[string, number | undefined]> = [
      ["red", red],
      ["green", green],
      ["blue", blue],
      ["white", white],
      ["amber", amber],
      ["uv", uv],
    ];
    entries.forEach(([type, value]) => {
      if (value !== undefined) sendChannel(type, value);
    });
  };

  // Éteint chaque projecteur commandé avec la logique commune (lib/fixtureLight) : les valeurs d'avant
  // sont retenues, donc « Allumer » du tiroir ou de la carte les rend.
  const blackout = () => {
    const cleared: Record<string, number> = {};
    targets.forEach((target) => {
      const channels = lightChannelsOfFixture(target);
      fixtureLight.lightOff(channels);
      target.channels.forEach((channel) => {
        if (channels.some((light) => light.address === absChannel(target, channel))) cleared[`${target.nodeId}-${channel.channel}`] = 0;
      });
    });
    setValues((previous) => ({ ...previous, ...cleared }));
  };

  return (
    <div className={panelClass}>
      <section className={isSidebar ? "rounded-xl border border-white/5 bg-black/25 p-3" : "min-w-0 rounded-xl border border-white/5 bg-[#12141A] p-3"}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-black uppercase tracking-widest text-white">{fixture.name}</p>
            <p className="mt-0.5 text-[10px] font-semibold text-slate-500">
              {targets.length > 1 ? `${targets.length} projecteurs` : `${fixture.totalChannels || fixture.total_channels} canaux`}
            </p>
          </div>
          <button
            type="button"
            onClick={blackout}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-2 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-500/20"
            title="Éteindre ce projecteur : intensité et couleurs à zéro"
          >
            <Power className="h-3.5 w-3.5" />
            Éteindre
          </button>
        </div>

        {/* Intensité en premier : c'est le réglage le plus utilisé, il ne doit jamais être caché sous le pavé XY. */}
        {dimmerCh && (
          <div className="mb-3 rounded-xl border border-white/5 bg-black/30 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-300">Intensité</span>
              <div className="flex items-center gap-2">
                <MidiTarget fixtureId={fixture.nodeId || fixtureId} target="dimmer" label="Intensité" />
                <span className="font-mono text-xs font-bold text-cyan-300">{toPercent(getValue(dimmerCh), channelRange(dimmerCh))} %</span>
              </div>
            </div>
            <input
              type="range"
              min={channelRange(dimmerCh).min}
              max={channelRange(dimmerCh).max}
              value={getValue(dimmerCh)}
              onChange={(event) => sendChannel(dimmerCh.type, Number(event.target.value))}
              className="w-full accent-cyan-400"
              aria-label="Intensité du projecteur"
            />
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[0, 50, 100].map((pct) => {
                const range = channelRange(dimmerCh);
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => sendChannel(dimmerCh.type, Math.round(range.min + ((range.max - range.min) * pct) / 100))}
                    className="rounded-md border border-white/10 bg-black/30 py-1.5 text-[11px] font-bold text-slate-300 hover:border-cyan-500/40 hover:text-white"
                  >
                    {pct} %
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {panCh && tiltCh ? (
          <>
            <div
              className={`rounded-xl transition-all ${recActive ? "ring-2 ring-red-500/70 shadow-[0_0_18px_rgba(239,68,68,0.2)]" : ""}`}
              onPointerDown={startAutomationRecording}
              onPointerMove={() => captureAutomationSample()}
              onPointerUp={finishAutomationRecording}
              onPointerCancel={finishAutomationRecording}
            >
              <XYPad
                panValue={getValue(panCh)}
                tiltValue={getValue(tiltCh)}
                onPanChange={(value) => sendChannel("pan", value)}
                onTiltChange={(value) => sendChannel("tilt", value)}
                onPanFineChange={panFineCh ? (value) => sendChannel("pan_fine", value) : undefined}
                onTiltFineChange={tiltFineCh ? (value) => sendChannel("tilt_fine", value) : undefined}
                universe={Number(fixture.universe || 1)}
                panChannel={absChannel(fixture, panCh)}
                tiltChannel={absChannel(fixture, tiltCh)}
                size={xySize}
                showLabels={false}
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-400">
              <span>Pan <b className="text-cyan-300">{toPercent(getValue(panCh), channelRange(panCh))} %</b></span>
              <span>Tilt <b className="text-cyan-300">{toPercent(getValue(tiltCh), channelRange(tiltCh))} %</b></span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <MidiTarget fixtureId={fixture.nodeId || fixtureId} target="pan" label="Pan" />
              <MidiTarget fixtureId={fixture.nodeId || fixtureId} target="tilt" label="Tilt" />
              {targets.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSymmetry((current) => !current)}
                  aria-pressed={symmetry}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-black transition-all ${
                    symmetry
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-white/10 bg-black/30 text-slate-400 hover:border-cyan-500/40"
                  }`}
                  title="Symétrie : moitié gauche en pan normal, moitié droite en pan inversé"
                >
                  SYM
                </button>
              )}
              {isSidebar && (
                <button
                  type="button"
                  onClick={() => setAutomationRecArmed(!recActive, recActive ? null : fixtureKey)}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-black transition-all ${
                    recActive
                      ? "border-red-400 bg-red-500/20 text-red-200 animate-pulse"
                      : "border-red-500/25 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  }`}
                  title="Armer l'enregistrement automation Pan/Tilt"
                >
                  REC
                </button>
              )}
              <button onClick={() => { sendChannel("pan", 127); sendChannel("tilt", 127); }} className="ml-auto rounded-lg border border-white/10 px-2 py-1 text-[10px] font-black text-slate-300 hover:bg-white/5">
                <Crosshair className="mr-1 inline h-3 w-3" />
                Centrer
              </button>
            </div>
            <button
              type="button"
              onClick={() => setTrajectoryOpen(true)}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-cyan-200 hover:bg-cyan-500/20"
            >
              <PenLine className="h-3.5 w-3.5" />
              Trajectoire
            </button>
          </>
        ) : null /* Projecteur sans mouvement : on n'affiche rien plutôt qu'un message « indisponible ». */}
      </section>

      {(redCh && greenCh && blueCh) || colorWheelCh ? (
        <section className={isSidebar ? "rounded-xl border border-white/5 bg-black/25 p-3" : "min-w-0 rounded-xl border border-white/5 bg-[#12141A] p-3"}>
          <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-slate-400">Couleur</p>
          {redCh && greenCh && blueCh && (
            <ColorPicker
              compact={isSidebar}
              dense={!isSidebar}
              red={getValue(redCh)}
              green={getValue(greenCh)}
              blue={getValue(blueCh)}
              onRedChange={(value) => sendColor(value, getValue(greenCh), getValue(blueCh))}
              onGreenChange={(value) => sendColor(getValue(redCh), value, getValue(blueCh))}
              onBlueChange={(value) => sendColor(getValue(redCh), getValue(greenCh), value)}
              white={whiteCh ? getValue(whiteCh) : undefined}
              onWhiteChange={whiteCh ? (value) => sendChannel("white", value) : undefined}
              amber={amberCh ? getValue(amberCh) : undefined}
              onAmberChange={amberCh ? (value) => sendChannel("amber", value) : undefined}
              uv={uvCh ? getValue(uvCh) : undefined}
              onUvChange={uvCh ? (value) => sendChannel("uv", value) : undefined}
            />
          )}
          {colorWheelCh && (
            <div className={redCh && greenCh && blueCh ? "mt-3" : ""}>
              <ChannelSlider channel={colorWheelCh} value={getValue(colorWheelCh)} onChange={(value) => sendChannel(colorWheelCh.type, value)} />
              <p className="text-[11px] text-slate-400">Chaque cran de la roue donne une couleur propre à ce projecteur.</p>
            </div>
          )}
        </section>
      ) : null}

      {/* Sections avancées : affichées seulement si le projecteur a les canaux correspondants, repliées au départ. */}
      {goboCh && (
        <Accordion title="Gobos" open={openSections.gobos} onToggle={() => setOpenSections((state) => ({ ...state, gobos: !state.gobos }))} sidebar={isSidebar}>
          <ChannelSlider channel={goboCh} value={getValue(goboCh)} onChange={(value) => sendChannel(goboCh.type, value)} />
        </Accordion>
      )}

      {(prismCh || focusZoomChannels.length > 0) && (
        <Accordion title="Prisme & optiques" open={openSections.optics} onToggle={() => setOpenSections((state) => ({ ...state, optics: !state.optics }))} sidebar={isSidebar}>
          {prismCh && <ChannelSlider channel={prismCh} value={getValue(prismCh)} onChange={(value) => sendChannel(prismCh.type, value)} />}
          {focusZoomChannels.map((channel) => (
            <ChannelSlider key={channel.channel} channel={channel} value={getValue(channel)} onChange={(value) => sendChannel(channel.type, value)} />
          ))}
        </Accordion>
      )}

      {strobeChannels.length > 0 && (
        <Accordion title="Strobe & vitesse" open={openSections.beam} onToggle={() => setOpenSections((state) => ({ ...state, beam: !state.beam }))} sidebar={isSidebar}>
          {strobeChannels.map((channel) => (
            <ChannelSlider key={channel.channel} channel={channel} value={getValue(channel)} onChange={(value) => sendChannel(channel.type, value)} />
          ))}
        </Accordion>
      )}

      {midiLearnMode && (
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-3 text-[11px] font-semibold text-blue-200">
          Clique une pastille (Pan, Tilt ou Intensité) puis bouge un contrôle MIDI.
        </div>
      )}

      {trajectoryOpen && panCh && tiltCh && (
        <TrajectoryEditor
          fixture={fixture}
          panChannel={panCh}
          tiltChannel={tiltCh}
          panValue={getValue(panCh)}
          tiltValue={getValue(tiltCh)}
          onClose={() => setTrajectoryOpen(false)}
        />
      )}
    </div>
  );

  function MidiTarget({ fixtureId, target, label }: { fixtureId: string; target: "pan" | "tilt" | "dimmer"; label: string }) {
    const id = controlId(fixtureId, target);
    const mapping = midiMappings[id];
    const learning = midiLearnMode && midiLearnActiveControl === id;
    // Les pastilles MIDI n'apparaissent qu'en mode MIDI Learn ou quand le contrôle est déjà assigné.
    if (!midiLearnMode && !mapping) return null;
    return (
      <button
        type="button"
        onClick={() => midiLearnMode && setMidiLearnActiveControl(id)}
        onContextMenu={(event) => {
          event.preventDefault();
          if (mapping) removeMidiMapping(id);
        }}
        title={mapping ? `CC ${mapping.data1} - canal ${mapping.channel + 1}` : "Cible MIDI Learn"}
        className={`rounded-full border px-2 py-1 text-[9px] font-black transition-all ${
          learning
            ? "border-blue-400 bg-blue-500/20 text-blue-200 animate-pulse"
            : mapping
              ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
              : "border-white/10 bg-black/30 text-slate-500"
        }`}
      >
        {label} {mapping && <Music2 className="ml-1 inline h-3 w-3" />}
      </button>
    );
  }
}

function ChannelSlider({ channel, value, onChange }: { channel: DmxChannel; value: number; onChange: (value: number) => void }) {
  const range = channelRange(channel);
  return (
    <div className="mb-2 rounded-lg border border-white/5 bg-black/25 p-2">
      <div className="mb-1 flex items-center justify-between text-[10px]">
        <span className="font-bold capitalize text-slate-300">{channel.name || channel.function || channel.type}</span>
        <span className="font-mono text-cyan-300">{toPercent(value, range)} %</span>
      </div>
      <input type="range" min={range.min} max={range.max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="w-full accent-cyan-400" />
    </div>
  );
}

function Accordion({ title, open, onToggle, sidebar, children }: { title: string; open: boolean; onToggle: () => void; sidebar: boolean; children: React.ReactNode }) {
  return (
    <section className={sidebar ? "rounded-xl border border-white/5 bg-black/25" : "min-w-0 rounded-xl border border-white/5 bg-[#12141A]"}>
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between px-3 py-2 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
        {title}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-white/5 p-3">{children}</div>}
    </section>
  );
}
