// Modèles de projecteurs enregistrés (repliés par défaut) : en ajouter un au patch, en créer ou en scanner un.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { LibraryFixture } from './patchPanelData';

type Props = {
  libraryFixtures: LibraryFixture[];
  onAdd: (modelId: number) => void;
  onNew: () => void;
  onScan: () => void;
};

export default function FixtureModels({ libraryFixtures, onAdd, onNew, onScan }: Props) {
  const [modelsOpen, setModelsOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const filteredLibrary = libraryFixtures.filter(f =>
    f.name.toLowerCase().includes(librarySearch.toLowerCase()) ||
    (f.manufacturer ?? '').toLowerCase().includes(librarySearch.toLowerCase()),
  );

  return (
    <div className="shrink-0 mt-1">
      <button
        type="button"
        onClick={() => setModelsOpen((o) => !o)}
        aria-expanded={modelsOpen}
        className="w-full flex items-center justify-between px-1 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-white"
      >
        <span>{modelsOpen ? '▼' : '▶'} Modèles de projecteurs <span className="font-bold normal-case tracking-normal text-slate-600">· {libraryFixtures.length}</span></span>
      </button>
      {modelsOpen && (
      <div className="shrink-0 rounded-xl border border-white/10 flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between shrink-0">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Choisir un modèle
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onNew}
              className="fixture-profile-import-entry flex items-center gap-1 text-[9px] text-cyan-400 hover:text-cyan-300 transition-colors font-bold"
            >
              <Plus className="w-3 h-3" />
              Nouveau
            </button>
            <span className="text-slate-700">|</span>
            <button
              onClick={onScan}
              className="fixture-profile-scan-entry flex items-center gap-1 text-[9px] text-purple-400 hover:text-purple-300 transition-colors font-bold"
            >
              <Plus className="w-3 h-3" />
              Scanner
            </button>
          </div>
        </div>

        <div className="px-3 py-2 border-b border-white/5 shrink-0">
          <input
            type="text"
            placeholder="Rechercher un modèle…"
            value={librarySearch}
            onChange={e => setLibrarySearch(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded px-2 py-1.5 text-[10px] text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 font-sans"
          />
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredLibrary.length === 0 ? (
            <p className="text-slate-600 text-[10px] text-center py-4 font-sans px-3">
              {libraryFixtures.length === 0
                ? 'Aucun modèle. Cliquez sur Scanner →'
                : 'Aucun résultat.'}
            </p>
          ) : (
            filteredLibrary.map(f => (
              <div
                key={f.id}
                className="flex items-center gap-2 px-3 py-2 hover:bg-white/5 transition-colors border-b border-white/[0.03] group"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-[10px] font-semibold truncate font-sans leading-tight">
                    {f.name}
                  </p>
                  <p className="text-slate-600 text-[9px]">
                    {f.manufacturer ?? 'Generic'} · {f.total_channels} canaux
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAdd(f.id)}
                  className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-cyan-500/30 text-cyan-300 text-[10px] font-bold hover:bg-cyan-500/10"
                  title="Ajouter ce modèle au patch"
                >
                  <Plus className="w-3 h-3" /> Ajouter
                </button>
              </div>
            ))
          )}
        </div>
      </div>
      )}
    </div>
  );
}
