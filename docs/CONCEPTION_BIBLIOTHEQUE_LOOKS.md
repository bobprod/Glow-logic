# Bibliothèque de looks prêts à l'emploi

Conception du 6 décembre 2026. Aucun code n'est écrit : ce document fixe le concept, l'architecture et le découpage en phases.

## 1. Le besoin

Un débutant ne sait pas régler une lyre (pan, tilt, strobe) ni enregistrer un look. Il doit pouvoir :

1. voir des looks prêts à l'emploi, avec une icône qui montre ce qu'ils font ;
2. en choisir un et le déposer sur un pad de l'APC mini ;
3. obtenir ainsi une scène prête pour le live (pads, APC) ou pour le séquençage (timeline, DJ auto).

Emplacement : le panneau « Looks » de la vue DESIGN (étape Programmer), à droite. Ce panneau devient deux onglets : « Prêts à l'emploi » (nouveau) et « Mes looks » (l'actuel `LooksBoard`, inchangé).

## 2. Ce que fait rekordbox Lighting (recherche)

Sources : guide officiel « LIGHTING mode Operation Guide » (rekordbox 6.6.0), forum Pioneer DJ, vidéo d'écran de l'utilisateur du 6 décembre.

| Concept rekordbox | Rôle | Équivalent Glow Logic |
|---|---|---|
| Scène (scene) | Effet composé de plusieurs types de projecteurs, 4 à 64 mesures | Recette |
| Banque (bank) | Variantes de scènes : COOL, NATURAL, HOT, SUBTLE, WARM, VIVID, CLUB 1, CLUB 2 | Palette de recettes |
| Ambiance (mood) | HIGH, MID, LOW, déduite du tempo et de l'audio | Énergie |
| Phrase | Intro, Up, Down, Chorus, Bridge, Verse, Outro. Une scène par phrase | Moment |
| Mode Ambient | Les effets tournent sans morceau (INTERLUDE 1 à 6) | Mode Ambiance |
| Contrôle en live | Pads du contrôleur : mood, bank, couleur (rouge, vert, bleu, magenta, jaune, cyan, blanc, utilisateur), strobe (rapide, moyen, lent, off), blackout | Pads de commande globaux |
| Éditeur de scène | Par projecteur : ancrages d'intensité, COLOR, COLOR TRANSITION, STROBE, PATTERN | Réglages d'une recette |
| Motifs de lyre | 9 motifs : Circle, Eight, Line, Line2, Diamond, Square, SquareChoppy, Leaf, Lissajous, avec largeur, hauteur, décalage, rotation, cycle, direction, boucle ou aller-retour | Famille « Mouvement » |
| DMX Direct Control | Pilotage manuel de canaux que rekordbox ne connaît pas (fumigène, boule à facettes) | Déjà couvert par les modules du tiroir CONTRÔLES |

Ce qui fonctionne bien : une grille de vignettes visuelles, le tri par ambiance et par banque, et le fait de pouvoir tout changer sans toucher au DMX.

Limites à ne pas copier : seuls gradateur, strobe, couleur et pan/tilt sont pilotés ; un changement d'ambiance en direct déclenche une scène dont l'opérateur ne voit pas le nom ; les scènes de 8 mesures chevauchent la suivante d'un temps (bug signalé sur le forum) ; matériel limité à des interfaces certifiées.

## 3. Principe : une recette décrit des rôles, pas des canaux

Un look enregistré actuel garde des numéros de canaux bruts (`dmxValues: {1:127, 3:127, 6:255…}`). Il ne fonctionne que sur le matériel de celui qui l'a enregistré. Une recette doit marcher sur n'importe quel parc.

Une recette décrit ce qu'on veut par rôle (laver, bouger, strober) et par famille. À l'application, la fonction de résolution traduit en canaux DMX selon le patch. Le code existant en fait déjà une partie : `effectPresets.ts` (rôles, oscillateurs), `fixtureCategories.ts` (19 familles), `controlProfiles.ts` (modules par famille), `fixtureChannels.ts` (plages de canaux).

