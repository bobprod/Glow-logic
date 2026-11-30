// ─────────────────────────────────────────────────────────────────────────
// beamVisuals.ts — matériaux partagés du simulateur 3D (faisceau volumétrique, tache au sol).
// Côté navigateur uniquement : créé à la demande par les composants de fixture.
// ─────────────────────────────────────────────────────────────────────────

import * as THREE from "three";

// Cône unité : sommet en y = 0, base en y = -1 (à mettre à l'échelle (rayon, longueur, rayon)).
let beamGeometry: THREE.ConeGeometry | null = null;
export function getBeamGeometry(): THREE.ConeGeometry {
  if (!beamGeometry) {
    beamGeometry = new THREE.ConeGeometry(1, 1, 40, 1, true);
    beamGeometry.translate(0, -0.5, 0);
  }
  return beamGeometry;
}

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vT;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vT = clamp(-position.y, 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

// Bords doux (le cône s'estompe sur ses contours) et fondu le long du faisceau :
// lumineux près de la source, de plus en plus ténu vers l'impact.
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vV;
  varying float vT;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));
    float edge = pow(facing, 1.6);
    float fall = mix(1.0, 0.3, vT);
    gl_FragColor = vec4(uColor, uOpacity * edge * fall);
  }
`;

/** Un matériau par fixture : sa couleur et son opacité lui sont propres. */
export function createBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color("#ffffff") }, uOpacity: { value: 0 } },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

// Tache lumineuse au sol : dégradé radial blanc → transparent.
let spotTexture: THREE.CanvasTexture | null = null;
export function getFloorSpotTexture(): THREE.CanvasTexture | null {
  if (spotTexture) return spotTexture;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.55, "rgba(255,255,255,0.75)");
  gradient.addColorStop(0.85, "rgba(255,255,255,0.18)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  spotTexture = new THREE.CanvasTexture(canvas);
  return spotTexture;
}
