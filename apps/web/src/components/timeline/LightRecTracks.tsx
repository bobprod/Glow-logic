// ─────────────────────────────────────────────────────────────────────────
// LightRecTracks — lignes « Light REC » de la timeline lumière.
// Une piste par projecteur ou groupe, un sélecteur de mode (Manuel / IA / Rec),
// des clips « REC n » et un menu contextuel. La logique est dans lib/lightRec.ts.
// Les lignes gardent la même largeur d'étiquette (w-20) que les pistes existantes,
// pour que msToPct et la tête de lecture restent alignés.
// ─────────────────────────────────────────────────────────────────────────

import React, { useEffect, useState } from 'react';
import useStore from '../../store/useStore';
import { setLightRecPreview, useLightRecPreview } from './useLightRecPlayback';
import {
  LIGHT_REC_COLOR_PRESETS,
  LIGHT_REC_FADE_PRESETS_MS,
  LIGHT_REC_INTENSITY_PRESETS,
  LIGHT_REC_MODES,
  assignLightRecLanes,
  copyLightRecClip,
  createLightRecTrack,
  nextLightRecName,
  splitLightRecClip,
  type LightRecClip,
  type LightRecMode,
  type LightRecTrack,
} from '../../lib/lightRec';

type SubMenu = 'intensity' | 'color' | 'fadeIn' | 'fadeOut' | 'copy' | null;

interface Props {
  msToPct: (ms: number) => number;
  playheadMs: number;
}

interface MenuState {
  clipId: string;
  x: number;
  y: number;
}