```ts
type LookRecipe = {
  id: string;
  name: string;                      // « Rouge au sol »
  description: string;               // une phrase pour un débutant
  category: "ambiance" | "couleur" | "mouvement" | "position" | "impact" | "transition";
  pack?: string;                     // « soiree-club », « mariage »…
  energy: 1 | 2 | 3 | 4 | 5;         // sert au tri HIGH, MID, LOW
  moments: Moment[];                 // intro, build, drop, break, outro, ambiance
  layers: RecipeLayer[];
  params: { hue?: true; speed?: true; intensity?: true; scope?: true };
  safety: { strobe: "none" | "slow" | "mid" | "fast" };
};

type RecipeLayer =
  | { target: "wash"; color: ColorSpec; dimmer?: number; pulse?: "beat" | "bar" }
  | { target: "mover"; position?: PositionPreset; pattern?: MotionPattern; color?: ColorSpec }
  | { target: "strobe"; rate: "slow" | "mid" | "fast"; duty: number }
  | { target: "effect"; effectId: string };      // réutilise effectPresets (spectre, vague…)
```

`wash` = PAR LED, barres LED, blinders, lyres wash. `mover` = lyres spot, beam, scanners. `strobe` = strobes, ou le canal strobe de n'importe quel appareil. Les familles dangereuses (laser, pyro) et les effets à armer (fumigène, hazer, CO₂) ne sont jamais dans une recette.

## 4. Catalogue de départ (environ 44 recettes)

| Catégorie | Recettes |
|---|---|
| Ambiances (8) | Chaude, Froide, Naturelle, Discrète, Club violet, Lagon, Coucher de soleil, Nuit |
| Couleurs fixes (7) | Rouge, Vert, Bleu, Magenta, Jaune, Cyan, Blanc |
| Couleurs animées (6) | Spectre, Vague de lumière, Chenillard, Rouge vers blanc, Alternance deux couleurs, Respiration |
| Mouvement (8) | Cercle, Huit, Éventail, Losange, Carré, Feuille, Lissajous, Poursuite |
| Positions (5) | Face, Public, Sol, Plafond, Centre |
| Impacts (6) | Flash blanc, Strobe lent, moyen, rapide, Rouge au sol avec strobe 50 %, Noir bref, Pulse sur le temps |
| Transitions (4) | Montée (8 mesures), Chute, Break, Fondu de sortie |

Packs, remplissent une rangée de 8 pads d'un coup : Soirée DJ, Mariage, Lounge, Concert. Un pack ne propose que ce que le parc sait jouer.

L'exemple de l'utilisateur (« pan en bas, tilt, strobe 50 % en rouge ») est la recette « Rouge au sol » : `mover` avec position Sol, `wash` rouge, `strobe` duty 0.5.

## 5. Résolution : de la recette aux canaux

`resolveRecipe(recipe, params, fixtures, scope)` est une fonction pure. Elle retourne :

- `dmxCommands` : la partie fixe (couleur, intensité, position, strobe) ;
- `effectLayers` : la partie animée, réutilisant le pilote d'oscillateurs existant (calé sur le tempo) ;
- `coverage` : `{ used: 6, total: 6, ignoredFamilies: ["Barre"] }` ;
- `warnings` : « Positions non calibrées pour la lyre 2 ».

Règles :

1. Une couche sans projecteur compatible est ignorée en silence, mais comptée dans `coverage`.
2. Liste blanche de canaux : gradateur, RVB(W), roue de couleur, pan, tilt, strobe, gobo, prisme. Jamais `reset`, `lamp`, `mode`, vitesse de réglage. Cela protège la lyre de l'utilisateur (Beam Mini 12 canaux : CH12 Reset ne dépasse jamais 250, CH8 roue de couleurs jamais au-delà de 125).
3. Roue de couleur : on utilise la table de tranches de la fiche du projecteur ; à défaut, la table standard, avec un assistant de calibrage (comme MyStrow).
4. Positions : Face, Public, Sol dépendent de l'installation. Première utilisation : « Calibrer les positions » (l'utilisateur place la lyre avec le pad XY du tiroir et enregistre « Face »). Sans calibrage : Centre uniquement, avec un avertissement.
5. Sorties bornées par `channelRange` de chaque canal.

## 6. Pad vivant

Le pad garde la recette plutôt que de figer les valeurs. Champ ajouté, optionnel, donc rétrocompatible avec les projets existants :

