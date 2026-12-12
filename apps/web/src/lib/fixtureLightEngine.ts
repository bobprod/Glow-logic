// fixtureLightEngine.ts — l'instance partagée d'Allumer / Éteindre, branchée sur le vrai moteur DMX.
// Une seule instance pour toute l'application : la carte du Patch, le tiroir et l'inspecteur
// partagent ainsi la même mémoire des valeurs d'avant extinction.
import { dmxEngine } from "./dmxEngine";
import { createFixtureLight } from "./fixtureLight";

export const fixtureLight = createFixtureLight({
  get: (universe, address) => dmxEngine.getChannel(universe, address),
  set: (universe, address, value) => dmxEngine.setChannel(universe, address, value, { source: "manual" }),
});
