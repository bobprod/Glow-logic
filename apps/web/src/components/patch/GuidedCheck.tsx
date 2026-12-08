'use client';

// Vérification guidée : on allume les projecteurs un par un et on demande « est-ce le bon ? ».
// Chaque réponse donne la suite : valider, essayer un autre, ou comprendre pourquoi rien ne s'allume.
import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Target, X } from 'lucide-react';
import type { FixtureCard } from './MyFixturesView';

type Props = {
  /** Projecteurs à vérifier, dans l'ordre (instantané pris à l'ouverture). */
  queue: FixtureCard[];
  onLocate: (nodeId: string) => void;
  onVerify: (nodeId: string) => void;
  onClose: () => void;
};

type Answer = 'ask' | 'other' | 'nothing';

export default function GuidedCheck({ queue, onLocate, onVerify, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer>('ask');
  const current = queue[index];
  const done = index >= queue.length;

  // Allume le projecteur courant à chaque changement de projecteur.
  useEffect(() => {
    if (current) onLocate(current.nodeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.nodeId]);

  const next = () => { setAnswer('ask'); setIndex((i) => i + 1); };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Vérifier les projecteurs"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1016] p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between">
          <p className="text-slate-500 text-xs">
            {done ? 'Terminé' : `Projecteur ${index + 1} sur ${queue.length}`}
          </p>
          <button type="button" onClick={onClose} aria-label="Fermer" className="text-slate-500 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <>
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="w-5 h-5" />
              <h2 className="font-bold text-base">Vérification terminée</h2>
            </div>
            <p className="text-slate-400 text-xs">
              Les projecteurs que vous n'avez pas validés restent marqués « À vérifier ». Vous pouvez recommencer quand vous voulez.
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200">
                Fermer
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-white font-bold text-base">« {current.name} » est allumé</h2>
            <p className="text-slate-400 text-xs">
              Regardez la scène : un projecteur s'allume pendant 3 secondes. Est-ce le bon ?
            </p>

            {answer === 'ask' && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => { onVerify(current.nodeId); next(); }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200"
                >
                  <CheckCircle2 className="w-4 h-4" /> Oui, c'est le bon
                </button>
                <button
                  type="button"
                  onClick={() => setAnswer('other')}
                  className="px-4 py-2.5 rounded-xl border border-white/15 text-slate-200 text-xs font-bold text-left hover:bg-white/5"
                >
                  Non, c'est un autre projecteur
                </button>
                <button
                  type="button"
                  onClick={() => setAnswer('nothing')}
                  className="px-4 py-2.5 rounded-xl border border-white/15 text-slate-200 text-xs font-bold text-left hover:bg-white/5"
                >
                  Rien ne s'allume
                </button>
                <button
                  type="button"
                  onClick={() => onLocate(current.nodeId)}
                  className="flex items-center gap-1.5 self-start text-xs text-slate-400 hover:text-white"
                >
                  <Target className="w-3.5 h-3.5" /> Rallumer
                </button>
              </div>
            )}

            {answer === 'other' && (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-white/[0.03] border border-white/5 px-4 py-3 text-xs text-slate-300">
                  Un autre projecteur a donc le même numéro que « {current.name} ».
                  Sur chaque projecteur, réglez son numéro DMX sur celui affiché dans l'appli
                  (ici : <span className="text-white font-bold">{current.startAddress}</span>, univers {current.universe}),
                  puis rallumez pour vérifier.
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { onLocate(current.nodeId); setAnswer('ask'); }}
                    className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200">
                    Rallumer
                  </button>
                  <button type="button" onClick={next}
                    className="px-4 py-2 rounded-xl border border-white/15 text-slate-200 text-xs font-bold hover:bg-white/5">
                    Passer au suivant
                  </button>
                </div>
              </div>
            )}

            {answer === 'nothing' && (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-white/[0.03] border border-white/5 px-4 py-3 text-xs text-slate-300">
                  <p className="flex items-center gap-1.5 text-white font-bold mb-1.5"><HelpCircle className="w-3.5 h-3.5" /> À contrôler, dans l'ordre</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Le projecteur est branché au courant et en mode DMX.</li>
                    <li>Son numéro DMX est réglé sur <span className="text-white font-bold">{current.startAddress}</span>.</li>
                    <li>Le câble DMX relie bien l'interface au projecteur.</li>
                    <li>L'interface DMX est reconnue par l'appli (voir le statut en haut).</li>
                  </ol>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { onLocate(current.nodeId); setAnswer('ask'); }}
                    className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200">
                    Rallumer
                  </button>
                  <button type="button" onClick={next}
                    className="px-4 py-2 rounded-xl border border-white/15 text-slate-200 text-xs font-bold hover:bg-white/5">
                    Passer au suivant
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
