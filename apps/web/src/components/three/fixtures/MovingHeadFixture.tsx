"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useDmxFixtureState, useFixtureColor } from "../useDmxFixture";
import GoboProjector from "../GoboProjector";
import { createBeamMaterial, getBeamGeometry, getFloorSpotTexture } from "../beamVisuals";
import { beamFloorHit, beamHalfAngle, beamLength, beamOpacity, headDirection } from "../../../lib/beamGeometry";

interface MovingHeadFixtureProps {
  fixtureId: string;
  position?: [number, number, number];
  universe: number;
  startAddress: number;
  channels: { channel: number; type: string }[];
}

// Une lyre accrochée en hauteur (truss) pointe vers le bas à tilt 0 ; posée au sol, vers le haut.
const HANGING_MIN_HEIGHT = 2.5;
const FALLBACK_BEAM_LENGTH = 14;

export default function MovingHeadFixture({
  position = [0, 5, 0],
  universe,
  startAddress,
  channels,
}: MovingHeadFixtureProps) {
  const state = useDmxFixtureState(universe, startAddress, channels);
  const headRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.SpotLight>(null);
  const faceRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const spotGroupRef = useRef<THREE.Group>(null);
  const spotRef = useRef<THREE.Mesh>(null);

  const { color, intensity, level } = useFixtureColor(state);
  const hanging = position[1] >= HANGING_MIN_HEIGHT;
  const side: 1 | -1 = hanging ? -1 : 1;
  const pivotY = hanging ? -0.35 : 0.5; // hauteur de la tête par rapport au support

  const beamMaterial = useMemo(() => createBeamMaterial(), []);
  const beamGeo = useMemo(() => getBeamGeometry(), []);
  const spotTexture = useMemo(() => getFloorSpotTexture(), []);
  useEffect(() => () => beamMaterial.dispose(), [beamMaterial]);

  // Pan DMX 0-255 → ±270°, tilt → ±135° (127 ≈ centre).
  const panRad = (((state.pan ?? 127) / 255) * 540 - 270) * (Math.PI / 180);
  const tiltRad = (((state.tilt ?? 127) / 255) * 270 - 135) * (Math.PI / 180);
  const halfAngle = beamHalfAngle(state.zoom);

  // Le projecteur doit suivre la tête : sa cible est un enfant de la tête, devant elle.
  useEffect(() => {
    const light = lightRef.current;
    const head = headRef.current;
    if (!light || !head) return;
    head.rotation.order = "YXZ";
    head.add(light.target);
    light.target.position.set(0, side * 5, 0);
    return () => {
      head.remove(light.target);
    };
  }, [side]);

  // Gobo → forme projetée
  const goboVal = state.gobo ?? 0;
  let goboType: "circle" | "triangle" | "star" | "cross" | "wave" | "ring" | "rings" | "flower" = "circle";
  if (goboVal >= 10 && goboVal < 20) goboType = "triangle";
  else if (goboVal >= 20 && goboVal < 30) goboType = "star";
  else if (goboVal >= 30 && goboVal < 40) goboType = "cross";
  else if (goboVal >= 40 && goboVal < 50) goboType = "wave";
  else if (goboVal >= 50 && goboVal < 60) goboType = "ring";
  else if (goboVal >= 60 && goboVal < 70) goboType = "rings";
  else if (goboVal >= 70) goboType = "flower";

  useFrame(() => {
    const head = headRef.current;
    if (!head) return;
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, panRad, 0.1);
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, tiltRad, 0.1);

    // Direction et impact calculés sur la position ACTUELLE de la tête (mouvement fluide).
    const dir = headDirection(head.rotation.y, head.rotation.x, side);
    const origin: [number, number, number] = [position[0], position[1] + pivotY, position[2]];
    const hit = beamFloorHit(origin, dir, halfAngle);
    const length = beamLength(hit, FALLBACK_BEAM_LENGTH);
    const opacity = beamOpacity(level);

    if (lightRef.current) {
      lightRef.current.color.copy(color);
      lightRef.current.intensity = intensity;
      lightRef.current.angle = Math.min(halfAngle * 1.2, 1.2);
    }
    if (faceRef.current) {
      const mat = faceRef.current.material as THREE.MeshStandardMaterial;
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
        mat.opacity = Math.min(1, level * 0.95);
      }
    }
  });

  return (
    <group position={position}>
      {/* Embase fixe */}
      <mesh position={[0, hanging ? 0.1 : -0.3, 0]}>
        <cylinderGeometry args={[0.28, 0.32, hanging ? 0.3 : 0.6, 16]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Fourche */}
      <mesh position={[0, hanging ? -0.12 : 0.2, 0]}>
        <boxGeometry args={[0.56, 0.08, 0.5]} />
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* Tête mobile (pan/tilt) */}
      <group ref={headRef} position={[0, pivotY, 0]}>
        <mesh>
          <sphereGeometry args={[0.26, 16, 16]} />
          <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Lentille : sur l'axe du faisceau */}
        <mesh ref={faceRef} position={[0, side * 0.24, 0]} rotation={[side === -1 ? Math.PI / 2 : -Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.18, 32]} />
          <meshStandardMaterial color="#000" emissive="#000" emissiveIntensity={0} />
        </mesh>

        <spotLight ref={lightRef} position={[0, 0, 0]} angle={halfAngle} penumbra={0.4} distance={30} decay={1.6}>
          <GoboProjector goboType={goboType} color={color} prism={state.prism ?? 0} />
        </spotLight>

        {/* Faisceau volumétrique : sommet sur la lyre, base vers le sol */}
        <group rotation={[hanging ? 0 : Math.PI, 0, 0]}>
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
