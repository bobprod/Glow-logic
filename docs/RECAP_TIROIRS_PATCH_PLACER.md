# Récapitulatif — étapes DESIGN et tiroirs repliables (Patch, Programmer, Séquencer)

> Pour un agent ou un développeur qui reprend le travail. Dernière mise à jour : 2026-12-07.
> Branche : `feat/patch-simplifie`. Commit de référence : `b3254fd` (état actuel). Rien n'est poussé.
> Historique : `dd326d4`, `edf3b4f` (Patch simplifié, synchronisation fiches), `b643ea7` (tiroirs partagés à 4 étapes), `b3254fd` (3 étapes).

## 1. Structure actuelle

Le mode DESIGN a **trois étapes** :

| # | Étape | Question | Contenu |
|---|---|---|---|
| 1 | **Patch** | Qu'ai-je ? | Tableau des univers à gauche. « Mes projecteurs » à droite (272 px). Barre de réglages du projecteur en bas, sous le tableau. « Passer au placement » ouvre Programmer. |
| 2 | **Programmer** | Où et quelle ambiance ? | Plan de feu à gauche, avec LIVE / EDIT superposés dans son cadre. Surface APC MINI / LIVE à droite du plan (en sélection, masquée en édition). Looks à droite (272 px). CONTROLES en bas, avec X, Y et hauteur du projecteur sélectionné. |
| 3 | **Séquencer** | Dans quel ordre ? | Timeline en grand. **Reporté** : son ergonomie sera décidée plus tard. |

L'étape **Placer n'existe plus**. Elle a été fusionnée dans Programmer, sur décision de l'utilisateur : elle ne contenait pas assez pour occuper une fenêtre entière.

Le menu des étapes à gauche est identique partout. Il est repliable (124 px ↔ 52 px).

**Programmer est la référence** pour les tailles :
- tiroir droit : 272 px (min 220, max 32 vw), ▶ pour replier, ◀ flottant quand fermé ;
- tiroir bas : `clamp(150px, 28dvh, 210px)` (md : `clamp(168px, 25vh, 210px)`), ▼ / ▲.

## 2. Architecture

| Fichier | Rôle |
|---|---|
| `apps/web/src/store/slices/uiSlice.ts` | Type `DesignStep = 'patch' \| 'program' \| 'sequence' \| 'advanced'`. |
| `apps/web/src/store/useStore.ts` | Migration au chargement : `designStep === 'place'` devient `'program'`. |
| `apps/web/src/lib/stepLayout.ts` | Source de vérité des zones par étape : `stage` (`none` / `plan`), `rightDrawer` (`none` / `looks` / `fixtures`), `bottomDrawer` (`none` / `controls`). `stepHasPanels` pilote Maj+Tab, 1 et 2. |
| `apps/web/src/components/shell/DesignDrawers.tsx` | Tiroirs partagés : `DrawerRight`, `DrawerRightHandle`, `DrawerBottom`, `DrawerBottomHandle`. Classes reprises de Programmer : ne pas les modifier sans vérifier Patch et Programmer. |
| `apps/web/src/components/AppShell.tsx` | Rail des étapes (`GUIDED_STEPS`, 3 entrées). Rend le plan et les tiroirs de **Programmer**. Les tiroirs de Patch sont rendus par `PatchPanel`. |
| `apps/web/src/components/PatchPanel.tsx` | Rend « Mes projecteurs » (droite) et la barre de réglages (bas) de **Patch**. |
| `apps/web/src/components/smart/StagePlan.tsx` | Plan de feu. Dans Programmer : pas de `forcedEditMode`, donc Edit est visible ; `showBuildMetrics={false}`. Grille à deux colonnes quand un panneau latéral est visible (`sidePanelVisible`). Barre LIVE / EDIT superposée au cadre du plan (`absolute`), cadre ambre et décalage quand PREVIEW est actif. Surface `PadSurfacePanel` visible hors édition. |
| `apps/web/src/components/smart/PadSurfacePanel.tsx` | Surface APC MINI / LIVE (pads, faders). |
| `apps/web/src/components/smart/ControlsDrawer.tsx` | CONTROLES. Gère déjà la multi-sélection : en-tête « N projecteurs », cibles communes. Reçoit `headerSlot`. |
| `apps/web/src/components/placement/FixturePosition.tsx` | Position X/Y (%) et hauteur (m) du projecteur sélectionné, dans l'en-tête de CONTROLES. Rien si 0 ou 2+ projecteurs, ou s'il est hors plan. Une saisie passe par `setFixtureGridPosition` (annulable). |
| `apps/web/src/components/patch/MyFixturesView.tsx` | Liste « Mes projecteurs ». Titre et compteur dans l'en-tête du tiroir. |
| `apps/web/tests/stepLayout.test.ts` | Tests des trois étapes, du mode Smart et des raccourcis. |

