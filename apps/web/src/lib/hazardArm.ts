// ─────────────────────────────────────────────────────────────────────────
// hazardArm — arme ou désarme la sécurité laser / pyro côté serveur.
// Même appel que EffectsArmingControl (POST /api/safety/arm). Lève une erreur si le serveur
// refuse (par exemple rôle insuffisant) : l'appelant ne doit alors rien considérer comme armé.
// ─────────────────────────────────────────────────────────────────────────

import { API_BASE } from './config';

export type ArmableHazard = 'laser' | 'pyro';

export async function setHazardArmed(hazard: ArmableHazard, armed: boolean): Promise<boolean> {
  const response = await fetch(`${API_BASE}/api/safety/arm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      hazard,
      armed,
      confirmation: armed ? `ARM ${hazard.toUpperCase()}` : undefined,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as { armed?: Record<string, boolean>; error?: string };
  if (!response.ok) throw new Error(data.error || 'Armement refusé');
  return Boolean(data.armed?.[hazard]);
}
