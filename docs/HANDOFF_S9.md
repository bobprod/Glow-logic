# Passation : spécification S9 (conversion de niveau DMX)

Note destinée aux prochains agents. Elle dit ce qui a été fait pour la spécification S9
(docs/PLAN_MAITRE.md, section 3b), où le trouver, et ce qui reste à faire.

## Spécification

S9 : conversion d'un niveau DMX 0–255 vers 0–100, avec bornage et arrondi.
Phase 1. Critère : tests aux bornes 0, 255 et hors plage.

## Ce qui a été fait

1. **Fonction pure** `apps/web/src/lib/dmxLevel.ts` : `dmxToPercent(value)`.
   - borne à [0, 255] ; arrondi au plus proche (entier 0–100) ;
   - une valeur non finie (NaN, Infinity) donne 0 ;
   - `DMX_MAX = 255` exporté.
2. **Tests** `apps/web/tests/dmxLevel.test.ts` : bornes 0 et 255, arrondis (1 → 0, 2 → 1,
   127,5 → 50, 254 → 100), hors plage (-20, 300), NaN et Infinity, et invariant
   « toujours un entier entre 0 et 100 » sur [-10, 265].
3. **Branchements** : les quatre endroits qui faisaient exactement
   `Math.round((x / 255) * 100)` appellent maintenant `dmxToPercent(x)` :
   - `components/smart/ApcMiniPanel.tsx` (niveau du master) ;
   - `components/smart/GroupStrips.tsx` (2 endroits : niveau max d'un groupe, master) ;
   - `components/topbar/LiveControlGroup.tsx` (master) ;
   - `components/SmartDashboard.tsx` (pourcentage d'une valeur).

## Ce qui n'a PAS été touché (volontairement)

- `lib/dmxMonitor.ts` → `valueToPercent` : borne mais n'arrondit pas. Garder tel quel
  tant que ses tests et l'affichage du moniteur ne sont pas revus.
- Les autres conversions `x / 255 * 100` (`MacroTimeline`, `SpreadClipCurve`, `AudioInNode`,
  `ColorPickerNode`, `SliderNode`, `fixtureState`, `lookRecipes/resolve`, `ShowAudioEngine`) :
  elles ont souvent une autre logique (dessin SVG sans arrondi, couleurs, plages de canal).
  À traiter une par une, pas en bloc.
- `lib/fixtureChannels.ts` → `toPercent` : convertit selon la plage du canal, pas 0–255.

## Vérifications faites

- `npm run verify` : 0 erreur (27 avertissements, comme avant).
- `npm run test:unit` : 52/52 (51 existants + `dmxLevel`).

## Pour reprendre

- Brancher les autres conversions `/ 255 * 100` une par une, en vérifiant chaque
  affichage à l'écran (un arrondi change l'affichage : 99,6 devient 100).
- Si une conversion doit garder ses décimales (SVG, courbes), ne pas la remplacer.
