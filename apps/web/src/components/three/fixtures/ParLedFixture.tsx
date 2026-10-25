"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useDmxFixtureState, useFixtureColor } from "../useDmxFixture";
import { createBeamMaterial, getBeamGeometry, getFloorSpotTexture } from "../beamVisuals";
import { beamFloorHit, beamHalfAngle, beamLength, beamOpacity } from "../../../lib/beamGeometry";

interface ParLedFixtureProps {
  fixtureId: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  universe: number;
  startAddress: number;
  channels: { channel: number; type: string }[];
}

export default function ParLedFixture({
  position = [0, 5, 0],
  rotation = [Math.PI / 6, 0, 0],
  universe,
  startAddress,
  channels,
}: ParLedFixtureProps) {
  const state = useDmxFixtureState(universe, startAddress, channels);
  const lightRef = useRef<THREE.SpotLight>(null);
  const meshRef = useRef<THREE.Mesh>(null);

  const bodyRef = useRef<THREE.Group>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const spotGroupRef = useRef<THREE.Group>(null);
  const spotRef = useRef<THREE.Mesh>(null);

  const { color, intensity, level } = useFixtureColor(state);

  const beamMaterial = useMemo(() => createBeamMaterial(), []);
  const beamGeo = useMemo(() => getBeamGeometry(), []);
  const spotTexture = useMemo(() => getFloorSpotTexture(), []);
  useEffect(() => () => beamMaterial.dispose(), [beamMaterial]);

  // Le projecteur éclaire dans l'axe du PAR : sa cible est un enfant du support, 5 m devant.
  useEffect(() => {
    const light = lightRef.current;
    const body = bodyRef.current;
    if (!light || !body) return;
    body.add(light.target);
    light.target.position.set(0, -5, 0);
    return () => {
      body.remove(light.target);
    };
  }, []);

  // Un PAR est fixe : direction du faisceau = axe -y de son support, une fois pour toutes.
  const dir = useMemo<[number, number, number]>(() => {
    const v = new THREE.Vector3(0, -1, 0).applyEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2]));
    return [v.x, v.y, v.z];
  }, [rotation]);

  // Un PAR a un faisceau large : on part d'un demi-angle plus ouvert que celui d'une lyre.
  const halfAngle = beamHalfAngle(state.zoom, 0.18, 0.55, 0.35);

  useFrame(() => {
    const hit = beamFloorHit([position[0], position[1] - 0.3, position[2]], dir, halfAngle);
    const length = beamLength(hit, 8);
    const opacity = beamOpacity(level, 0.3);

    if (lightRef.current) {
      lightRef.current.color.copy(color);
      lightRef.current.intensity = intensity;
      lightRef.current.angle = THREE.MathUtils.lerp(lightRef.current.angle, Math.min(halfAngle * 1.2, 1.2), 0.1);
    }
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.MeshStandardMaterial;
      mat.emissive.copy(color);
      mat.emissiveIntensity = level * 2.5;
    }
    if (beamRef.current) {
      const radius = length * Math.tan(halfAngle);
      beamRef.current.scale.set(radius, length, radius);
      beamMaterial.uniforms.uColor.value.copy(color);
      beamMaterial.uniforms.uOpacity.value = opacity;
      beamRef.current.visible = opacity > 0;
    }
    if (spotGroupRef.current && spotRef.current) {
      const visible = Boolean(hit) && opacity > 0;
      spotGroupRef.current.visible = visible;
      if (hit && visible) {
        spotGroupRef.current.position.set(hit.x - position[0], 0.03 - position[1], hit.z - position[2]);
        spotGroupRef.current.rotation.y = hit.yaw;
        spotRef.current.scale.set(hit.radius, hit.radius * hit.stretch, 1);
        const mat = spotRef.current.material as THREE.MeshBasicMaterial;
        mat.color.copy(color);
        mat.opacity = Math.min(1, level * 0.9);
      }
    }
  });

  return (
    <group position={position}>
      <group ref={bodyRef} rotation={rotation}>
      {/* Fixture body */}
      <mesh castShadow>
        <cylinderGeometry args={[0.25, 0.3, 0.4, 16]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Emissive face */}
      <mesh ref={meshRef} position={[0, -0.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.22, 32]} />
        <meshStandardMaterial color="#000" emissive="#000" emissiveIntensity={0} />
      </mesh>

      {/* SpotLight */}
      <spotLight
        ref={lightRef}
        position={[0, -0.3, 0]}
        angle={0.5}
        penumbra={0.5}
        distance={20}
      />

      {/* Faisceau volumétrique : sommet sur la face du PAR, base vers le sol */}
      <group position={[0, -0.3, 0]}>
        <mesh ref={beamRef} geometry={beamGeo} material={beamMaterial} renderOrder={2} />
      </group>
      </group>

      {/* Tache de lumière au sol (repère monde, posée sur y = 0) */}
      <group ref={spotGroupRef} visible={false}>
        <mesh ref={spotRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
          <planeGeometry args={[2, 2]} />
          <meshBasicMaterial
            map={spotTexture ?? undefined}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  );
}
