"use client";
import React, { useEffect, useRef } from "react";
import { getDmxChannel, subscribeDmxStore } from "../three/DmxSyncController";
import { collectFixtureValues, fixtureOutput } from "../../lib/fixtureOutput";
import type { PatchedFixture } from "../../types/dmx";

/**
 * LiveFixtureLight — montre sur le plan de feu la lumière RÉELLEMENT émise (valeurs DMX).
 *
 * Même source que la vue 3D (`dmxChannelStore` + `fixtureOutput`). Aucun re-rendu React :
 * un abonnement au store marque « sale », et une seule mise à jour du DOM par image
 * (requestAnimationFrame) applique la couleur et l'intensité aux deux éléments.
 * À placer dans un parent `relative` (le bouton rond du projecteur).
 */
export default function LiveFixtureLight({ fixture, muted }: { fixture: PatchedFixture; muted?: boolean }) {
  const discRef = useRef<HTMLSpanElement>(null);
  const beamRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const universe = Number(fixture.universe || 1);
    const start = Number(fixture.startAddress || fixture.start_address || 1);
    let frame = 0;
    let strobePhase = false;

    const paint = () => {
      frame = 0;
      const values = collectFixtureValues(universe, start, fixture.channels ?? [], getDmxChannel);
      const out = fixtureOutput(values);
      const disc = discRef.current;
      const beam = beamRef.current;
      if (!disc || !beam) return;
      const lit = out.lit && !muted;
      disc.style.background = lit ? out.css : "transparent";
      disc.style.opacity = lit ? String(0.35 + out.level * 0.65) : "0";
      disc.style.boxShadow = lit ? `0 0 ${6 + out.level * 18}px ${out.css}` : "none";
      beam.style.background = `linear-gradient(to bottom, ${out.css}, transparent)`;
      beam.style.opacity = lit ? String(Math.min(0.75, out.level * 0.75)) : "0";
      // Stroboscope : léger clignotement visuel (la vraie cadence est dans le matériel).
      if (lit && out.strobing) {
        strobePhase = !strobePhase;
        disc.style.opacity = strobePhase ? "1" : "0.15";
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const unsubscribe = subscribeDmxStore(schedule);
    schedule();
    return () => {
      unsubscribe();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [fixture, muted]);

  return (
    <>
      <span
        ref={beamRef}
        className="pointer-events-none absolute left-1/2 top-9 h-16 w-7 -translate-x-1/2 rounded-b-full opacity-0 blur-sm"
        aria-hidden
      />
      <span ref={discRef} className="pointer-events-none absolute inset-1 rounded-full opacity-0" aria-hidden />
    </>
  );
}
