# Récapitulatif — tiroirs repliables et étapes DESIGN (Patch, Programmer, Séquencer)

> Pour un agent ou un développeur qui reprend le travail. Dernière mise à jour : 2026-12-07.
> Branche : `feat/patch-simplifie`. Commit de référence : `b643ea7` (ancienne structure à 4 étapes).
> Modifications après ce commit : **non commitées** (voir section 6).

## 1. Structure actuelle

Le mode DESIGN a **trois étapes** :

| # | Étape | Question | Contenu |
|---|---|---|---|
| 1 | **Patch** | Qu'ai-je ? | Tableau des univers à gauche, « Mes projecteurs » à droite (272 px), barre de réglages du projecteur en bas (sous le tableau). Bouton « Passer au placement » → Programmer. |
| 2 | **Programmer** | Où et quelle ambiance ? | Plan de feu (sélection par défaut, bouton **Edit** pour placer et déplacer), Looks à droite (272 px), CONTROLES en bas avec X, Y et hauteur du projecteur sélectionné dans sa barre d'en-tête. |
| 3 | **Séquencer** | Dans quel ordre ? | Timeline en grand. Reporté : son ergonomie sera décidée plus tard. |

Le menu des étapes à gauche est identique partout. Il est repliable (124 px ↔ 52 px).

**Programmer est la référence** pour les tailles :
- tiroir droit : 272 px (min 220, max 32 vw), ▶ pour replier, ◀ flottant quand fermé ;
- tiroir bas : `clamp(150px, 28dvh, 210px)` (md : `clamp(168px, 25vh, 210px)`), ▼ / ▲.

L'étape « Placer » **n'existe plus**. Elle a été fusionnée dans Programmer, sur décision de l'utilisateur : elle ne contenait pas assez pour occuper une fenêtre entière.

## 2. Architecture

| Fichier | Rôle |
|---|---|
| `apps/web/src/store/slices/uiSlice.ts` | Type `DesignStep = 'patch' \| 'program' \| 'sequence' \| 'advanced'`. |
| `apps/web/src/store/useStore.ts` | Migration au chargement : une sauvegarde avec `designStep === 'place'` passe à `'program'`. |
| `apps/web/src/lib/stepLayout.ts` | Source de vérité des zones par étape : `stage` (`none` / `plan`), `rightDrawer` (`none` / `looks` / `fixtures`), `bottomDrawer` (`none` / `controls`). `stepHasPanels` pilote Maj+Tab, 1 et 2. |
| `apps/web/src/components/shell/DesignDrawers.tsx` | Tiroirs partagés : `DrawerRight`, `DrawerRightHandle`, `DrawerBottom`, `DrawerBottomHandle`. Classes reprises de Programmer, à ne pas modifier sans vérifier Patch et Programmer. |
| `apps/web/src/components/AppShell.tsx` | Rail des étapes (`GUIDED_STEPS`, 3 entrées). Rend le plan de feu et les tiroirs de **Programmer**. Les tiroirs de Patch sont rendus par `PatchPanel`. |
| `apps/web/src/components/PatchPanel.tsx` | Rend « Mes projecteurs » (droite) et la barre de réglages (bas) de **Patch**. « Passer au placement » ouvre Programmer. |
| `apps/web/src/components/smart/StagePlan.tsx` | Plan de feu. Dans Programmer : `showBuildMetrics={false}`, pas de `forcedEditMode`, donc le bouton Edit est visible. La grille ne réserve plus de colonne de 320 px quand le panneau « Patch Build » est masqué. |
| `apps/web/src/components/placement/FixturePosition.tsx` | Position X/Y (%) et hauteur (m) du projecteur sélectionné. Affiché dans la barre d'en-tête de CONTROLES (`headerSlot`). Rien si aucun projecteur sélectionné ou s'il est hors plan. Une saisie passe par `setFixtureGridPosition` (annulable). |
| `apps/web/src/components/patch/MyFixturesView.tsx` | Liste « Mes projecteurs ». Le titre et le compteur sont dans l'en-tête du tiroir. |
| `apps/web/tests/stepLayout.test.ts` | Tests des trois étapes, du mode Smart, et des raccourcis. |

