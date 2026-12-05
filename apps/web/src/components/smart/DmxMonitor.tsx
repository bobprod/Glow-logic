"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import {
  dmxChannelStore,
  getDmxChannel,
  isDmxBlackout,
  subscribeDmxStore,
} from "../../lib/dmxLiveStore";
import {
  DEFAULT_MONITOR_UNIVERSE,
  DMX_GRID_COLUMNS,
  DMX_PAGE_COUNT,
  DMX_PAGE_SIZE,
  computeUniverseActivity,
  findActiveUniverses,
  getPageRange,
  valueToPercent,
} from "../../lib/dmxMonitor";
import { socket } from "../../lib/socket";
import type { DmxOutputHealthSnapshot, DmxOutputId, DmxOutputState } from "../../types/dmx";

const OUTPUT_LABELS: Record<DmxOutputId, string> = {
  usbDmx: "USB DMX",
  python: "Bridge Python",
  artNet: "Art-Net",
};

const ChannelCell = memo(function ChannelCell({ channel, value }: { channel: number; value: number }) {
  return (
    <div className="flex flex-col rounded-md bg-black/30 px-1.5 py-1 font-mono">
      <div className="flex items-baseline justify-between text-[10px] leading-none">
        <span className="text-slate-500">{channel}</span>
        <span className={value > 0 ? "font-semibold text-sky-200" : "text-slate-600"}>{value}</span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/5">
        {value > 0 && (
          <div className="h-full rounded-full bg-sky-400" style={{ width: `${valueToPercent(value)}%` }} />
        )}
      </div>
    </div>
  );
});

export default function DmxMonitor() {
  const [universe, setUniverse] = useState(DEFAULT_MONITOR_UNIVERSE);
  const [page, setPage] = useState(0);
  const [outputs, setOutputs] = useState<Record<DmxOutputId, DmxOutputState> | null>(null);
  const [, setFrame] = useState(0);
  const frameRef = useRef<number | null>(null);

  // Le store notifie à chaque canal modifié : on ne repeint qu'une fois par frame.
  useEffect(() => {
    const schedule = () => {
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        setFrame((n) => n + 1);
      });
    };
    const unsubscribe = subscribeDmxStore(schedule);
    return () => {
      unsubscribe();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handler = (data: DmxOutputHealthSnapshot) => setOutputs(data.outputs);
    socket.on("dmx_output_status", handler);
    return () => {
      socket.off("dmx_output_status", handler);
    };
  }, []);

  // Lecture directe du store à chaque rendu (pas de copie d'état).
  const universes = findActiveUniverses(dmxChannelStore.entries());
  const activity = computeUniverseActivity((channel) => getDmxChannel(universe, channel));
  const range = getPageRange(page);
  const blackout = isDmxBlackout();
  const activeOutputs = outputs
    ? (Object.keys(outputs) as DmxOutputId[]).filter((id) => outputs[id]?.enabled)
    : [];

  const pageChannels: number[] = [];
  for (let channel = range.first; channel <= range.last; channel += 1) pageChannels.push(channel);

  return (
    <div className="space-y-2 rounded-xl border border-white/5 bg-black/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-slate-200">
          Sortie active :{" "}
          <span className="text-sky-300">
            {outputs === null
              ? "en attente…"
              : activeOutputs.length === 0
                ? "aucune sortie activée"
                : activeOutputs.map((id) => OUTPUT_LABELS[id] ?? id).join(" + ")}
          </span>
        </p>
        <p className="text-[10px] text-slate-500">
          {activity.activeCount} {activity.activeCount > 1 ? "canaux actifs" : "canal actif"} · univers {universe}
        </p>
      </div>

      {blackout && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-red-300">
          Blackout actif : sorties coupées (valeurs affichées à 0)
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
          Univers
          <select
            value={universe}
            onChange={(e) => setUniverse(Number(e.target.value))}
            className="rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 text-[11px] text-slate-200"
          >
            {universes.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-1">
          {Array.from({ length: DMX_PAGE_COUNT }, (_, index) => {
            const pageRange = getPageRange(index);
            return (
              <button
                key={index}
                type="button"
                onClick={() => setPage(index)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] transition-colors ${
                  index === page ? "bg-sky-500/20 text-sky-200" : "bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {pageRange.first}–{pageRange.last}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${DMX_GRID_COLUMNS}, minmax(0, 1fr))` }}
      >
        {pageChannels.map((channel) => (
          <ChannelCell key={channel} channel={channel} value={getDmxChannel(universe, channel)} />
        ))}
      </div>
      <p className="text-right text-[9px] text-slate-600">
        {DMX_PAGE_SIZE} canaux par page · {DMX_PAGE_COUNT} pages
      </p>
    </div>
  );
}
