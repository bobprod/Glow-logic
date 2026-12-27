# Plan maître — Glow Logic

> **Fichier de référence unique.** Tout agent (Claude, Codex, humain) lit ce fichier avant de commencer, et le met à jour à la fin de chaque étape.
> Dernière mise à jour : 2026-12-27. Source du plan : `Show Core, nettoyage, banque de looks, timeline et intégrations` (plan approuvé, copie hors dépôt dans `~/.claude/plans/`).

---

## 1. Règles de travail (obligatoires)

1. **Base** : toute branche part de `history/2026-11-clean`, la branche par défaut (`git fetch` puis `git checkout -b <nom> origin/history/2026-11-clean`). `main` est en retard : ne pas en partir.
2. **Une branche par étape** : nommage `phaseN/<sujet-court>` (ex. `phase0/tests`, `phase1/command-bus`), ou `fix/...`, `docs/...`, `refactor/...` pour les travaux hors phase.
3. **Une PR par étape.** Pas de commit direct sur `history/2026-11-clean` ni sur `main`.
4. **Fusion** : seulement quand (a) la CI GitHub est verte, (b) le propriétaire a dit oui pour cette PR précise. Jamais de fusion automatique.
5. **Vérification locale avant PR** : `npm run verify` (racine), `npm run test:unit` (web), `npm run test:all` (server), et les tests Playwright concernés. Toute modification du patch, des looks, de la timeline ou de la sortie passe aussi `npm run test:sortie` (racine, port 3005 libre) : il mesure ce qui sort vraiment en Art-Net.
   Une panne connue y porte le numéro de sa tâche ; quand elle est réparée, le test demande de retirer ce numéro.
6. **Mise à jour du plan** : à la fin de chaque étape, la ligne de l'étape dans ce fichier passe de ⬜ à ✅ (dans la même PR).
7. **Secrets** : aucune clé, jeton ou mot de passe dans le dépôt. Les fichiers `.env` restent ignorés. Une clé détectée par GitHub = arrêt et signalement, jamais de contournement.
8. **Pas de suppression** de branches, de commits ou de fichiers de données sans accord explicite.

---

## 2. État réel au 2026-12-27

