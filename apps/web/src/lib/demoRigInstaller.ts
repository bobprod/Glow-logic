// ─────────────────────────────────────────────────────────────────────────
// demoRigInstaller.ts — installe / retire le rig virtuel de démonstration dans le projet courant.
// Réseau + store : la partie pure (fixtures, scènes) est dans demoRig.ts.
// ─────────────────────────────────────────────────────────────────────────

import useStore from "../store/useStore";
import { API_BASE } from "./config";
import { buildDemoPads, buildDemoRig, demoRigLastAddress, isDemoFixtureName } from "./demoRig";

export interface DemoRigResult {
  fixtures: number;
  pads: number;
}

/** Le rig est-il déjà dans le projet ? (au moins une fixture « [Démo] » dans le patch ou le plan) */
export function hasDemoRig(): boolean {
  const { fixtures, nodes } = useStore.getState();
  return (
    fixtures.some((fixture) => isDemoFixtureName(fixture.name)) ||
    nodes.some((node) => isDemoFixtureName(node.data?.fixtureName ?? node.data?.label))
  );
}

export async function installDemoRig(): Promise<DemoRigResult> {
  const rig = buildDemoRig();
  const state = useStore.getState();

  // Le rig occupe 301-482 : on refuse si le patch du projet y a déjà des fixtures.
  const first = rig[0].startAddress;
  const last = demoRigLastAddress(rig);
  const collides = state.fixtures.some((fixture) => {
    const start = Number(fixture.startAddress || fixture.start_address || 1);
    const end = start + Math.max(1, Number(fixture.total_channels || fixture.totalChannels || 1)) - 1;
    return Number(fixture.universe || 1) === 1 && start <= last && end >= first;
  });
  if (collides) throw new Error("demo_rig_address_collision");

  let created = 0;
  for (const spec of rig) {
    const response = await fetch(`${API_BASE}/api/fixtures`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: spec.name,
        manufacturer: "Glow Logic",
        channels: spec.channels,
        notes: "Rig de démonstration (simulateur 3D)",
        startAddress: spec.startAddress,
        modes: [{ name: spec.modeName, channels: spec.channels.map((channel) => channel.type) }],
        gridPosition: spec.gridPosition,
        category: spec.category,
      }),
    });
    if (!response.ok) throw new Error("demo_rig_fixture_create_failed");
    const saved = await response.json();
    const fixtureId = Number(saved.id);

    useStore.getState().addNode({
      id: `fixture-${fixtureId}`,
      type: "fixtureNode",
      position: { x: 120 + (created % 8) * 120, y: 120 + Math.floor(created / 8) * 110 },
      data: {
        label: spec.name,
        fixtureName: spec.name,
        fixtureId,
        totalChannels: spec.channels.length,
        startAddress: spec.startAddress,
        universe: spec.universe,
        channels: spec.channels,
        modes: [{ name: spec.modeName, channels: spec.channels.map((channel) => channel.type) }],
        gridPosition: spec.gridPosition,
      },
    });
    created++;
  }

  const stamp = Date.now();
  const pads = buildDemoPads(rig);
  pads.forEach((pad, index) => {
    useStore.getState().addSmartPad({
      id: stamp + index,
      name: pad.name,
      color: pad.color,
      textColor: pad.textColor,
      iconName: pad.iconName,
      qlcPage: 1,
      qlcWidget: 300 + index,
      dmxValues: pad.dmxValues,
      midiNote: -1,
      midiChannel: 1,
      gridCol: 0,
      gridRow: 0,
      gridW: 1,
      gridH: 1,
    });
  });

  await useStore.getState().fetchFixtures();
  return { fixtures: created, pads: pads.length };
}

export async function removeDemoRig(): Promise<DemoRigResult> {
  // Relire d'abord la liste du serveur : le plan local peut être en retard (rechargement, projet
  // rechargé depuis le serveur) et des fixtures « [Démo] » orphelines resteraient dans la base.
  await useStore.getState().fetchFixtures();
  const state = useStore.getState();

  const fixtureIds = new Set<number>();
  state.fixtures.forEach((fixture) => {
    if (isDemoFixtureName(fixture.name)) fixtureIds.add(Number(fixture.fixtureId ?? fixture.id));
  });
  const demoNodes = state.nodes.filter((node) => isDemoFixtureName(node.data?.fixtureName ?? node.data?.label));
  demoNodes.forEach((node) => {
    const id = Number(node.data?.fixtureId);
    if (Number.isFinite(id)) fixtureIds.add(id);
  });

  for (const id of fixtureIds) {
    await fetch(`${API_BASE}/api/fixtures/${id}`, { method: "DELETE" }).catch(() => undefined);
  }
  if (demoNodes.length > 0) {
    state.onNodesChange(demoNodes.map((node) => ({ type: "remove" as const, id: node.id })));
  }

  const demoPads = useStore.getState().smartPads.filter((pad) => isDemoFixtureName(pad.name));
  demoPads.forEach((pad) => useStore.getState().deleteSmartPad(pad.id));

  await useStore.getState().fetchFixtures();
  return { fixtures: fixtureIds.size, pads: demoPads.length };
}
