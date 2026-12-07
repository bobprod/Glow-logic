'use client';

// ─────────────────────────────────────────────────────────────────────────
// FixturePosition.tsx — position du projecteur sélectionné, dans la barre d'en-tête
// de CONTROLES (Programmer). X et Y en % de la scène, hauteur en mètres.
// Une saisie passe par setFixtureGridPosition : elle est annulable et visible sur le plan.
// Rien n'est affiché si aucun projecteur sélectionné, ou s'il est encore hors plan.
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import useStore from '../../store/useStore';
import { normalizeStageGridPosition } from '../../lib/stagePlanMapping';

/** Même clé que le plan (smart/StagePlan) : nodeId si présent, sinon id. */
const keyOf = (fixture: { nodeId?: string | null; id: number | string }) => String(fixture.nodeId || fixture.id);

export function FixturePosition() {
  const selectedId = useStore((s) => s.selectedFixtureId);
  const selectedIds = useStore((s) => s.selectedFixtureIds);
  const fixtures = useStore((s) => s.fixtures);
  const hidden = useStore((s) => s.stagePlanHidden);
  const setFixtureGridPosition = useStore((s) => s.setFixtureGridPosition);

  // Position = réglage d'UN projecteur. Avec plusieurs sélectionnés, CONTROLES passe en mode groupe : rien ici.
  const ids = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
  if (ids.length !== 1) return null;
  const fixture = fixtures.find((f) => keyOf(f) === ids[0]);
  if (!fixture) return null;

  const hiddenSet = new Set(hidden.map(String));
  const isHidden = hiddenSet.has(keyOf(fixture)) || hiddenSet.has(String(fixture.id));
  if (isHidden) return null;

  const position = normalizeStageGridPosition(fixture.gridPosition);
  const key = keyOf(fixture);
  const update = (patch: Partial<{ x: number; y: number; z: number }>) =>
    setFixtureGridPosition(key, { ...position, ...patch });

  const field = (label: string, value: number, unit: string, max: number, onChange: (v: number) => void) => (
    <label className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? Number(value.toFixed(2)) : 0}
        min={0}
        max={max}
        step={0.1}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(0, v)));
        }}
        className="w-16 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[11px] normal-case tracking-normal text-slate-100"
      />
      <span className="normal-case tracking-normal text-slate-600">{unit}</span>
    </label>
  );

  return (
    <div className="flex items-center gap-3 font-sans">
      {field('X', position.x, '%', 100, (v) => update({ x: v }))}
      {field('Y', position.y, '%', 100, (v) => update({ y: v }))}
      {field('Haut.', position.z, 'm', 30, (v) => update({ z: v }))}
    </div>
  );
}
