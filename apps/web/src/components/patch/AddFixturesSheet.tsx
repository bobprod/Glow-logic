'use client';

// Feuille « Ajouter des projecteurs » : deux questions (quel type ? combien ?),
// les adresses sont calculées automatiquement et affichées avant de valider.
import React, { useMemo, useState } from 'react';
import { Minus, Plus, ScanLine, X } from 'lucide-react';
import { planAddresses, type BusyFixture } from '../../lib/addressPlan';

export type SheetType = {
  id: string;
  label: string;
  hint: string;
  prefix: string;
  channels: number;
};

type Props = {
  types: SheetType[];
  initialTypeId?: string;
  initialCount?: number;
  busy: BusyFixture[];
  saving: boolean;
  onClose: () => void;
  onConfirm: (typeId: string, count: number) => void;
  onScan: () => void;
};

export default function AddFixturesSheet({ types, initialTypeId, initialCount, busy, saving, onClose, onConfirm, onScan }: Props) {
  const [typeId, setTypeId] = useState(initialTypeId ?? types[0]?.id ?? '');
  const [count, setCount] = useState(initialCount ?? 2);
  const type = types.find((t) => t.id === typeId) ?? types[0];
  const plan = useMemo(
    () => (type ? planAddresses(busy, type.prefix, type.channels, count) : null),
    [busy, type, count],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ajouter des projecteurs"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0d1016] p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between">
          <h2 className="text-white font-bold text-base">Ajouter des projecteurs</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="text-slate-500 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <p className="text-slate-300 text-xs font-bold mb-2">1. Quel type de projecteur ?</p>
          <div className="grid grid-cols-2 gap-2">
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeId(t.id)}
                aria-pressed={t.id === typeId}
                className={`text-left rounded-xl border px-3 py-2 transition-colors ${
                  t.id === typeId ? 'border-white bg-white/10' : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <span className="block text-white text-xs font-bold">{t.label}</span>
                <span className="block text-slate-500 text-[11px]">{t.hint}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={onScan}
              className="text-left rounded-xl border border-dashed border-white/15 px-3 py-2 hover:bg-white/5 col-span-2 flex items-center gap-2"
            >
              <ScanLine className="w-4 h-4 text-slate-400" />
              <span>
                <span className="block text-white text-xs font-bold">Autre projecteur</span>
                <span className="block text-slate-500 text-[11px]">Scanner la photo ou le manuel</span>
              </span>
            </button>
          </div>
        </div>

        <div>
          <p className="text-slate-300 text-xs font-bold mb-2">2. Combien ?</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCount((c) => Math.max(1, c - 1))}
              aria-label="Un projecteur de moins"
              className="w-9 h-9 rounded-lg border border-white/15 text-white flex items-center justify-center hover:bg-white/5"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-white text-lg font-bold w-8 text-center tabular-nums" aria-live="polite">{count}</span>
            <button
              type="button"
              onClick={() => setCount((c) => Math.min(32, c + 1))}
              aria-label="Un projecteur de plus"
              className="w-9 h-9 rounded-lg border border-white/15 text-white flex items-center justify-center hover:bg-white/5"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.03] border border-white/5 px-4 py-3 text-xs" aria-live="polite">
          {plan ? (
            <>
              <p className="text-slate-200">
                {plan.names[0]}{plan.names.length > 1 ? ` à ${plan.names[plan.names.length - 1]}` : ''}
              </p>
              <p className="text-slate-500 mt-0.5">
                Numéros {plan.first} à {plan.last} (univers {plan.universe}), attribués automatiquement sans conflit.
              </p>
            </>
          ) : (
            <p className="text-red-300">Il n'y a plus assez de place pour {count} projecteur{count > 1 ? 's' : ''} de ce type.</p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:text-white">
            Annuler
          </button>
          <button
            type="button"
            disabled={!plan || saving}
            onClick={() => onConfirm(typeId, count)}
            className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Ajout en cours…' : `Ajouter ${count} projecteur${count > 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
