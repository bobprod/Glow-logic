export interface SyncStatus {
  enabled: boolean;
  trustExternalBpm: boolean;
  source: string;
  bpm: number;
  phase: number;
  beat: number;
  lastSeenAt: string | null;
  confidence: number;
  online: boolean;
}

export function formatOfflineAge(timestamp: number | null | undefined) {
  if (!timestamp) return "-";
  const ageMs = Date.now() - timestamp;
  if (ageMs < 60_000) return "<1 min";
  if (ageMs < 60 * 60_000) return `${Math.round(ageMs / 60_000)} min`;
  return `${Math.round(ageMs / 60 / 60_000)} h`;
}
