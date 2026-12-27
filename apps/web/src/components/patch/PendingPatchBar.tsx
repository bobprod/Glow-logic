// Après un scan : choisir l'univers et l'adresse de la fiche, puis la poser sur le patch.
import { AlertTriangle, CheckCircle2, Wand2, X } from 'lucide-react';
import useStore from '../../store/useStore';
import type { PatchedFixture, PendingPatch } from './patchPanelData';

type Props = {
  pendingPatch: PendingPatch;
  patchedFixtures: PatchedFixture[];
  universe: number;
  address: number;
  onUniverse: (universe: number) => void;
  onAddress: (address: number) => void;
  findNextFreeAddress: (totalChannels: number, universe: number, excludeNodeId?: string) => number;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function PendingPatchBar({ pendingPatch, patchedFixtures, universe, address, onUniverse, onAddress, findNextFreeAddress, onConfirm, onCancel }: Props) {
  const addToast = useStore((s) => s.addToast);
  // La fiche scannée est déjà enregistrée, donc parfois déjà posée : elle n'est pas en conflit avec elle-même.
  const own = patchedFixtures.find(f => f.fixtureId === Number(pendingPatch.id));
  const others = patchedFixtures.filter(f => f !== own);
  const hasConflict = others.some(f =>
    f.universe === universe &&
    f.startAddress < address + pendingPatch.totalChannels &&
    f.startAddress + f.totalChannels > address
  );
  const conflictingFixture = others.find(f =>
    f.universe === universe &&
    f.startAddress < address + pendingPatch.totalChannels &&
    f.startAddress + f.totalChannels > address
  );
  return (
    <div className="sticky bottom-0 left-0 right-0 z-50 bg-[#0a0c10]/95 backdrop-blur-xl border-t-2 border-cyan-500/40 shadow-[0_-10px_40px_rgba(0,0,0,0.8)] p-4 font-sans">
      <div className="flex items-start justify-between gap-4 max-w-3xl mx-auto">
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5 text-green-400" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">{pendingPatch.name}</p>
            <p className="text-slate-400 text-[11px]">{pendingPatch.totalChannels} canaux · sauvegardée ✓</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col gap-2">
          <p className="text-slate-400 text-[11px] font-bold uppercase tracking-widest">Patcher dans l'univers :</p>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Universe selector */}
            <div className="flex gap-1">
              {[1,2,3,4].map(u => (
                <button
                  key={u}
                  onClick={() => onUniverse(u)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all border ${
                    universe === u
                      ? 'bg-cyan-500 text-black border-cyan-400'
                      : 'bg-black/40 text-slate-400 border-white/10 hover:border-cyan-500/40'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            {/* Address input */}
            <div className="flex items-center gap-2">
              <span className="text-slate-500 text-[11px]">Adresse DMX :</span>
              <input
                type="number"
                min={1}
                max={512 - pendingPatch.totalChannels + 1}
                value={address}
                onChange={e => onAddress(Math.max(1, Math.min(512, parseInt(e.target.value) || 1)))}
                className="w-16 bg-black/60 border border-white/20 rounded px-2 py-1 text-white text-sm font-mono text-center focus:outline-none focus:border-cyan-500/60"
              />
              <button
                type="button"
                onClick={() => {
                  const freeAddr = findNextFreeAddress(pendingPatch.totalChannels, universe, own?.nodeId);
                  onAddress(freeAddr);
                  addToast({
                    type: 'info',
                    message: `Adresse libre : CH ${freeAddr}`,
                    detail: `Aucun conflit sur l'univers ${universe}.`,
                  });
                }}
                className="flex items-center gap-1 px-2 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 rounded text-[10px] font-bold font-sans transition-all"
                title="Trouver automatiquement la première adresse libre"
              >
                <Wand2 className="w-3 h-3" />
                Auto-Address
              </button>
              <span className="text-slate-600 text-[11px]">
                → CH {address}–{address + pendingPatch.totalChannels - 1}
              </span>
            </div>

            {/* Conflict warning */}
            {hasConflict && (
              <div className="flex items-center gap-1.5 px-2 py-1 bg-orange-500/10 border border-orange-500/30 rounded text-orange-400 text-[10px]">
                <AlertTriangle className="w-3 h-3" />
                Conflit avec &quot;{conflictingFixture?.name}&quot;
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onCancel()}
            className="p-2 text-slate-500 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            onClick={onConfirm}
            disabled={hasConflict}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              hasConflict
                ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                : 'bg-cyan-500 hover:bg-cyan-400 text-black shadow-[0_0_20px_rgba(6,182,212,0.3)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Confirmer le patch
          </button>
        </div>
      </div>
    </div>
  );
}