## 3. Ce qui a changé pour l'utilisateur

- **Rail** : Patch, Programmer, Séquencer (plus de Placer).
- **Programmer** : le plan de feu revient avec le bouton Edit. Le panneau « Patch Build » n'apparaît plus. Sans sélection, le message « Cliquez un projecteur » reste visible dans le plan.
- **Patch** : « Mes projecteurs » en 272 px. Barre de réglages sous le tableau, à la hauteur de Programmer.
- **Position** : X, Y et hauteur se règlent dans la barre CONTROLES de Programmer, quand un projecteur est sélectionné et posé sur le plan.

## 4. Écarts et décisions

- **X et Y en %** : le modèle stocke `gridPosition` en % de la scène. Il n'y a pas d'échelle en mètres. La hauteur (`z`) est en mètres.
- **Orientation non affichée** : le modèle ne la stocke pas. Ne pas l'ajouter sans ajouter le champ au modèle.
- **Placer sans étape à part** : décidé avec l'utilisateur. Le tiroir « À placer / Placés » n'a pas été gardé dans Programmer. La liste des projecteurs à placer est dans Patch, qui les liste déjà.
- **Séquencer** : ne pas modifier avant décision ergonomique de l'utilisateur.

## 5. Ce qui n'est PAS fait

- **Phase D** : retirer le bandeau `FixtureQuickStrip` sous le plan de Programmer. Non validée.
- **Phase E** : textes en français avec accents (AppShell, SceneClipPanel, ChaserTrackPanel, types d'automation), nom unique « Look » pour pad, scène et preset, code mort. Non validée.
- **Container queries** (ControlsDrawer, ColorPicker) : après la structure.
- **Données de test** (« LED Par Light », « LED Par Light 1 ») : ne pas supprimer sans accord.

## 6. État du dépôt

- `b643ea7` (commité) : tiroirs partagés avec 4 étapes, Placer comme fenêtre à part.
- **Non commité** : passage à 3 étapes (Placer fusionnée dans Programmer), `FixturePosition.tsx`, migration `'place'` → `'program'`, `stepLayout.ts` et son test réécrits, `AppShell.tsx` et `PatchPanel.tsx` ajustés, `StagePlan.tsx` (texte et grille).
- Le corps du commit `b643ea7` contient une ligne inexacte (« Synchronisation fiches / Patch » était déjà commitée avant). Ne pas réécrire un commit déjà partagé sans accord.
- Branche non poussée.

## 7. Vérifier

Depuis `apps/web` :

```powershell
node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
npm run test:unit
```

Attendu : `tsc` sans erreur, **50/50** fichiers de test réussis.

Vérification navigateur (`http://localhost:3001/`) :

1. Rail : trois étapes (Patch, Programmer, Séquencer).
2. Patch : « Mes projecteurs » s'ouvre et se replie (▶ / ◀). CONTROLES se replie (▼ / ▲). Mesures : 272 px à droite, 468 × 168 px en bas.
3. Programmer : plan de feu avec bouton Edit, pas de « Patch Build ». Sélectionner un projecteur posé : X, Y, Haut. apparaissent dans la barre CONTROLES.
4. Programmer : mêmes mesures que Patch (272 px à droite, 168 px en bas).

## 8. Décisions à retenir

- Une seule implémentation des tiroirs (`DesignDrawers.tsx`), des contenus propres à chaque fenêtre.
- Le menu des étapes à gauche n'est pas un tiroir de contenu : il reste identique partout.
- Ne pas afficher de champ que le modèle ne stocke pas.
- Les modifications de données (suppression de projecteurs de test, renommage) demandent un accord explicite.
- Ne pas commiter sans accord explicite. Ne pas pousser sans demande.
