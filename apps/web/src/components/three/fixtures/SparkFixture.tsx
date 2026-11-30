"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getDmxChannel } from "../DmxSyncController";

interface SparkFixtureProps {
  fixtureId: string;
  position?: [number, number, number];
  universe: number;
  startAddress: number;
  channels: { channel: number; type: string }[];
}

const PARTICLES = 280;
const GRAVITY = 7.5;
/** En dessous de cette valeur DMX la machine est à l'arrêt (zone de sécurité du canal). */
const ON_THRESHOLD = 20;

// Machine à étincelles froides (1 canal) : une fontaine de particules dorées dont le débit et la
// hauteur suivent la valeur DMX. Simulation visuelle uniquement — rien n'est envoyé au matériel.
export default function SparkFixture({ position = [0, 0, 0], universe, startAddress, channels }: SparkFixtureProps) {
  const firstChannel = channels[0]?.channel ?? 1;
  const geometryRef = useRef<THREE.BufferGeometry>(null);
  const emitCarry = useRef(0);

  const buffers = useMemo(
    () => ({
      positions: new Float32Array(PARTICLES * 3),
      colors: new Float32Array(PARTICLES * 3),
      velocities: new Float32Array(PARTICLES * 3),
      life: new Float32Array(PARTICLES),
      maxLife: new Float32Array(PARTICLES),
    }),
    [],
  );

  useEffect(() => {
    // Toutes les particules démarrent mortes (hors champ), pas de gerbe fantôme au chargement.
    buffers.life.fill(0);
    buffers.positions.fill(-1000);
  }, [buffers]);

  useFrame((_, delta) => {
    const geometry = geometryRef.current;
    if (!geometry) return;
    const dt = Math.min(delta, 0.05);
    const value = getDmxChannel(universe, startAddress + firstChannel - 1);
    const level = value < ON_THRESHOLD ? 0 : Math.min(1, value / 255);

    emitCarry.current += level * 230 * dt;
    const { positions, colors, velocities, life, maxLife } = buffers;

    for (let i = 0; i < PARTICLES; i++) {
      const p = i * 3;
      if (life[i] <= 0) {
        if (emitCarry.current >= 1) {
          emitCarry.current -= 1;
          positions[p] = (Math.random() - 0.5) * 0.08;
          positions[p + 1] = 0.35;
          positions[p + 2] = (Math.random() - 0.5) * 0.08;
          velocities[p] = (Math.random() - 0.5) * 1.1;
          velocities[p + 1] = (3.6 + Math.random() * 3.6) * (0.55 + 0.45 * level);
          velocities[p + 2] = (Math.random() - 0.5) * 1.1;
          maxLife[i] = 0.8 + Math.random() * 0.9;
          life[i] = maxLife[i];
        } else {
          positions[p + 1] = -1000; // particule morte : hors champ
          colors[p] = colors[p + 1] = colors[p + 2] = 0;
          continue;
        }
      }
      life[i] -= dt;
      velocities[p + 1] -= GRAVITY * dt;
      positions[p] += velocities[p] * dt;
      positions[p + 1] += velocities[p + 1] * dt;
      positions[p + 2] += velocities[p + 2] * dt;
      const fade = Math.max(0, life[i] / maxLife[i]);
      // Blanc chaud au départ, doré en fin de vie : en additif, noir = invisible.
      colors[p] = fade;
      colors[p + 1] = 0.55 + 0.4 * fade;
      colors[p + 1] *= fade;
      colors[p + 2] = 0.2 * fade * fade;
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.1, 0.13, 0.34, 16]} />
        <meshStandardMaterial color="#374151" metalness={0.6} roughness={0.4} />
      </mesh>
      <points frustumCulled={false}>
        <bufferGeometry ref={geometryRef}>
          <bufferAttribute attach="attributes-position" args={[buffers.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[buffers.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.14}
          sizeAttenuation
          vertexColors
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
