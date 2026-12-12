# Décisions : shell de contrôle (widget projecteurs)

Date : 2026-12-09. Statut : mémorisé avant les tests COB sur appareil. Rien n'est committé.

## 1. Principe retenu (option C)

- **Un seul shell**, des **sections** réutilisables (Couleur, Strobe, Effet, Vitesse, Son, Valeurs).
- Le **contenu** dépend de la **famille** du projecteur. Le **conteneur** (dock) ne change que la disposition.
- Shell = `f(sélection, mode, dock)`. Le tiroir ne choisit pas le contenu.

## 2. Forme : onglets (option 1)

- Les onglets viennent du profil de famille (`FAMILY_PROFILES` dans `controlProfiles.ts`), 5 onglets visibles au maximum.
- Exemple : lyre = Mouvement, Couleur, Faisceau, Strobe, Avancé. PAR/pad/LED = Couleur, Strobe, Avancé.
- Une famille sans onglet utile n'affiche pas de sélecteur d'onglets.

## 3. Dock et modes

- **Design** (Patch, Programmer, Séquencer) : dock **en bas**, ouvert, hauteur 190 px.
- **Perform** : même dock **en bas**, **réduit par défaut** (barre de 34 px), ouverture au toucher ou au clic.
- Même onglets et mêmes sections dans les deux modes. Seul l'état réduit diffère.
- Point ouvert : Perform sur écran large, dock **droit** possible (à tester sur l'écran réel).

## 4. Sélection

- **Sélection multiple** : intersection des modules (règle déjà dans le code). Les onglets absents sont grisés, avec une explication.
- **Sélection mixte sans rien en commun** : message « Aucun réglage commun », pas de panneau vide.
- **Clic sur une fixture vs sélection courante** : la sélection courante prime.
- **Effets dangereux ou à armer** (laser, smoke, hazer, co2, fan, pyro) : jamais en sélection multiple, panneau d'armement dédié, désarmé par défaut.

## 5. Familles

| Groupe | Familles | Onglets |
|---|---|---|
| Lyres et mouvement | lyre_spot, lyre_wash, lyre_beam, scanner | Mouvement, Couleur, Faisceau, Strobe, Avancé |
| PAR, pad, LED | par_led, led_bar, blinder, uv | Couleur, Strobe, Avancé |
| COB | cob | Couleur, Effet, Mouvement, Avancé (proposé, à valider) |
| Strobe et projecteurs | strobe, conventional, gobo_projector | Strobe, Avancé (gobo_projector : Couleur, Gobos, Faisceau) |
| Effets armés | laser, smoke, hazer, co2, fan, pyro | Sécurité seule |
| Vidéo et générique | video, generic | Avancé ; generic = tous les onglets |

- « Pad » = **par_led** (hypothèse retenue, les Smart Pads sont des scènes, un autre concept).

## 6. Multi-marques

- **Socle commun** : la famille est déduite des **canaux** (pas de la marque).
- **Profil de marque** : ajoute un canal, un libellé ou une plage. Il ne modifie pas le shell.
- **Repli** : canal inconnu → « Avancé ». Famille inconnue → `generic`.
- **Données** : les plages spécifiques (effets, vitesse, seuils) sont des tables, pas de la logique en dur.
- **Piste d'import** : GDTF et QLC+ (formats ouverts) pour alimenter les profils, sans coder chaque marque.

## 7. COB : corrections déjà faites dans le code (non testées sur appareil)

Source : notice « mode emploi » (Yiflamefly 260W, 13CH), fiche : `docs/fiches/cob-13ch-mode-emploi.md`.

- Vitesse : **avant 0–127, arrière 128–255** (inversé avant).
- Effets COB : **24 effets, pas de 9**, de 5 à 220. Effet 11 absent de la notice.
- Effets RGB : **29 effets, pas de 7**, de 5 à 207. Table séparée.
- Interface : chaque ligne d'effet utilise sa propre table.
- Tests `apps/web/tests/cobLed.test.ts` : passent (11 contrôles).

## 8. Points ouverts (à trancher sur l'appareil)

| # | Sujet | Source de doute | Test à faire |
|---|---|---|---|
| O1 | Début du mode son sur CH10 | Tableau 245, annexe 221 | Envoyer 230 puis 250 sur CH10, voir si le son s'active |
| O2 | Sensibilité du son | CH11 ou CH13 selon la notice | Changer CH11 puis CH13 en mode son |
| O3 | Seuil du strobe | 5 ou 6 | Envoyer 5 puis 6 sur CH2 |
| O4 | Onglets COB (Couleur, Effet, Mouvement) | Proposition, pas validée | Décision utilisateur |
| O5 | Familles inconnues | Repli `generic` ou message | Décision utilisateur |
| O6 | Perform sur écran large | Dock bas ou droit | Test écran réel |
| O7 | Fenêtres d'ouverture (Patch, Programmer, Placer, Séquencer, clic fixture) | Non tranché | Décision utilisateur |

## 9. Prochaine étape

1. Brancher le câble DMX et les COB.
2. Tester O1, O2, O3 et la vitesse (sens réel) avec la console de Glow Logic.
3. Corriger les tables selon les résultats et relancer `cobLed.test.ts`.
4. Trancher O4 à O7 avant de coder le shell.

## 11. Implémentation (logique, sans UI)

- `apps/web/src/lib/controlShell.ts` : `buildShellView` (onglets, intersection, dock, armement, message d'état). Testé.
- `apps/web/src/lib/fixtureEncodings.ts` : encodages par modèle (bandes d'effets, vitesse avec sens et plage d'arrêt, strobe avec Hz). Modèle Yiflamefly 13CH. Modèle inconnu = valeur brute.
- `apps/web/tests/controlShell.test.ts` : 22 contrôles, passent. `cobLed.test.ts` passe toujours.
- **Branché (derrière le drapeau `NEXT_PUBLIC_CONTROLS_SHELL_V3=1`)** dans `ControlsDrawer.tsx` : onglets du shell, onglets grisés avec explication, menu « … » au-delà de 5, bouton Ouvrir/Réduire, message d'état. Sans le drapeau, l'ancien rendu est inchangé. `tsc` passe et les 57 suites de tests passent.
- **Limites de l'intégration** : l'onglet Faisceau n'affiche que gobos ou optiques, pas les deux. Les onglets Couleur et Effet du COB ouvrent tous deux `CobControls`, qui contient tout. Le rendu Ableton-like (lignes compactes, valeur affichée, double-clic pour réinitialiser) n'est pas fait.
- **Non fait** : test visuel dans le navigateur (le serveur doit redémarrer avec le drapeau, et l'appairage demande le token).
- **Non fait** : migrer `cobLed.ts` vers `fixtureEncodings.ts` (le code actuel marche, la migration est à faire après les tests sur appareil).
- Hypothèse signalée dans le code : le strobe en Hz est une interpolation linéaire, non vérifiée.

## 10. Hors périmètre (décidé)

- Pas de rétro-ingénierie de Mystrow (logiciel commercial, licence). Observation seulement : captures et parcours avec licence.

## Mise à jour — lyres, groupe de lyres, sélection mixte (2026-12-09)

Wireframes : `docs/wireframes/lyre-widget-wireframe.html` et `docs/wireframes/selection-widgets-wireframe.html`.

- **Lyre seule** : onglets **Direct** (direction + couleur dans la même fenêtre), **Look** (gobo, prisme, focus), **Effet** (strobe), puis Avancé si des canaux restent (reset…). Plus d'onglet Couleur à part pour un projecteur qui bouge (`tabsOfModules`, `labelOfTab` dans `lib/controlShell.ts`).
- **Groupe de lyres** (même famille, plusieurs projecteurs) : mêmes onglets, plus une pastille par lyre (clic = la retirer) et le bouton **Miroir** (existant `SYM`, visible seulement avec 2 projecteurs ou plus).
- **Sélection mixte** (familles différentes) : l'intersection se fait sur des **capacités** (couleur, strobe), pas sur les modules de famille. Onglets **Couleur** et **Effet** (strobe commun) ; **Direct** et **Look** sont grisés avec explication. Un PAR sans canal strobe retire l'onglet Effet.
- **Couleur commune** : RVB exact pour PAR/COB (COB : blancs à 0), case la plus proche de la roue pour une lyre (`lib/lyreWheel.ts`).
- **Hauteur du tiroir bas** : passe de 210 à 320 px (au plus) seulement sur l’onglet Direct d’une lyre ; l’en-tête est sur deux lignes fixes (champs + onglets, puis Intensité + 0/50/100 + Allumer) ; les formes de mouvement du pad (Cercle, 8, Sweep, Random) sont retirées de Direct, elles reviendront dans Effet (phase 2) (`controlsDrawerTall` dans `uiSlice`, lu par `DrawerBottom`).
- **À valider sur le matériel** : calibrage de la roue (8 crans provisoires), valeurs de strobe génériques (Lent 60, Moyen 140, Rapide 230), et que Allumer ouvre bien le shutter d'une lyre.

## 2026-12-12 : un seul Allumer / Éteindre (phase 1)

Avant : trois boutons qui ne faisaient pas la même chose (carte « Mes projecteurs » : tout à 255, mémoire dans
`locateRestore` ; tiroir : mise à zéro avec `offSnapshot` ; inspecteur : mise à zéro sans mémoire). Les deux mémoires ne
se partageaient pas et la carte gardait un état « allumé » à part.

Décisions :
- **Allumer retrouve les valeurs d'avant.** Sans mémoire : gradateur à fond ; si aucune couleur n'est allumée, les couleurs
  principales aussi (sinon le projecteur reste noir). Éteindre met à 0 tous les canaux de lumière (les deux blancs d'un COB inclus).
- **« Allumé » est lu dans le DMX vivant**, jamais dans un état séparé : gradateur > 0, sinon une couleur > 0.
- Logique pure dans `lib/fixtureLight.ts` (testée : `tests/fixtureLight.test.ts`), instance partagée branchée sur le moteur
  dans `lib/fixtureLightEngine.ts`. Carte, tiroir et inspecteur l'utilisent tous.
- Le tiroir se redessine sur les changements DMX (`subscribeDmxStore`, au plus 10 fois par seconde) au lieu d'un `setInterval` de 200 ms.
- Le **repérage** de la vérification guidée (tout à fond 3 secondes, puis retour) reste un geste à part : `pulseFixture` dans PatchPanel.

À valider sur les vraies lyres : Allumer ouvre-t-il le shutter (le strobe/shutter n'est pas dans les canaux de lumière).
