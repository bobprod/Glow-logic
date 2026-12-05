"use client";

import { useMemo, useState, useEffect } from "react";
import * as THREE from "three";
import { subscribeDmxStore, getDmxChannel } from "./DmxSyncController";
import { fixtureOutput, type FixtureValues } from "../../lib/fixtureOutput";

export interface DmxFixtureState {
  dimmer?: number;
  red?: number;
  green?: number;
  blue?: number;
  white?: number;
  amber?: number;
  pan?: number;
  tilt?: number;
  strobe?: number;
  zoom?: number;
  color_wheel?: number;
  gobo?: number;
  prism?: number;
}

export function useDmxFixtureState(
  universe: number,
  startAddress: number,
  channels: { channel: number; type: string }[]
): DmxFixtureState {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const unsubscribe = subscribeDmxStore(() => forceUpdate((n) => n + 1));
    return unsubscribe;
  }, []);

  return useMemo(() => {
    const state: DmxFixtureState = {};
    channels.forEach((ch) => {
      const absChannel = startAddress + ch.channel - 1;
      const value = getDmxChannel(universe, absChannel);
      switch (ch.type) {
        case "dimmer":
        case "intensity":
          state.dimmer = value;
          break;
        case "red":
          state.red = value;
          break;
        case "green":
          state.green = value;
          break;
        case "blue":
          state.blue = value;
          break;
        case "white":
          state.white = value;
          break;
        case "amber":
          state.amber = value;
          break;
        case "pan":
          state.pan = value;
          break;
        case "tilt":
          state.tilt = value;
          break;
        case "strobe":
          state.strobe = value;
          break;
        case "zoom":
          state.zoom = value;
          break;
        case "color_wheel":
        case "color":
          state.color_wheel = value;
          break;
        case "gobo":
          state.gobo = value;
          break;
        case "prism":
          state.prism = value;
          break;
      }
    });
    return state;
  }, [universe, startAddress, channels]);
}

// Shared helper: DMX 0-255 → couleur + intensité (calcul pur dans lib/fixtureOutput, partagé avec le plan 2D)
export function useFixtureColor(state: DmxFixtureState): {
  color: THREE.Color;
  intensity: number;
  /** Niveau lumineux 0..1 (dimmer × couleur la plus forte) : sert à l'opacité des faisceaux. */
  level: number;
} {
  return useMemo(() => {
    const out = fixtureOutput(state);
    return { color: new THREE.Color(out.r, out.g, out.b), intensity: out.intensity, level: out.level };
  }, [state.red, state.green, state.blue, state.white, state.amber, state.dimmer, state.color_wheel]); // eslint-disable-line react-hooks/exhaustive-deps
}
