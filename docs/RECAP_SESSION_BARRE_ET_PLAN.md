# Bilan de session — Glow Logic (apps/web)

Date : 4–5 décembre 2026. Rien n'est commité. `tsc --noEmit` propre et `npm run test:unit` à 33/33 à la dernière vérification.

## 1. Fait

### Vue 3D et démarrage
- Vue 3D blanche corrigée : `reactStrictMode: false` (R3F forceContextLoss, dev uniquement).
- Points de vue 3D ISO / FACE / DESSUS / CÔTÉ, double-clic = retour ISO. Tests `cameraPresets`.
- Erreur « Error parsing package.json » : fichier correct, cache Next.js vidé, serveur redémarré.

### Patch en un seul écran (item 6)
- Design > Patch et Perform > patch utilisent `PatchPanel`.
- Onglet **Bibliothèque** ajouté dans Design > Patch (entre Plan de feu et Scan) : looks, presets, import GDTF, liste des projecteurs patchés.
- Retirée : Bibliothèque de l'Inspecteur, bouton « Bibliothèque » du bloc Patch Build du plan, widget tableau de bord (inexistant).
- Le menu ⋯ garde un raccourci « Bibliothèque » qui ouvre Design > Patch.

### Effets en couches et plafond par groupe (item 7)
- `lib/effectLayers.ts`, slice `effectLayerSlice.ts`, tests `test:effectlayers`.
- Couches : cible, canal, forme, vitesse, amplitude, délai, sens, phase, déphasage, blend replace/add, pad E1–E8.
- Plafond par groupe (0–100 %) appliqué à la sortie des curseurs et à l'IA lumière.
- Limites : plafond non appliqué à « Lancer la vague » ni au MIDI ; couleur non envoyée en DMX ; pads physiques non branchés ; sauvegarde projet non faite.

### Timeline Light REC (item 8)
- `lib/lightRec.ts` (logique pure), `LightRecTracks.tsx`, `useLightRecPlayback.ts`, slice `timelineSlice` étendu.
- Une piste par projecteur ou groupe ; modes Manuel / IA / Rec ; clips « REC n » ; menu contextuel (Intensité, Couleur, Fondus, Copier, Couper, Basculer, Supprimer).
- Tests `test:lightrec` (15 cas).
- **Aperçu** : les pistes IA n'envoient de la lumière qu'en lecture. Le bouton Aperçu permet de voir à l'arrêt ; il s'arrête au démarrage de la lecture. Corrigé : `getServerSnapshot` manquant.

### Sécurité laser / pyro
- Bouton LASER et PYRO de la barre : **armer = maintenir 1 s** (anneau de progression), **désarmer = un clic**. Texte d'état visible.
- `components/HazardArmButton.tsx`, `lib/hazardArm.ts`. Ne pas modifier `EffectsArmingControl.tsx` pour l'instant : c'est un deuxième panneau d'armement à dédoublonner plus tard.

### Barre du haut (refonte)
- `TopBar.tsx` réduit de ~975 à ~95 lignes ; sous-composants dans `components/topbar/` (ModeGroup, TempoGroup, LiveControlGroup, StatusGroup, TimelineToolsGroup, ProjectButton, ToolsMenu, topBarUtils).
- Centre : BPM / TAP / SYNC, puis Master 100 %, Vitesse 1,00×, Fondu 0 s (chacun étiqueté), BLACKOUT rouge.
- Droite : LASER, PYRO, pastille Sorties (DMX), backend, scène active, nom du projet, menu ⋯.
- Horloge supprimée. Menu ⋯ : Outils SMART, raccourcis, hors ligne, sauvegarde, aide, support, réglages, Bibliothèque.
- Vérifiée à 1440 px par capture (sans clic). Trop large à 800 px (BLACKOUT coupé).

### Timeline (en-tête)
- AUTO, AUDIO, FOLLOW déplacés dans l'en-tête de la timeline.
- Pads → Arrangement, SNAP, grille BPM dans un menu « ⋯ » de la timeline.
- TIMELINE reste sur la barre du haut (sinon on ne peut plus rouvrir la timeline).
- Strobe BPM : **pas un bouton** ; c'est le nom de la scène active affiché dans la barre.

### Visualiseur 2D de la timeline
- Option `compact` : plan seul, sur toute la largeur, sans panneau Patch Build ; ligne de compteurs « N projecteurs · N groupes ».
- Bibliothèque et Activer édition absents de cette vue (édition seulement en Design).
- Vérifié : compteur visible ; plan à confirmer en grand écran.

## 2. Décisions prises
- Foyer unique de la bibliothèque : Design > Patch.
- Light REC : lecture seule par défaut, Aperçu manuel.
- Armement laser / pyro : appui maintenu 1 s.
- Strobe BPM : à côté du tempo (si on en fait un bouton) ; aujourd'hui c'est un libellé de scène.

## 3. Ouvert (à trancher)
1. **Sortie DMX active ?** (bouton LIVE allumé sur la capture). Tant que ce n'est pas confirmé, pas de clic dans le navigateur sur LIVE, BLACKOUT, LASER, PYRO, SYNC, TAP, PLAY, curseurs ni projecteurs.
2. **Renommer LIVE → SPECTACLE** (recommandé) ou garder LIVE.
3. **Nom de la scène active** dans la barre : le garder en petit, ou le retirer.
4. **Deux panneaux d'armement** (`EffectsArmingControl` et `HazardArmButton`) : en garder un.
5. **Sauvegarde projet** : `effectLayers`, `groupMaxIntensity` et les pistes Light REC ne sont pas encore dans le fichier de show.
6. **Annulation** (Ctrl+Z) non branchée pour Light REC.
7. **Plafond** non appliqué à « Lancer la vague » et au MIDI.
8. **Couleur des clips Light REC** non envoyée en DMX.
9. **Plan du visualiseur timeline** à vérifier en grand écran.

## 4. Commandes utiles
```powershell
cd "C:\Users\AMIN\Desktop\Project\5-Project Control lumiere\Glow-logic\apps\web"
npx tsc --noEmit
npm run test:unit
npm run dev
```
