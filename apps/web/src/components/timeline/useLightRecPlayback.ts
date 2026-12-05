// ─────────────────────────────────────────────────────────────────────────
// useLightRecPlayback — branche les pistes Light REC sur le moteur DMX.
//   • Mode IA : pendant la lecture, à chaque image, pousse les valeurs échantillonnées vers
//     dmxEngine (source 'timeline'). À l'arrêt, rien n'est envoyé, sauf si l'aperçu est actif :
//     le bouton « Aperçu » envoie alors les valeurs au déplacement du curseur, et s'arrête
//     dès que la lecture démarre. Les canaux écrits par la piste et qui ne le sont plus sont remis à 0.
//   • Mode Rec (pendant la lecture) : lit les valeurs DMX vivantes (dmxLiveStore) de la cible,
//     capture les changements dans un tampon local, puis crée un clip REC à l'arrêt.
//     Le tampon n'écrit pas dans le store à chaque image : une seule écriture par clip.
// Aucune trame réelle n'est envoyée par les tests : ce hook n'est pas testé sous node.
// ─────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useSyncExternalStore } from 'react';
import useStore from '../../store/useStore';
import { dmxEngine } from '../../lib/dmxEngine';
import { getDmxChannel } from '../../lib/dmxLiveStore';
import {
  channelsForLightRecTarget,
  finishLightRecCapture,
  nextLightRecName,
  pushLightRecSample,
  sampleLightRecTrack,
  startLightRecCapture,
  type LightRecCapture,
  type LightRecColorRole,
  type LightRecFixtureRef,
  type LightRecWrite,
} from '../../lib/lightRec';

interface RawFixture extends LightRecFixtureRef {
  name?: string;
  channels?: Array<{ channel?: number; type?: string }>;
}

const roleCache = new WeakMap<object, Map<string, LightRecColorRole>>();

/** Canaux rouge/vert/bleu du patch (clé « univers:canal »), mis en cache par tableau de projecteurs. */
function colorRolesOf(fixtures: RawFixture[]): Map<string, LightRecColorRole> {
  const cached = roleCache.get(fixtures);
  if (cached) return cached;
  const roles = new Map<string, LightRecColorRole>();
  for (const fixture of fixtures) {
    for (const ch of fixture.channels ?? []) {
      const type = String(ch.type ?? '');
      if (type !== 'red' && type !== 'green' && type !== 'blue') continue;
      const absolute = fixture.startAddress + Number(ch.channel ?? 1) - 1;
      roles.set(`${fixture.universe}:${absolute}`, type);
    }
  }
  roleCache.set(fixtures, roles);
  return roles;
}

const keyOf = (w: { universe: number; channel: number }) => `${w.universe}:${w.channel}`;

let idCounter = 0;
const newClipId = () => {
  idCounter += 1;
  return `lr-${Date.now().toString(36)}-${idCounter}`;
};

// Aperçu (hors lecture) : état partagé entre le bouton et le hook, sans passer par le store.
let previewOn = false;
const previewListeners = new Set<() => void>();
const subscribePreview = (listener: () => void) => {
  previewListeners.add(listener);
  return () => {
    previewListeners.delete(listener);
  };
};
const getPreview = () => previewOn;
// Valeur du rendu serveur : l'aperçu est toujours coupé au premier rendu.
const getServerPreview = () => false;

/** Active ou coupe l'aperçu : valeurs de la timeline envoyées au déplacement du curseur, à l'arrêt. */
export function setLightRecPreview(on: boolean): void {
  if (previewOn === on) return;
  previewOn = on;
  previewListeners.forEach((listener) => listener());
}

/** Lit l'état de l'aperçu (pour le bouton). */
export function useLightRecPreview(): boolean {
  return useSyncExternalStore(subscribePreview, getPreview, getServerPreview);
}

