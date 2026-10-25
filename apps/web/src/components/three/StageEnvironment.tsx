"use client";

import React from "react";
import { ContactShadows } from "@react-three/drei";

export default function StageEnvironment() {
  return (
    <>
      {/* Ambient light — very subtle base */}
      <ambientLight intensity={0.2} />
      
      {/* Directional light for general visibility */}
      <directionalLight
        position={[5, 10, 5]}
        intensity={0.3}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />

      {/* Fog for depth */}
      <fog attach="fog" args={["#0a0c10", 15, 40]} />

      {/* Floor — grid pattern, dark */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial
          color="#0f1115"
          metalness={0.6}
          roughness={0.4}
        />
      </mesh>

      {/* Grid helper */}
      <gridHelper args={[30, 30, "#1e293b", "#1e293b"]} position={[0, 0.01, 0]} />

      {/* Fond noir profond : les faisceaux ressortent comme sur une vraie scène */}
      <color attach="background" args={["#04060a"]} />

      {/* Portique de truss : barre haute + deux tours (décor, sans effet sur la lumière) */}
      <mesh position={[0, 5, -2]}>
        <boxGeometry args={[12, 0.2, 0.2]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
      </mesh>
      {[-6.1, 6.1].map((x) => (
        <mesh key={x} position={[x, 2.6, -2]}>
          <boxGeometry args={[0.22, 5.2, 0.22]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}

      {/* Écran / mur vidéo au fond (cadre translucide) */}
      <mesh position={[0, 2.6, -4]}>
        <planeGeometry args={[11, 4.8]} />
        <meshBasicMaterial color="#0b1220" transparent opacity={0.55} depthWrite={false} />
      </mesh>

      {/* Contact shadows for fixtures */}
      <ContactShadows
        position={[0, 0.02, 0]}
        opacity={0.6}
        scale={20}
        blur={2}
        far={10}
      />
    </>
  );
}
