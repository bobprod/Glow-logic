"use client";

import React, { useEffect, useMemo, useState } from "react";
import { computeAutoAddress, type AutoAddressItem, type AutoAddressOrder, type AutoAddressResult } from "../../lib/autoAddress";

const ORDERS: Array<{ id: AutoAddressOrder; label: string; hint: string }> = [
  { id: "list", label: "À la suite", hint: "Ordre de la liste (recommandé)" },
  { id: "universe", label: "Par univers", hint: "Repart de 1 dans chaque univers" },
  { id: "plan", label: "Selon le plan", hint: "Gauche → droite sur le plan de feu" },
];

interface AutoAddressDialogProps {
  open: boolean;
  items: AutoAddressItem[];
  onClose: () => void;
  onApply: (result: AutoAddressResult) => void;
}

// Aperçu avant application : rien ne change tant que l'utilisateur ne valide pas.
export default function AutoAddressDialog({ open, items, onClose, onApply }: AutoAddressDialogProps) {
  const [order, setOrder] = useState<AutoAddressOrder>("list");
  const result = useMemo(() => computeAutoAddress(items, order), [items, order]);
  const labelOf = useMemo(() => new Map(items.map((item) => [item.nodeId, item.label ?? item.nodeId])), [items]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter" && result.changes.length > 0) onApply(result);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, onApply, result]);

  if (!open) return null;

  const shown = result.changes.slice(0, 12);
  const hidden = result.changes.length - shown.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Auto adresse">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0c0f14] p-5 shadow-2xl">
        <h2 className="text-sm font-black uppercase tracking-widest text-white">Auto adresse</h2>
        <p className="mt-1 text-[11px] text-slate-400">Choisis l'ordre, vérifie l'aperçu, puis applique. Ctrl+Z annule ensuite.</p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {ORDERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setOrder(item.id)}
              aria-pressed={order === item.id}
              className={`rounded-lg border px-2 py-2 text-left transition-colors ${
                order === item.id ? "border-cyan-400/50 bg-cyan-500/10 text-cyan-200" : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
              }`}
            >
              <span className="block text-[11px] font-black">{item.label}</span>
              <span className="mt-0.5 block text-[9px] text-slate-500">{item.hint}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-white/5 bg-black/30 p-3">
          {result.changes.length === 0 ? (
            <p className="text-[11px] text-slate-400">Rien à changer : les adresses sont déjà dans cet ordre.</p>
          ) : (
            <>
              <p className="mb-2 text-[11px] text-slate-300">
                <span className="font-black text-cyan-300">{result.changes.length}</span> fixture(s) changent d'adresse
              </p>
              <ul className="max-h-56 space-y-1 overflow-y-auto pr-1 font-mono text-[10px] text-slate-400">
                {shown.map((change) => (
                  <li key={change.nodeId} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-slate-200">{labelOf.get(change.nodeId)}</span>
                    <span>U{change.fromUniverse} @{change.fromAddress}</span>
                    <span className="text-slate-600">→</span>
                    <span className="text-cyan-300">U{change.universe} @{change.address}</span>
                  </li>
                ))}
              </ul>
              {hidden > 0 && <p className="mt-2 text-[10px] text-slate-500">… et {hidden} autre(s)</p>}
            </>
          )}
        </div>

        {result.unplaced.length > 0 && (
          <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[11px] text-red-200">
            <p className="font-black">Ne tient dans aucun univers :</p>
            <p className="mt-1 text-[10px]">{result.unplaced.map((id) => labelOf.get(id) ?? id).join(", ")}</p>
            <p className="mt-1 text-[10px] text-red-300/80">Ces fixtures ne sont pas touchées.</p>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-white/10 px-3 py-2 text-[11px] font-bold text-slate-300 hover:bg-white/5">
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onApply(result)}
            disabled={result.changes.length === 0}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-[11px] font-black text-black disabled:opacity-40"
          >
            Appliquer
          </button>
        </div>
      </div>
    </div>
  );
}