```ts
SmartPad.recipe?: { id: string; params: RecipeParams; scope: "all" | "selection" | { family: string } };
```

- Au déclenchement, la recette est résolue contre le patch courant : si l'utilisateur ajoute une lyre, le pad en profite.
- Un cache `dmxCommands` reste sur le pad : la timeline (`padToClip`) et le retour LED de l'APC fonctionnent sans changement.
- « Figer » (menu du look) copie la résolution actuelle et supprime `recipe` : le look devient un look enregistré classique, modifiable avec REC.

## 7. Suggestions pour débutant

`suggestRecipes(catalogue, patch, context)` classe les recettes :

- équipement : un look sans projecteur compatible n'est pas proposé dans « Pour vous » (il reste visible, grisé, dans sa catégorie avec « Nécessite une barre LED ») ;
- mode : Live DJ (impacts, mouvement, énergie 3 à 5), Soirée (ambiances et couleurs), Ambiance (énergie 1 à 2, rien de strobe) ;
- moment : intro, montée, chute, break, outro (utile pour le DJ auto et les packs) ;
- déjà posés : on évite de proposer 3 fois la même couleur.

Chaque suggestion garde sa raison (« Adapté à vos 2 lyres »), affichée dans le détail.

## 8. Interface

Voir le wireframe interactif de la conversation. Éléments :

- onglets « Prêts à l'emploi » et « Mes looks » ;
- « Votre parc détecté » (PAR ×4, Lyres ×2…), sélecteur de mode, catégories « Pour vous, Couleurs, Mouvement, Impacts, Ambiances » ;
- grille de cartes à 2 colonnes : icône animée au survol, nom, familles concernées, badge strobe ;
- détail de la carte choisie : description, compatibilité (coche verte, croix orange), nombre de projecteurs utilisés, 3 curseurs (teinte, vitesse, intensité), bouton « Aperçu » ;
- pied : « Pack de démarrage » (remplit la première rangée libre).

Icônes : générées en SVG à partir de la recette (faisceaux colorés, trajectoire en pointillés pour le mouvement, éclair pour le strobe, ondulation pour les vagues). Aucune image à fabriquer ; l'icône reflète toujours les réglages (teinte, vitesse).

## 9. Glisser-déposer

