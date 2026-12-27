// Allumer un projecteur depuis le Patch : bouton Allumer / Éteindre et repérage de la vérification guidée.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Node } from 'reactflow';
import useStore from '../../store/useStore';
import { dmxEngine } from '../../lib/dmxEngine';
import { subscribeDmxStore } from '../../lib/dmxLiveStore';
import { fixtureLight } from '../../lib/fixtureLightEngine';
import { lightChannelsOf, type LightChannel } from '../../lib/fixtureLight';
import type { DmxChannelDefinition, LibraryFixture, PatchedFixture } from './patchPanelData';

type Options = { nodes: Node[]; patchedFixtures: PatchedFixture[]; libraryFixtures: LibraryFixture[]; socketReady: boolean };

export function usePatchLight({ nodes, patchedFixtures, libraryFixtures, socketReady }: Options) {
  const addToast = useStore((s) => s.addToast);

  // Canaux d'un projecteur du patch : ceux du projecteur placé, sinon ceux de sa fiche enregistrée.
  // (Un projecteur ajouté depuis la bibliothèque n'a pas toujours sa liste de canaux : sans elle, seul le canal 1 était allumé.)
  const channelDefsFor = (nodeId: string): DmxChannelDefinition[] => {
    const node = nodes.find((n) => n.id === nodeId);
    const valid = (list: unknown) =>
      ((Array.isArray(list) ? list : []) as DmxChannelDefinition[]).filter((channel) => Number.isFinite(Number(channel.channel)));
    const own = valid(node?.data?.channels);
    if (own.length > 0) return own;
    const fixtureId = node?.data?.fixtureId;
    const saved = libraryFixtures.find((lf) => fixtureId !== undefined && lf.id === Number(fixtureId));
    return valid(saved?.channels);
  };

  // Canaux de lumière d'un projecteur du patch (gradateur, couleurs, blancs) : même logique que le tiroir.
  // Sans liste de canaux connue, on suppose un gradateur sur le canal 1 (ancien comportement de repli).
  const lightChannelsFor = (nodeId: string): LightChannel[] => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return [];
    const found = lightChannelsOf(channelDefsFor(nodeId), fx.universe, fx.startAddress);
    return found.length > 0 ? found : [{ universe: fx.universe, address: fx.startAddress, type: 'dimmer' }];
  };
  // Allumé = lu dans les valeurs DMX vivantes (même source que le tiroir), jamais dans un état séparé.
  const [liveTick, setLiveTick] = useState(0);
  useEffect(() => subscribeDmxStore(() => setLiveTick((n) => n + 1)), []);
  const isFixtureLit = (nodeId: string) => fixtureLight.isLit(lightChannelsFor(nodeId));
  // Un seul bouton Allumer / Éteindre, partagé avec le tiroir : allumer rend les valeurs d'avant (lib/fixtureLight).
  const toggleLight = (nodeId: string) => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return;
    const channels = lightChannelsFor(nodeId);
    if (fixtureLight.isLit(channels)) {
      fixtureLight.lightOff(channels);
      addToast({ type: 'info', message: `${fx.name} éteint` });
      return;
    }
    fixtureLight.lightOn(channels);
    addToast({
      type: socketReady ? 'info' : 'warning',
      message: `${fx.name} allumé`,
      detail: socketReady
        ? 'Il reste allumé : cliquez sur Éteindre pour le couper.'
        : "Le backend DMX n'est pas connecté : rien ne s'allumera.",
    });
  };
  // Repérage (vérification guidée) : tout à fond 3 secondes, puis les valeurs d'avant reviennent.
  // On garde la toute première valeur d'avant, même si on clique plusieurs fois.
  const pulseRestore = useRef(new Map<string, { previous: number; timer?: number }>());
  const pulseFixture = (nodeId: string) => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return;
    lightChannelsFor(nodeId).forEach(({ universe, address }) => {
      const key = `${universe}:${address}`;
      const active = pulseRestore.current.get(key);
      const previous = active ? active.previous : dmxEngine.getChannel(universe, address);
      if (active?.timer) window.clearTimeout(active.timer);
      dmxEngine.setChannel(universe, address, 255);
      const timer = window.setTimeout(() => {
        dmxEngine.setChannel(universe, address, previous);
        pulseRestore.current.delete(key);
      }, 3000);
      pulseRestore.current.set(key, { previous, timer });
    });
    addToast({
      type: socketReady ? 'info' : 'warning',
      message: `${fx.name} allumé`,
      detail: socketReady
        ? `Regardez la scène (U${fx.universe} · CH ${fx.startAddress}).`
        : "Le backend DMX n'est pas connecté : rien ne s'allumera.",
    });
  };
  // Ensemble des projecteurs allumés, recalculé à chaque changement DMX (liveTick).
  const litIds = useMemo(
    () => new Set(patchedFixtures.filter((fx) => isFixtureLit(fx.nodeId)).map((fx) => fx.nodeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patchedFixtures, liveTick, nodes, libraryFixtures],
  );

  return { channelDefsFor, isFixtureLit, toggleLight, pulseFixture, litIds };
}