const newTrackId = () => `lrt-${Date.now().toString(36)}`;
const newClipId = () => `lr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export default function LightRecTracks({ msToPct, playheadMs }: Props) {
  const lightRecTracks = useStore((s) => s.lightRecTracks);
  const lightRecClips = useStore((s) => s.lightRecClips);
  const fixtures = useStore((s) => s.fixtures) as unknown as Array<{ id: number | string; name?: string }>;
  const dmxGroups = useStore((s) => s.dmxGroups);
  const addLightRecTrack = useStore((s) => s.addLightRecTrack);
  const removeLightRecTrack = useStore((s) => s.removeLightRecTrack);
  const setLightRecTrackMode = useStore((s) => s.setLightRecTrackMode);
  const addLightRecClip = useStore((s) => s.addLightRecClip);
  const updateLightRecClip = useStore((s) => s.updateLightRecClip);
  const deleteLightRecClips = useStore((s) => s.deleteLightRecClips);

  const [targetChoice, setTargetChoice] = useState('');
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [subMenu, setSubMenu] = useState<SubMenu>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const preview = useLightRecPreview();

  // Fermeture du menu au clic extérieur ou Échap.
  useEffect(() => {
    if (!menu) return;
    const close = () => {
      setMenu(null);
      setSubMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const lanes = assignLightRecLanes(lightRecClips);
  const laneCountOf = (trackId: string) => {
    let max = 0;
    for (const clip of lightRecClips) {
      if (clip.trackId === trackId) max = Math.max(max, (lanes.get(clip.id) ?? 0) + 1);
    }
    return Math.max(1, max);
  };

  const targetLabel = (track: LightRecTrack) => {
    if (track.targetKind === 'group') {
      return dmxGroups.find((g) => g.id === track.targetId)?.name ?? track.label;
    }
    return fixtures.find((f) => String(f.id) === track.targetId)?.name ?? track.label;
  };

  const addTrack = () => {
    const [kind, ...rest] = targetChoice.split(':');
    const targetId = rest.join(':');
    if (!kind || !targetId) return;
    const targetKind = kind === 'group' ? 'group' : 'fixture';
    if (lightRecTracks.some((t) => t.targetKind === targetKind && t.targetId === targetId)) return;
    const label = targetKind === 'group'
      ? dmxGroups.find((g) => g.id === targetId)?.name ?? targetId
      : fixtures.find((f) => String(f.id) === targetId)?.name ?? targetId;
    addLightRecTrack(createLightRecTrack({ id: newTrackId(), targetKind, targetId, label }));
    setTargetChoice('');
  };

  const openMenu = (e: React.MouseEvent, clip: LightRecClip) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedClipId(clip.id);
    setSubMenu(null);
    setMenu({ clipId: clip.id, x: e.clientX, y: e.clientY });
  };

  const menuClip = menu ? lightRecClips.find((c) => c.id === menu.clipId) ?? null : null;

  const doSplit = (clip: LightRecClip) => {
    const names = lightRecClips.map((c) => c.name);
    const rightName = nextLightRecName(names);
    const parts = splitLightRecClip(clip, playheadMs, clip.name, rightName, newClipId());
    if (!parts) return;
    const [left, right] = parts;
    updateLightRecClip(clip.id, { durationMs: left.durationMs, fadeOutMs: 0, frames: left.frames });
    addLightRecClip(right);
  };

  const doCopy = (clip: LightRecClip, targetTrackId: string) => {
    addLightRecClip(copyLightRecClip(clip, targetTrackId, newClipId()));
  };

  const closeMenu = () => {
    setMenu(null);
    setSubMenu(null);
  };

  const optionButton = (active: boolean, label: string, onClick: () => void, key: string) => (
    <button
      key={key}
      onClick={onClick}
      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${active ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="light-rec-tracks border-t border-[#262c36]">
      {/* Barre d'ajout de piste */}
      <div className="flex items-center gap-2 h-7 px-2 bg-[#14161c] border-b border-[#262c36]">
        <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Light REC</span>
        <button
          onClick={() => setLightRecPreview(!preview)}
          aria-pressed={preview}
          title="Envoie les pistes IA au déplacement du curseur, sans lecture. S'arrête dès que la lecture démarre."
          className={`h-5 px-2 rounded border text-[10px] font-bold ${preview ? 'bg-amber-500/25 border-amber-400/50 text-amber-200' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'}`}
        >
          {preview ? 'Aperçu actif' : 'Aperçu'}
        </button>
        <select
          value={targetChoice}
          onChange={(e) => setTargetChoice(e.target.value)}
          className="h-5 max-w-[220px] rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
          aria-label="Projecteur ou groupe à ajouter"
        >
          <option value="">Choisir un projecteur ou un groupe…</option>
          {dmxGroups.length > 0 && (
            <optgroup label="Groupes">
              {dmxGroups.map((g) => (
                <option key={`group:${g.id}`} value={`group:${g.id}`}>{g.name}</option>
              ))}
            </optgroup>
          )}
          {fixtures.length > 0 && (
            <optgroup label="Projecteurs">
              {fixtures.map((f) => (
                <option key={`fixture:${f.id}`} value={`fixture:${f.id}`}>{f.name ?? `Projecteur ${f.id}`}</option>
              ))}
            </optgroup>
          )}
        </select>
        <button
          onClick={addTrack}
          disabled={!targetChoice}
          className="h-5 px-2 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold disabled:opacity-40"
        >
          + Piste
        </button>
      </div>

      {lightRecTracks.map((track) => {
        const laneCount = laneCountOf(track.id);
        const trackClips = lightRecClips.filter((c) => c.trackId === track.id);
        return (
          <div key={track.id} className="light-rec-lane flex border-b border-[#262c36] overflow-hidden" style={{ height: laneCount > 1 ? 52 : 40 }}>
            {/* Étiquette + sélecteur de mode (même largeur que les autres pistes) */}
            <div className="w-20 flex-shrink-0 border-r border-[#262c36] flex flex-col justify-center px-1 gap-0.5">
              <div className="flex items-center justify-between gap-0.5">
                <span className="text-[10px] text-slate-400 font-bold truncate" title={targetLabel(track)}>{targetLabel(track)}</span>
                <button
                  onClick={() => removeLightRecTrack(track.id)}
                  title="Supprimer la piste et ses clips"
                  className="text-slate-500 hover:text-red-400 text-[10px] leading-none"
                >
                  ×
                </button>
              </div>
              <select
                value={track.mode}
                onChange={(e) => setLightRecTrackMode(track.id, e.target.value as LightRecMode)}
                title={LIGHT_REC_MODES.find((m) => m.id === track.mode)?.hint}
                className="h-4 rounded bg-slate-900 border border-slate-700 text-[9px] text-slate-200 px-0.5"
                aria-label={`Mode de la piste ${targetLabel(track)}`}
              >
                {LIGHT_REC_MODES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>

            {/* Zone des clips */}
            <div className="flex-1 relative">
              {trackClips.map((clip) => {
                const left = msToPct(clip.startMs);
                const right = msToPct(clip.startMs + clip.durationMs);
                const width = right - left;
                if (right < 0 || left > 100) return null;
                const lane = lanes.get(clip.id) ?? 0;
                const isSelected = selectedClipId === clip.id;
                return (
                  <div
                    key={clip.id}
                    onClick={(e) => { e.stopPropagation(); setSelectedClipId(clip.id); }}
                    onContextMenu={(e) => openMenu(e, clip)}
                    title={`${clip.name} — clic droit pour les options`}
                    className={`absolute rounded px-1 text-[10px] font-bold truncate select-none border cursor-pointer ${clip.enabled ? 'bg-cyan-500/35 border-cyan-400/50 text-cyan-50' : 'bg-slate-700/40 border-slate-600 text-slate-500 line-through'} ${isSelected ? 'ring-1 ring-white/70' : ''}`}
                    style={{
                      left: `${Math.max(0, left)}%`,
                      width: `${Math.min(width, 100 - Math.max(0, left))}%`,
                      top: laneCount > 1 ? `${lane * 50 + 1}%` : 2,
                      height: laneCount > 1 ? 'calc(50% - 2px)' : 'calc(100% - 4px)',
                    }}
                  >
                    {clip.name}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Menu contextuel du clip */}
      {menu && menuClip && (
        <div
          className="fixed z-50 w-48 rounded-lg border border-[#2e3440] bg-[#161920] shadow-xl p-1 text-[11px] text-slate-200"
          style={{ left: menu.x, top: menu.y }}
          onMouseDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="px-2 py-1 text-[10px] text-slate-500 font-bold truncate">{menuClip.name}</div>

          {([
            ['intensity', 'Intensité'],
            ['color', 'Couleur'],
            ['fadeIn', 'Fondu entrée'],
            ['fadeOut', 'Fondu sortie'],
            ['copy', 'Copier vers'],
          ] as Array<[Exclude<SubMenu, null>, string]>).map(([id, label]) => (
            <div key={id}>
              <button
                onClick={() => setSubMenu(subMenu === id ? null : id)}
                className="w-full text-left px-2 py-1 rounded hover:bg-white/10 flex justify-between"
              >
                <span>{label}</span>
                <span className="text-slate-500">{subMenu === id ? '▾' : '▸'}</span>
              </button>
              {subMenu === id && (
                <div className="flex flex-wrap gap-1 px-2 pb-1">
                  {id === 'intensity' && LIGHT_REC_INTENSITY_PRESETS.map((v) =>
                    optionButton(Math.abs(menuClip.intensity - v) < 0.001, `${Math.round(v * 100)} %`,
                      () => updateLightRecClip(menuClip.id, { intensity: v }), `i${v}`))}
                  {id === 'color' && LIGHT_REC_COLOR_PRESETS.map((c) =>
                    optionButton(menuClip.color === c.hex, c.label,
                      () => updateLightRecClip(menuClip.id, { color: c.hex }), `c${c.label}`))}
                  {id === 'fadeIn' && LIGHT_REC_FADE_PRESETS_MS.map((f) =>
                    optionButton(menuClip.fadeInMs === f.ms, f.label,
                      () => updateLightRecClip(menuClip.id, { fadeInMs: f.ms }), `fi${f.ms}`))}
                  {id === 'fadeOut' && LIGHT_REC_FADE_PRESETS_MS.map((f) =>
                    optionButton(menuClip.fadeOutMs === f.ms, f.label,
                      () => updateLightRecClip(menuClip.id, { fadeOutMs: f.ms }), `fo${f.ms}`))}
                  {id === 'copy' && lightRecTracks.filter((t) => t.id !== menuClip.trackId).length === 0 && (
                    <span className="text-[10px] text-slate-500">Aucune autre piste.</span>
                  )}
                  {id === 'copy' && lightRecTracks.filter((t) => t.id !== menuClip.trackId).map((t) =>
                    optionButton(false, targetLabel(t), () => { doCopy(menuClip, t.id); closeMenu(); }, `cp${t.id}`))}
                </div>
              )}
            </div>
          ))}

          <button
            onClick={() => { doSplit(menuClip); closeMenu(); }}
            disabled={!(playheadMs > menuClip.startMs && playheadMs < menuClip.startMs + menuClip.durationMs)}
            className="w-full text-left px-2 py-1 rounded hover:bg-white/10 disabled:opacity-40"
            title="Coupe le clip à la position de la tête de lecture"
          >
            Couper au curseur
          </button>
          <button
            onClick={() => { updateLightRecClip(menuClip.id, { enabled: !menuClip.enabled }); closeMenu(); }}
            className="w-full text-left px-2 py-1 rounded hover:bg-white/10"
          >
            Basculer ({menuClip.enabled ? 'désactiver' : 'activer'})
          </button>
          <button
            onClick={() => { deleteLightRecClips([menuClip.id]); setSelectedClipId(null); closeMenu(); }}
            className="w-full text-left px-2 py-1 rounded hover:bg-red-500/20 text-red-300"
          >
            Supprimer
          </button>
        </div>
      )}
    </div>
  );
}