| Appareil | Geste |
|---|---|
| PC (souris) | Glisser la carte vers un pad de l'APC mini, du panneau Looks ou de la liste de pads. Format `application/x-glow-recipe` avec l'identifiant et les réglages. |
| Tablette (tactile) | Le glisser natif ne marche pas au doigt : on touche la carte (elle s'arme), puis on touche un pad libre. Un glissé par pointeur peut venir plus tard. |
| Clavier | Carte au focus, Entrée arme, flèches choisissent le pad, Entrée dépose. |
| Rangée | Déposer un pack sur le bouton de scène d'une rangée remplit les 8 pads. |

Pendant l'armement : les pads libres s'encadrent en accent ; un pad occupé affiche « Remplacer » ; Annuler dans le toast (l'historique `undoHistory` couvre déjà l'ajout et la suppression de pads).

Placement : `firstFreeSlot` pour « prochain pad libre ». `qlcWidget = 80 + page * 16 + slot` comme les looks actuels.

## 10. Intégrations

- APC et live : aucune modification de `MidiListener`. Les pads sont des `SmartPad` normaux. Plus tard, couleur de la LED du pad = couleur dominante de la recette.
- Timeline : la palette `LooksPalette` (format `application/x-glow-look`) liste déjà tous les pads, donc les pads de recette. Plus tard : glisser une recette directement, qui crée le pad implicite.
- DJ auto : `phraseMap` référence un identifiant de recette par moment. Les packs servent de table par défaut ; l'opérateur remplace phrase par phrase, comme dans rekordbox.
- Séquençage : « Montée », « Chute », « Break » sont des recettes de transition de 4 à 16 mesures.

## 11. Sécurité

- Les familles `hazard` et `effect` sont exclues du catalogue et de la résolution.
- Strobe : badge sur la carte. Le niveau « rapide » demande une confirmation la première fois. Le niveau par défaut est « moyen ». Au-delà de 3 éclairs par seconde, c'est une gêne pour les personnes photosensibles : le badge le dit en clair.
- Aperçu : par défaut visuel (le plan s'anime) ; « Tester sur la vraie lumière » est un choix explicite, absent du mode PERFORM.
- Aucune recette n'écrit un canal hors liste blanche (voir §5).

## 12. Fichiers

Nouveaux :

- `src/lib/lookRecipes/types.ts`, `catalog.ts`, `resolve.ts`, `suggest.ts`, `iconSpec.ts`
- `src/components/smart/LookLibrary.tsx`, `LookCard.tsx`, `LookIcon.tsx`, `LookDetail.tsx`
- `tests/lookRecipes.catalog.test.ts`, `lookRecipes.resolve.test.ts`, `lookRecipes.suggest.test.ts`

Modifiés :

- `AppShell.tsx` (onglets dans le panneau Looks)
- `smartModeSlice.ts` (champ `recipe`, `addSmartPadFromRecipe`)
- `ApcPadGrid.tsx`, `ApcMiniPanel.tsx` (zones de dépôt)
- `LooksBoard.tsx` (menu : « Figer », badge recette)

## 12 bis. Phase 1 livrée (6 décembre 2026)

Écarts par rapport à la conception :

- Modèle de recette **plat** (couleur, niveau, respiration, lyre, strobe) au lieu de couches : plus simple pour 20 recettes. Les couches reviendront si le catalogue grandit.
- Les parties animées (motif de lyre, arc-en-ciel, respiration) sont **générées en images** (`SceneMotion`, 20 images par seconde pour une lyre, 8 pour une teinte) et jouées par le lecteur de mouvement existant. Pas de calage sur le tempo pour l'instant, la durée d'un tour est fixe (4 à 8 secondes).
- Le pad garde la recette (`recipe`) et un cache DMX, mais il n'est **pas** re-résolu au déclenchement : si le patch change, il faut ré-ajouter le look. La résolution à la volée est prévue avec les réglages (phase 4), qui évitera aussi de stocker les images.
- Pas de glisser-déposer : un bouton « + » sur chaque carte et « Ajouter aux pads » dans le détail placent le look à la première case libre.
- Lyres à roue de couleurs sans RVB : faisceau blanc, avec un avertissement (calibrage de la roue non fait).

Code : `src/lib/lookRecipes/` (types, catalogue, résolution, icônes, teinte), `LookLibrary.tsx`, `LookIcon.tsx`, `LooksPanel.tsx` (onglets). Tests : `lookRecipes.catalog.test.ts`, `lookRecipes.resolve.test.ts`.

## 13. Phases

| Phase | Contenu | Test |
|---|---|---|
| 1 | Types, catalogue de 20 recettes, résolution, icônes, onglet avec ajout « prochain pad libre » | Chaque recette valide ; aucun canal hors liste blanche ; couverture exacte |
| 2 | Glisser-déposer PC, armement tactile, zones de dépôt, annulation | Placement, remplacement, page pleine |
| 3 | Suggestions, mode, parc détecté, packs, remplissage de rangée | Classement selon des patchs types |
| 4 | Réglages (teinte, vitesse, intensité, portée), « Figer », aperçu | Les réglages changent la résolution |
| 5 | Calibrage des positions, LED des pads, timeline directe, DJ auto | Positions mémorisées par projecteur |

La phase 1 suffit pour voir le principe fonctionner de bout en bout.

## 14. Décisions à confirmer

1. Mot utilisé dans l'interface : « Look » (proposé), alors que rekordbox dit « scène ».
2. Pad vivant par défaut (proposé) ou figé par défaut.
3. Aperçu : visuel seulement (proposé) ou lumière réelle.
4. Contenu du pack de démarrage : les 8 premières recettes compatibles, ou une liste fixe choisie par l'utilisateur.
5. Calibrage des positions : obligatoire avant d'utiliser Face, Public, Sol, ou simple avertissement.

## 15. Risques

- Les positions dépendent de l'installation : sans calibrage, une lyre peut éclairer le plafond au lieu du sol.
- Les roues de couleur varient d'un modèle à l'autre : une recette « rouge » peut donner une autre teinte sans table de tranches.
- Le catalogue doit rester court et soigné : 44 recettes bien faites valent mieux que 200 génériques.
- Le glisser-déposer natif n'existe pas au toucher : l'armement en deux touches doit être aussi agréable.
