// Test : couches d'effets, plafonds par groupe et pistes Light REC sont sauvegardés dans le projet,
// et un ancien fichier (sans ces champs) se charge sans erreur, avec des valeurs vides.
import assert from 'node:assert/strict';
import { normalizeProjectState } from '../src/lib/projectMigration';

const layer = { id: 'layer-1', name: 'Vague 1', enabled: true, blend: 'replace', pad: 'E1' } as any;
const track = { id: 'lrt-1', targetKind: 'fixture', targetId: '3', label: 'Lyre 1', mode: 'ai' } as any;
const clip = { id: 'lr-1', trackId: 'lrt-1', name: 'REC 1', startMs: 0, durationMs: 4000 } as any;

// 1. Un projet qui contient les nouveaux champs les garde après normalisation (sauvegarde -> rechargement).
const withEffects = normalizeProjectState({
  version: 5,
  effectLayers: [layer],
  groupMaxIntensity: { 'group-face': 50 },
  lightRecTracks: [track],
  lightRecClips: [clip],
});
assert.deepEqual(withEffects.state.effectLayers, [layer]);
assert.deepEqual(withEffects.state.groupMaxIntensity, { 'group-face': 50 });
assert.deepEqual(withEffects.state.lightRecTracks, [track]);
assert.deepEqual(withEffects.state.lightRecClips, [clip]);

// 2. Un ancien fichier, sans ces champs, se charge avec des valeurs vides et sans erreur.
const legacy = normalizeProjectState({ version: 4, playlist: [] });
assert.deepEqual(legacy.state.effectLayers, []);
assert.deepEqual(legacy.state.groupMaxIntensity, {});
assert.deepEqual(legacy.state.lightRecTracks, []);
assert.deepEqual(legacy.state.lightRecClips, []);

// 3. Une valeur invalide (pas un tableau / objet) ne casse pas le chargement.
const broken = normalizeProjectState({ version: 5, effectLayers: 'n-importe-quoi', groupMaxIntensity: [1, 2] });
assert.deepEqual(broken.state.effectLayers, []);
assert.deepEqual(broken.state.groupMaxIntensity, {});

console.log('✅ projet : couches, plafonds et Light REC sauvegardés et rechargés ; ancien fichier accepté');