`FixtureQuickStrip.tsx` existe encore dans `components/smart/` mais n'est plus rendu dans le plan. Il peut être supprimé si aucun autre écran ne l'utilise.

## 3. Ce qui a changé pour l'utilisateur

- **Rail** : Patch, Programmer, Séquencer.
- **Programmer** :
  - le plan de feu revient avec le bouton Edit (placer et déplacer) ;
  - la surface APC MINI / LIVE est à droite du plan ;
  - LIVE / EDIT sont dans le cadre du plan, en haut à gauche ;
  - le bandeau rouge « LED PAR LIGHT » sous le plan est supprimé (doublon avec CONTROLES) ;
  - le panneau « Patch Build » n'apparaît plus.
- **Sélection** : un projecteur → CONTROLES affiche X, Y, hauteur ; plusieurs projecteurs → CONTROLES affiche « N projecteurs », sans X/Y/hauteur, et intensité et couleur s'appliquent à tous.
- **PREVIEW** : quand il est actif, la barre LIVE / EDIT prend un cadre ambre et descend sous la bannière « PREVIEW ACTIF ». Les sorties DMX sont coupées.
- **Patch** : « Mes projecteurs » en 272 px. Barre de réglages sous le tableau, à la hauteur de Programmer.

## 4. Écarts et décisions

- **X et Y en %** : le modèle stocke `gridPosition` en % de la scène. Il n'y a pas d'échelle en mètres. La hauteur (`z`) est en mètres.
- **Orientation non affichée** : le modèle ne la stocke pas.
- **Placer sans étape à part** : décidé avec l'utilisateur. La liste des projecteurs à placer est dans Patch, qui la gère déjà.
- **Multi-sélection** : le mode groupe s'appuie sur ce que `ControlsDrawer` faisait déjà. Seule l'en-tête a changé.
- **Séquencer** : ne pas modifier avant la décision ergonomique de l'utilisateur.

## 5. Ce qui n'est PAS fait

- **Phase E** : textes en français avec accents (AppShell, SceneClipPanel, ChaserTrackPanel, types d'automation), nom unique « Look » pour pad, scène et preset, code mort. Non validée.
- **Container queries** (ControlsDrawer, ColorPicker) : après la structure.
- **Données de test** (« LED Par Light », « LED Par Light 1 ») : ne pas supprimer sans accord.
- **À vérifier** :
  - la multi-sélection dans le navigateur (le Maj + clic sur le plan n'a pas été concluant pendant les tests) ;
  - la migration d'une sauvegarde réelle contenant `designStep: 'place'` ;
  - le passage de Séquencer, qui reste non traité.

## 6. Vérifier

Depuis `apps/web` :

```powershell
node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
npm run test:unit
```

Attendu : `tsc` sans erreur, **50/50** fichiers de test réussis.

Vérification navigateur (`http://localhost:3001/`) :

1. Rail : trois étapes (Patch, Programmer, Séquencer).
2. Patch : « Mes projecteurs » s'ouvre et se replie (▶ / ◀). CONTROLES se replie (▼ / ▲). 272 px à droite, 468 × 168 px en bas.
3. Programmer : plan avec LIVE / EDIT dans le cadre, APC MINI / LIVE à droite du plan, Looks à droite, CONTROLES en bas.
4. Programmer, un projecteur posé sélectionné : X, Y, Haut. dans la barre CONTROLES.
5. PREVIEW : activer LIVE dans le plan. Cadre ambre et barre sous la bannière. **Le désactiver ensuite** pour rétablir les sorties DMX.

## 7. Décisions à retenir

- Une seule implémentation des tiroirs (`DesignDrawers.tsx`), des contenus propres à chaque fenêtre.
- Le menu des étapes à gauche n'est pas un tiroir de contenu : il reste identique partout.
- Ne pas afficher de champ que le modèle ne stocke pas.
- LIVE / PREVIEW coupe les sorties DMX : il doit rester très visible quand il est actif.
- Les modifications de données (suppression de projecteurs de test, renommage) demandent un accord explicite.
- Ne pas commiter ni pousser sans accord explicite.
