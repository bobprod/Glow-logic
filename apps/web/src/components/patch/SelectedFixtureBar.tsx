'use client';

// Barre du bas de la fenêtre Patch : le projecteur sélectionné.
// Même principe que la barre « Contrôles » de Programmer : une seule ligne d'identité et d'actions,
// puis le widget de réglage (le même composant) pour vérifier que la lumière est juste.
import React from 'react';
import type { PatchedFixture } from '../../types/dmx';

const ControlsDrawer = React.lazy(() => import('../smart/ControlsDrawer'));

export type BarFixture = {
  nodeId: string;
  name: string;
  universe: number;
  startAddress: number;
  totalChannels: number;
  statusLabel: string;
  statusClass: string;
  channelsText: string;
  groupNames: string[];
};

type Props = {
  fixture: BarFixture | null;
  /** Le projecteur avec son VRAI numéro du patch, pour que le widget pilote le bon numéro. */
  testFixture: PatchedFixture | null;
  groups: Array<{ id: string; name: string }>;
  open: boolean;
  onToggle: () => void;
  onUniverse: (universe: number) => void;
  onAddress: (address: number) => void;
  onFreeAddress: () => void;
  onLocate: () => void;
  onUnlight: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onGroup: (groupId: string) => void;
};

const btn = 'px-2 py-1 rounded-lg border border-white/15 text-slate-200 text-[11px] font-bold hover:bg-white/5 whitespace-nowrap';

export default function SelectedFixtureBar(p: Props) {
  const f = p.fixture;
  // Sans projecteur sélectionné : une seule ligne d'invite, pas de zone vide.
  const showControls = p.open && Boolean(p.testFixture);
  return (
    <div className="shrink-0 border-t border-white/5 bg-[#0a0c10] font-sans">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5">
        <button
          type="button"
          onClick={p.onToggle}
          aria-expanded={p.open}
          title={p.open ? 'Replier les contrôles' : 'Déplier les contrôles'}
          className="shrink-0 text-[10px] font-black text-slate-400 hover:text-white"
        >
          {p.open ? '▼' : '▲'}{f ? '' : ' PROJECTEUR SÉLECTIONNÉ'}
        </button>

        {f ? (
          <>
            <span className="text-white font-bold text-[13px] truncate max-w-[180px]" title={f.name}>{f.name}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${f.statusClass}`}>{f.statusLabel}</span>

            <label className="flex items-center gap-1 text-[11px] text-slate-400">
              Univers
              <select
                value={f.universe}
                onChange={(e) => p.onUniverse(parseInt(e.target.value, 10))}
                className="bg-black/60 border border-white/10 rounded px-1 py-0.5 text-white text-[11px] font-bold focus:outline-none focus:border-cyan-500/60"
              >
                {[1, 2, 3, 4].map((u) => (<option key={u} value={u}>{u}</option>))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-slate-400" title={f.channelsText}>
              Numéro
              <input
                type="number"
                min={1}
                max={512 - f.totalChannels + 1}
                value={f.startAddress}
                onChange={(e) => p.onAddress(parseInt(e.target.value, 10) || 1)}
                className="w-14 bg-black/60 border border-white/10 rounded px-1 py-0.5 text-center text-white text-[11px] font-bold focus:outline-none focus:border-cyan-500/60"
              />
              <span className="text-slate-500 tabular-nums">à {f.startAddress + f.totalChannels - 1}</span>
            </label>
            <button type="button" onClick={p.onFreeAddress} className="px-2 py-0.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 text-[11px] font-bold whitespace-nowrap" title="Trouver automatiquement un numéro libre">
              Numéro libre
            </button>

            <span className="ml-auto flex items-center gap-1.5">
              {f.groupNames.map((name) => (
                <span key={name} className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">{name}</span>
              ))}
              {f.groupNames.length === 0 && (
                <select
                  value=""
                  onChange={(e) => { if (e.target.value) p.onGroup(e.target.value); }}
                  className="bg-black/60 border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-300"
                  aria-label="Ajouter à un groupe"
                >
                  <option value="">+ Groupe…</option>
                  {p.groups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
                </select>
              )}
              <button type="button" onClick={p.onLocate} className={btn} title="Allumer à fond pour repérer le projecteur (Éteindre : dans les contrôles)">Allumer</button>
              <button type="button" onClick={p.onDuplicate} className={btn}>Dupliquer</button>
              <button type="button" onClick={p.onRemove} className="px-2 py-1 rounded-lg text-red-400 text-[11px] font-bold hover:bg-red-500/10">Retirer</button>
            </span>
          </>
        ) : (
          <span className="text-slate-500 text-[12px]">Cliquez un projecteur dans la liste ou une case du tableau pour ouvrir ses contrôles.</span>
        )}
      </div>

      {showControls && p.testFixture && (
        <div className="h-[clamp(150px,25vh,200px)] border-t border-white/5">
          <React.Suspense fallback={<div className="h-full flex items-center justify-center text-slate-500 text-xs">Chargement…</div>}>
            <ControlsDrawer fixtures={[p.testFixture]} selectedIds={[p.testFixture.nodeId ?? '']} />
          </React.Suspense>
        </div>
      )}
    </div>
  );
}