export function useLightRecPlayback(elapsed: number, isPlaying: boolean): void {
  // Dernières valeurs envoyées par piste (mode IA) : sert à ne pas renvoyer les mêmes valeurs
  // et à relâcher les canaux qui ne sont plus pilotés.
  const sentRef = useRef<Map<string, Map<string, LightRecWrite>>>(new Map());
  // Captures en cours (mode Rec), une par piste.
  const captureRef = useRef<Map<string, LightRecCapture>>(new Map());
  const preview = useSyncExternalStore(subscribePreview, getPreview, getServerPreview);
  const wasPreview = useRef(false);

  // Le démarrage de la lecture coupe l'aperçu. Quand l'aperçu s'arrête à l'arrêt, les canaux
  // envoyés repassent à 0 (sinon ils resteraient figés sur la dernière position).
  // Déclaré avant l'effet principal : il doit s'exécuter en premier.
  useEffect(() => {
    if (isPlaying && getPreview()) setLightRecPreview(false);
    if (wasPreview.current && !preview && !isPlaying) {
      for (const map of sentRef.current.values()) {
        for (const w of map.values()) dmxEngine.setChannel(w.universe, w.channel, 0, { source: 'timeline' });
      }
      sentRef.current.clear();
    }
    wasPreview.current = preview;
  }, [preview, isPlaying]);

  useEffect(() => {
    const st = useStore.getState();
    const tracks = st.lightRecTracks;
    const clips = st.lightRecClips;
    const fixtures = st.fixtures as unknown as RawFixture[];
    const groups = st.dmxGroups;
    const roles = colorRolesOf(Array.isArray(fixtures) ? fixtures : []);
    const resolveRole = (universe: number, channel: number) => roles.get(`${universe}:${channel}`) ?? null;

    // 1. Mode IA : rejouer les clips de la piste à la position du curseur (lecture, ou aperçu).
    const aiLive = isPlaying || preview;
    for (const track of tracks) {
      if (track.mode !== 'ai' || !aiLive) {
        sentRef.current.delete(track.id);
        continue;
      }
      const writes = sampleLightRecTrack(clips, track.id, elapsed, resolveRole);
      const previous = sentRef.current.get(track.id) ?? new Map<string, LightRecWrite>();
      const next = new Map<string, LightRecWrite>();
      for (const w of writes) {
        const key = keyOf(w);
        next.set(key, w);
        if (previous.get(key)?.value !== w.value) {
          dmxEngine.setChannel(w.universe, w.channel, w.value, { source: 'timeline' });
        }
      }
      for (const [key, w] of previous) {
        if (!next.has(key)) dmxEngine.setChannel(w.universe, w.channel, 0, { source: 'timeline' });
      }
      sentRef.current.set(track.id, next);
    }

    // 2. Mode Rec : capturer les valeurs vivantes pendant la lecture.
    const finalize = (trackId: string) => {
      const capture = captureRef.current.get(trackId);
      captureRef.current.delete(trackId);
      if (!capture) return;
      const names = useStore.getState().lightRecClips.map((c) => c.name);
      const clip = finishLightRecCapture(capture, elapsed, newClipId(), nextLightRecName(names));
      if (clip) useStore.getState().addLightRecClip(clip);
    };

    for (const track of tracks) {
      const capture = captureRef.current.get(track.id);
      if (track.mode !== 'rec' || !isPlaying) {
        if (capture) finalize(track.id);
        continue;
      }
      // Retour arrière pendant l'enregistrement : on termine ce clip et on repart.
      if (capture && elapsed < capture.startMs) finalize(track.id);

      const active = captureRef.current.get(track.id) ?? startLightRecCapture(track.id, elapsed);
      captureRef.current.set(track.id, active);
      const channels = channelsForLightRecTarget(track.targetKind, track.targetId, fixtures ?? [], groups);
      const writes = channels.map((c) => ({ universe: c.universe, channel: c.channel, value: getDmxChannel(c.universe, c.channel) }));
      pushLightRecSample(active, elapsed, writes);
    }
  }, [elapsed, isPlaying, preview]);
}
