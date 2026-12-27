// Onglet « Gérer » de l'assistant : la liste des projecteurs du patch et leurs actions.
import { useShallow } from 'zustand/react/shallow';
import useStore from '../../store/useStore';
import type { FixtureGroup, PatchedFixture } from './patchPanelData';

type Props = {
  patchedFixtures: PatchedFixture[];
  fixtureGroups: FixtureGroup[];
  moveToFreeAddress: (fixture: PatchedFixture, label: string) => void;
  duplicateFixture: (fixture: PatchedFixture) => void;
  removeFromPatch: (fixture: PatchedFixture) => void;
};

export default function PatchManageList({ patchedFixtures, fixtureGroups, moveToFreeAddress, duplicateFixture, removeFromPatch }: Props) {
  const { dmxGroups, setGroupMembership } = useStore(useShallow((s) => ({ dmxGroups: s.dmxGroups, setGroupMembership: s.setGroupMembership })));
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto space-y-3">
        <p className="text-slate-400 text-xs">
          {patchedFixtures.length} projecteur(s) patché(s) · {fixtureGroups.length} groupe(s)
        </p>
        {patchedFixtures.length === 0 && (
          <p className="text-slate-500 text-sm">Aucun projecteur patché. Utilisez Créer ou Scanner.</p>
        )}
        {patchedFixtures.map((fx) => {
          const endAddress = fx.startAddress + fx.totalChannels - 1;
          const conflicts = patchedFixtures.filter((o) =>
            o !== fx && o.universe === fx.universe &&
            o.startAddress <= endAddress && o.startAddress + o.totalChannels - 1 >= fx.startAddress
          );
          const groups = fixtureGroups.filter((g) => fx.fixtureId !== undefined && g.fixtureIds.includes(fx.fixtureId));
          return (
            <div key={fx.nodeId} className="bg-white/[0.02] border border-white/5 rounded-xl p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-white font-bold text-sm">{fx.name}</p>
                <p className="text-slate-500 text-[11px] font-mono">U{fx.universe} · CH {fx.startAddress}–{endAddress} · {fx.totalChannels} canaux</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {groups.length === 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const target = dmxGroups.find((g) => g.id === e.target.value);
                      if (target && fx.fixtureId !== undefined) setGroupMembership([fx.fixtureId], target.id);
                    }}
                    className="bg-black/60 border border-white/15 rounded px-2 py-1 text-[10px] text-slate-300"
                  >
                    <option value="">+ Groupe…</option>
                    {dmxGroups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                )}
                {groups.map((g) => (
                  <span key={g.id} className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">{g.name}</span>
                ))}
                {conflicts.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-400 text-[10px] font-bold">Conflit d'adresse</span>
                )}
                {conflicts.length > 0 && (
                  <button onClick={() => moveToFreeAddress(fx, 'corrigée')} className="px-2 py-1 rounded bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 text-[10px] font-bold">Améliorer</button>
                )}
                <button onClick={() => moveToFreeAddress(fx, 'refaite')} className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-bold">Refaire</button>
                <button onClick={() => duplicateFixture(fx)} className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-bold">Recréer</button>
                <button onClick={() => removeFromPatch(fx)} className="px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 text-[10px] font-bold">Supprimer</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
