'use client';

// Fenêtre « Bibliothèque » globale : accessible depuis le menu ⋯ de n'importe quel écran,
// sans quitter ce qu'on est en train de faire (elle n'est plus un onglet du Patch).
import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { SmartLibraryPanel } from '../smart/SmartSidebar';

type Props = { buildMode: boolean; onClose: () => void };

export default function GlobalLibraryWindow({ buildMode, onClose }: Props) {
  if (typeof document === 'undefined') return null;
  // Portail : la barre du haut a un flou d'arrière-plan qui piégerait un élément « fixed » à l'intérieur d'elle.
  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bibliothèque"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0c10]">
        <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-5 py-3">
          <h2 className="text-sm font-bold text-white">Bibliothèque</h2>
          <button type="button" onClick={onClose} aria-label="Fermer la bibliothèque" className="text-slate-500 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <SmartLibraryPanel buildMode={buildMode} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
