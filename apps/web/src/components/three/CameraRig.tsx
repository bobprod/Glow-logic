"use client";

import React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { CameraView } from "../../lib/cameraPresets";

export interface CameraViewRequest {
  view: CameraView;
  // Incrémenté à chaque demande, même pour un point de vue identique : relance la transition.
  nonce: number;
}

interface CameraRigProps {
  orbitControls?: boolean;
  target?: [number, number, number];
  viewRequest?: CameraViewRequest | null;
}

const TRANSITION_SECONDS = 0.6;

interface Tween {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  elapsed: number;
}

export default function CameraRig({ orbitControls = false, target = [0, 1, 0], viewRequest = null }: CameraRigProps) {
  const { camera, controls } = useThree();
  const tween = React.useRef<Tween | null>(null);

  // Default isometric view when no orbit controls
  React.useEffect(() => {
    if (!orbitControls) {
      camera.lookAt(new THREE.Vector3(...target));
    }
  }, [camera, orbitControls, target]);

  // Nouvelle demande de point de vue : on mémorise le départ et l'arrivée, l'animation se fait dans useFrame.
  React.useEffect(() => {
    if (!orbitControls || !viewRequest) return;
    const orbit = controls as unknown as { target: THREE.Vector3 } | null;
    tween.current = {
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...viewRequest.view.position),
      fromTarget: orbit ? orbit.target.clone() : new THREE.Vector3(...target),
      toTarget: new THREE.Vector3(...viewRequest.view.target),
      elapsed: 0,
    };
    // Seul le nonce relance la transition ; la position de départ se lit au moment de la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewRequest?.nonce]);

  useFrame((_, delta) => {
    const current = tween.current;
    if (!current) return;
    current.elapsed += delta;
    const progress = Math.min(current.elapsed / TRANSITION_SECONDS, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubique
    camera.position.lerpVectors(current.fromPos, current.toPos, eased);
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (orbit) {
      orbit.target.lerpVectors(current.fromTarget, current.toTarget, eased);
      orbit.update();
    } else {
      camera.lookAt(current.toTarget);
    }
    if (progress >= 1) tween.current = null;
  });

  return orbitControls ? (
    <OrbitControls
      makeDefault
      target={target}
      enablePan={true}
      enableZoom={true}
      enableRotate={true}
      minDistance={3}
      maxDistance={50}
      maxPolarAngle={Math.PI / 2 - 0.05}
    />
  ) : null;
}
