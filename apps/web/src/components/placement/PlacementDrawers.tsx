'use client';

// ─────────────────────────────────────────────────────────────────────────
// PlacementDrawers.tsx — contenu des deux tiroirs de la fenêtre Placer.
//   • Droite : « À placer (n) » et « Placés (n) » (repliés par défaut).
//   • Bas    : « Position » du projecteur sélectionné (X et Y en % de la scène, hauteur en m).
// Les données viennent du même store que le plan (fixtures, stagePlanHidden,
// setFixtureGridPosition) : le plan et ces tiroirs restent toujours d'accord.
// ─────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import useStore from '../../store/useStore';
import { normalizeStageGridPosition } from '../../lib/stagePlanMapping';

/** Même clé que le plan (smart/StagePlan) : nodeId si présent, sinon id. */
const keyOf = (fixture: { nodeId?: string | null; id: number | string }) => String(fixture.nodeId || fixture.id);

/** Un projecteur est « hors plan » si sa clé ou son id figure dans stagePlanHidden. */
function useSplitByPlan() {
  const fixtures = useStore((s) => s.fixtures);
  const hidden = useStore((s) => s.stagePlanHidden);
  const hiddenSet = new Set(hidden.map(String));
  const isHidden = (f: { nodeId?: string | null; id: number | string }) =>
    hiddenSet.has(keyOf(f)) || hiddenSet.has(String(f.id));
  return {
    pending: fixtures.filter(isHidden),
    placed: fixtures.filter((f) => !isHidden(f)),
  };
}

/** Ligne d'un projecteur : nom, univers et adresse, en lecture seule. */
function FixtureRow({
  name,
  universe,
  startAddress,
  selected,
  onClick,
}: {
  name: string;
  universe: number;
  startAddress: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
        selected ? 'border-cyan-400/40 bg-cyan-400/10' : 'border-white/5 bg-black/25 hover:bg-white/5'
      }`}
    >
      <span className="truncate text-[12px] font-bold text-slate-100">{name}</span>
      <span className="shrink-0 font-mono text-[10px] text-slate-500">U{universe} · {startAddress}</span>
    </button>
  );
}

/** Tiroir droit de Placer : projecteurs à placer, puis projecteurs déjà placés (replié). */
export function PlacementList() {
  const { pending, placed } = useSplitByPlan();
  const selectedId = useStore((s) => s.selectedFixtureId);
  const setSelectedFixtureId = useStore((s) => s.setSelectedFixtureId);
  const addFixtureToPlan = useStore((s) => s.addFixtureToPlan);
  const [placedOpen, setPlacedOpen] = useState(false);

  const selectedIsPending = pending.some((f) => keyOf(f) === selectedId);

  return (
    <div className="flex flex-col gap-3 p-3 font-sans">
      {/* À placer */}
      <section className="flex flex-col gap-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          À placer <span className="font-bold normal-case tracking-normal text-slate-600">· {pending.length}</span>
        </p>
        {pending.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/10 px-3 py-3 text-[11px] text-slate-500">
            Tous les projecteurs sont sur le plan.
          </p>
        ) : (
          pending.map((f) => (
            <FixtureRow
              key={keyOf(f)}
              name={f.name}
              universe={f.universe}
              startAddress={f.startAddress}
              selected={keyOf(f) === selectedId}
              onClick={() => setSelectedFixtureId(keyOf(f))}
            />
          ))
        )}
        <button
          type="button"
          disabled={!selectedIsPending}
          onClick={() => addFixtureToPlan(selectedId as string)}
          className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11px] font-black uppercase tracking-widest text-cyan-200 hover:bg-cyan-400/20 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Placer la sélection
        </button>
      </section>

      {/* Placés : replié par défaut */}
      <section className="flex flex-col gap-2 border-t border-white/5 pt-3">
        <button
          type="button"
          onClick={() => setPlacedOpen((open) => !open)}
          aria-expanded={placedOpen}
          className="flex items-center justify-between text-left text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-200"
        >
          <span>
            Placés <span className="font-bold normal-case tracking-normal text-slate-600">· {placed.length}</span>
          </span>
          <span aria-hidden>{placedOpen ? '▾' : '▸'}</span>
        </button>
        {placedOpen &&
          placed.map((f) => (
            <FixtureRow
              key={keyOf(f)}
              name={f.name}
              universe={f.universe}
              startAddress={f.startAddress}
              selected={keyOf(f) === selectedId}
              onClick={() => setSelectedFixtureId(keyOf(f))}
            />
          ))}
      </section>
    </div>
  );
}

/** Tiroir bas de Placer : position du projecteur sélectionné (X et Y en %, hauteur en m). */
export function PlacementPosition() {
  const selectedId = useStore((s) => s.selectedFixtureId);
  const fixtures = useStore((s) => s.fixtures);
  const setFixtureGridPosition = useStore((s) => s.setFixtureGridPosition);
  const { pending } = useSplitByPlan();

  const fixture = fixtures.find((f) => keyOf(f) === selectedId);
  if (!fixture) {
    return (
      <div className="h-full flex items-center px-3 text-[12px] text-slate-500 font-sans">
        Cliquez un projecteur dans la liste pour régler sa position.
      </div>
    );
  }

  const isPending = pending.some((f) => keyOf(f) === keyOf(fixture));
  const position = normalizeStageGridPosition(fixture.gridPosition);
  const key = keyOf(fixture);

  // Chaque saisie passe par setFixtureGridPosition : annulable et visible sur le plan.
  const update = (patch: Partial<{ x: number; y: number; z: number }>) =>
    setFixtureGridPosition(key, { ...position, ...patch });

  const field = (label: string, value: number, unit: string, onChange: (v: number) => void, max: number) => (
    <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400">
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? Number(value.toFixed(2)) : 0}
        min={0}
        max={max}
        step={0.1}
        disabled={isPending}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(0, v)));
        }}
        className="w-20 rounded-md border border-white/10 bg-black/40 px-2 py-1 font-mono text-[12px] normal-case tracking-normal text-slate-100 disabled:opacity-40"
      />
      <span className="normal-case tracking-normal text-slate-600">{unit}</span>
    </label>
  );

  return (
    <div className="h-full flex flex-col justify-center gap-3 px-3 font-sans">
      <div className="flex items-center gap-2 min-w-0">
        <span className="truncate text-[13px] font-bold text-white">{fixture.name}</span>
        <span className="shrink-0 font-mono text-[10px] text-slate-500">U{fixture.universe} · {fixture.startAddress}</span>
        {isPending && (
          <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
            Placez-le d&apos;abord
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {field('X', position.x, '%', (v) => update({ x: v }), 100)}
        {field('Y', position.y, '%', (v) => update({ y: v }), 100)}
        {field('Hauteur', position.z, 'm', (v) => update({ z: v }), 30)}
      </div>
    </div>
  );
}