| Phase | Contenu | Statut | Preuve |
|---|---|---|---|
| 0.1 | Chemin de base configurable (`GLOW_DB_PATH`) | ✅ | `apps/server/services/database.ts` |
| 0.2 | Tests branchés (serveur `test:all`, web `run-all`) | ✅ | `test:unit` web lance tous les `*.test.ts` (PR #12) |
| 0.3 | Corrections bloquantes (navigation, multi-univers, événements, erreurs) | ✅ | PR #2, #8 ; navigation `designStep`, `/glow/blackout`, `/glow/bpm`, toasts |
| 0.3b | Touche `s` (garde zones éditables) | ✅ | PR #8 |
| 0.4 | Suppressions et découpage de `index.ts` en routeurs | ✅ | PR #2, #4, #6 ; routes `routes/{system,data,hardware,llm,fixtureScan}.ts` |
| 0.4b | Dette : gros fichiers à découper | 🟡 | `PatchPanel.tsx` découpé (~650 lignes, le reste dans `components/patch/`) ; restent `SmartDashboard.tsx` (~1 800) et `MacroTimeline.tsx` (~2 200) |
| 0.5 | Sortie Art-Net mesurée par des tests | ✅ | `test:sortie` : `apps/server/tests/sortieArtnet.test.ts` et `apps/web/tests/sortie-artnet.spec.ts` |
| 0.6 | Patch enregistré sur le serveur (univers, adresse, retrait), seule source pour tous les navigateurs | ✅ | `PUT /api/fixtures/:id/patch`, `apps/web/src/lib/patchServer.ts` |
| 1 | Bus de commandes, registre de sorties | 🟡 | `core/commandBus.ts` (OSC, contrôle live, actions de show) et `core/outputs/registry.ts` (branché dans `dmxRouter`), testés. L'écran a encore deux chemins d'envoi : `dmx_update` et `smart:*` |
| 2 | Horloge musicale, adaptateurs d'entrée | 🟡 | `core/musicalClock.ts` et `core/inputs/` écrits et testés, pas encore branchés au serveur ; `oscControl` écoute toujours le port 7800 |
| 3 | Machine à modes, phrases, banque de looks | 🟡 | `core/modeMachine.ts` écrit et testé, pas encore branché ; bibliothèque « Prêts à l'emploi » (`LookLibrary.tsx`) en place |
| 4 | Fondations UI (tokens, primitives, store, raccourcis, i18n) | 🟡 | `@theme` dans `globals.css` ; primitives écrites et testées dans `components/ui/primitives/`, pas encore utilisées par les écrans |
| 5 | Shell par mode, timeline par voies, ManualView, DJ Auto | ⬜ | `MacroTimeline` non réécrit |
| 6 | Ableton Link (Carabiner) | ⬜ | Rien |
| 7 | Intégrations vidéo (Resolume, vMix, OBS) | 🟡 | Commandes Resolume (`services/resolume.ts`) ; rien pour vMix ni OBS |
| 8 | Tablette et téléphones du public | ⬜ | Rien |
| 9 | Synchro avancée (ANLZ, Pro DJ Link), show-core | ⬜ | Conditionné au test Wireshark XDJ-RX (non fait) |

---

## 3. Décisions utilisateur en attente (à trancher avant la phase concernée)

| # | Sujet | Phase | Recommandation écrite |
|---|---|---|---|
| D1 | rkbx_link : source de phrases principale pour DJ AUTO ? | 2-3 | Repli audio gratuit ; ANLZ = voie long terme |
| D2 | Ableton Link : Carabiner ou addon natif ? | 6 | Carabiner |
| D3 | Test Wireshark XDJ-RX : qui, quand ? | 9 | Conclusion attendue : pas de Pro DJ Link |
| D4 | Téléphones du public : priorité ou non ? | 8 | Aucune recommandation écrite |
| D5 | Exposition réseau : localhost par défaut, « Distant / Public » opt-in | 8 | Oui (proposition du plan) |
| D6 | Double chemin de rendu (navigateur en Manuel, serveur en DJ AUTO) | 3-9 | Oui jusqu'à la phase 9 |
| D7 | Touche Espace : blackout déplacé vers B ou Maj+Espace ? | 4 | Aucune recommandation écrite |
| D8 | Table phrase → look par défaut | 3 | Aucune ; valider sur un vrai set |
| D9 | Contenu des looks préfabriqués (palettes, ambiances, mouvements) | 3 | Aucune |
| D10 | Vidéo Rekordbox (20261129-2201-15) : introuvable dans le dépôt | 2 | À fournir |

---

## 3b. Spécifications issues de l'analyse de MyStrow (interopérabilité)

Source : lecture du comportement observé (noms, constantes, structure des fonctions) dans l'application installée, à des fins de compréhension. Aucun code n'est copié : chaque point sera conçu et codé par nos moyens, à partir de la spécification ci-dessous et des standards publics (Art-Net, FTDI).

| # | Spécification | Phase | Critère de réussite |
|---|---|---|---|
| S1 | Un seul émetteur DMX actif à la fois : tout changement de transport arrête les autres | 1 | Changer de transport ferme le précédent ; jamais deux écritures simultanées |
| S2 | Entrée Art-Net : écoute UDP 6454 sur un univers choisi ; ignore sans erreur les paquets non ArtDMX ; écarte sa propre IP ; dédoublonne par numéro de séquence | 2 | Tests sur trames brutes : ArtDMX valide accepté, ArtPoll ignoré, doublon écarté |
| S3 | Entrée Art-Net : statut explicite (désactivé, en attente, en réception, mauvais univers, erreur) | 2 | Statut affiché et testé pour chaque état |
| S4 | Avertissement de boucle : si l'univers d'entrée est aussi émis par une sortie, alerter | 1-2 | Alerte visible quand entrée = sortie |
| S5 | Univers inattendu : si des données arrivent sur un autre univers, proposer de basculer | 2 | Proposition affichée ; aucune bascule automatique |
| S6 | Moniteur DMX lecture seule : sortie active = tampon réel ; sortie coupée = calcul dans un tampon séparé, tampon réel intact | 4-5 | Test : sortie coupée ne modifie pas le tampon réel |
| S7 | Migration d'ancien patch : ne reprendre que le minimum utile et lister les écarts | 5 | Fichier d'ancien format de test ; écarts documentés |
| S8 | Erreurs de port traduites en action : « port occupé par une autre application », « aucun port configuré » | 1 | Messages testés sur occupation et accès refusé |
| S9 | Conversion niveau DMX 0–255 vers 0–100 : bornage et arrondi, à comparer avec notre moteur | 1 | Tests aux bornes 0, 255 et hors plage |

---

## 4. Décisions Git à prendre (avant la reprise)

| # | Sujet | État |
|---|---|---|
| G1 | 84 commits locaux de l'ancienne `main` | Conservés dans la branche locale `main-local-ancien`. Un commit (`4b5f538`) contient des clés API : **non poussé** (protection GitHub). |
| G2 | Clés API exposées | OpenRouter ✅ révoquée, Mistral ✅ révoquée, **GitHub à révoquer** (propriétaire). |
| G3 | Branches locales sans remote (42) et PR fermées sans fusion (#1, #7, #10) | À examiner, à supprimer seulement sur accord. |
| G4 | Worktrees orphelins `.claude/worktrees/wf_506bdd72-*` | À vérifier, non supprimés. |

---

## 5. Séquence des prochaines étapes (ordre imposé)

1. **Sécurité** : révoquer la clé GitHub (G2). Vérifier qu'aucune clé n'est dans les fichiers suivis.
2. **Phase 0 — finir** : reste de 0.4b ; décision D7.
3. **Phase 1 — finir** : un seul chemin d'envoi depuis l'écran.
4. **Phase 2 — brancher** l'horloge musicale. Bloquée par D1 et D3 pour les adaptateurs rkbx.
5. **Phase 3 — brancher** la machine à modes, et les looks. Bloquée par D8 et D9.
6. **Phase 4** : fondations UI (peut démarrer en parallèle de la phase 1, sur une autre branche).
7. **Phases 5 à 9** : dans l'ordre, chacune après la précédente.

---

## 6. Répartition des agents (lanes)

| Agent | Peut éditer | N'édite pas |
|---|---|---|
| Claude | Tests, documentation, PR de cette séquence | Code de production hors étape validée |
| Codex | Code de production de l'étape assignée | Tests hors de son étape, ce fichier |
| Humain (propriétaire) | Décisions D*, G*, fusions | — |

Chaque agent annonce dans `COORDINATION.md` la branche et les fichiers qu'il prend (« verrou »), avant de commencer.

---

## 7. Gabarit de fin d'étape

À ajouter dans `COORDINATION.md` et à cocher dans ce fichier :

```
- [ ] Étape : <nom> (branche <nom>, PR #<n>)
- Fichiers touchés : <liste>
- Vérif locale : verify / test:unit / test:all / playwright : <résultat>
- CI : <vert/rouge>
- Fusion : <oui le JJ/MM par <propriétaire> / en attente>
- Décisions prises : <ids D*>
```
