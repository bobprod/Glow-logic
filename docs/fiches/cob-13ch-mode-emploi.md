# Mode d'emploi : projecteur COB LED 13CH (Yiflamefly 260W, 2 COB + 48 RGB)

Source : `mode emploi.pdf` (Downloads), extraction texte avec `pdftotext -layout`.
La notice existe aussi en allemand (annexe). Seule la version anglaise est reprise ici, le contenu est identique.

> Note de conversion : les tableaux de la notice ont été recomposés à partir du texte extrait. Les contradictions de la notice sont signalées par ⚠️ et ne sont pas corrigées.

---

## Sécurité (résumé)

1. Brancher sur une prise mise à la terre.
2. Installer dans un endroit ventilé, à au moins 50 cm de toute surface. Ne pas bloquer les fentes de ventilation.
3. Couper l'alimentation avant toute opération.
4. Température ambiante maximale : 40 °C (45 °C maximum). Ne pas utiliser au-delà.
5. En cas de panne, arrêter immédiatement. Ne pas réparer soi-même. Contacter le support technique.
6. Ne pas exposer les yeux à la source lumineuse (risque d'épilepsie chez les personnes sensibles).
7. Décoratif uniquement, pas pour l'éclairage domestique ordinaire.
8. Fusible : le remplacer par un fusible de mêmes caractéristiques. Si le fusible saute encore, ne plus utiliser l'appareil et contacter le support.
9. Fixer l'appareil avec les trous du support, ne pas passer sous ou au-dessus de l'appareil. Installation par un professionnel, hors de portée des enfants et des personnes âgées.
10. Fin de vie : ne pas jeter avec les ordures ménagères (recyclage DEEE).
11. Nettoyage : débrancher, essuyer avec un chiffon sec, pas de produit agressif.

---

## Paramètres techniques

| Paramètre | Valeur |
|---|---|
| Tension | AC 100–240 V, 50/60 Hz |
| Source lumineuse 1 | 2 × COB LED (100 W chacun) |
| Source lumineuse 2 | 48 × LED RGB (0,2 W) |
| Canaux | 13CH |
| Modes de contrôle | DMX512, son (sound activated), maître-esclave, automatique |

---

## Commandes et affichage

Touches : **MENU** (fonction), **UP** (+), **DOWN** (−), **ENTER** (confirmer).

Procédure : `MENU` pour choisir la fonction → `ENTER` pour entrer → `UP`/`DOWN` pour régler → `ENTER` pour confirmer.

| N° | Affichage | Description |
|---|---|---|
| 1 | — | Réglage de l'adresse DMX 512 |
| 2 | — | Réglage de l'adresse DMX 512, mode 13CH |
| 3 | Valeur | Blanc chaud, de sombre à clair |
| 4 | Valeur | Blanc, de sombre à clair |
| 5 | Valeur | Rouge, de sombre à clair |
| 6 | Valeur | Vert, de sombre à clair |
| 7 | Valeur | Bleu, de sombre à clair |
| 8 | Valeur | Strobe : démarre au-dessus de 5, vitesse croissante, 255 = le plus rapide |
| 9 | Valeur | 20 effets intégrés à choisir (Auto effects) |
| 10 | Valeur | ENTER pour régler la vitesse : avant 0–127, arrière 128–255. Plus la valeur est grande, plus c'est rapide |
| 11 | Valeur | Mode son : ENTER pour régler la sensibilité, 01–15. Plus la valeur est grande, plus le son est sensible |

⚠️ Le menu parle de « 20 effets » (point 9), la table des effets en annexe en liste 25 COB et 30 RGB. Voir section Effets.

---

## Canaux DMX (mode 13CH)

| CH | Valeur | Fonction |
|---|---|---|
| CH1 | 000–255 | Gradateur général |
| CH2 | 005–255 | Strobe général (⚠️ « démarre au-dessus de 5 ») |
| CH3 | 000–255 | COB 1, blanc chaud |
| CH4 | 000–255 | COB 1, blanc |
| CH5 | 000–255 | COB 2, blanc chaud |
| CH6 | 000–255 | COB 2, blanc |
| CH7 | 000–255 | RGB rouge |
| CH8 | 000–255 | RGB vert |
| CH9 | 000–255 | RGB bleu |
| CH10 | 005–255 | Effet COB (un effet tous les 9 valeurs, voir annexe). 245–255 = mode son (⚠️ voir ci-dessous) |
| CH11 | 000–255 | Vitesse de l'effet COB : avant 0–127, arrière 128–255 |
| CH12 | 000–255 | Effet RGB (un effet tous les 7 valeurs, 0–4 = aucun) |
| CH13 | 000–255 | Vitesse de l'effet RGB : avant 0–127, arrière 128–255. En mode son : sensibilité 0–255 (⚠️ voir ci-dessous) |

### Contradictions de la notice

- **CH10, début du mode son** : le tableau des canaux dit **245–255**, l'annexe dit **221–244** (et 245–255 n'est pas décrit). À tester sur l'appareil.
- **Sensibilité du son** : le canal est indiqué comme CH13 (0–255), le menu la règle sur 01–15. La correspondance exacte est à confirmer.
- **CH2, strobe** : le tableau indique 005–255, le texte dit « au-dessus de 5 ». Le seuil exact (5 ou 6) est à confirmer.

---

## Effets intégrés (annexe 1)

### Effets COB (CH10, mode 10CH)

| Valeur CH10 | Fonction |
|---|---|
| 0–4 | Aucun effet |
| 5–13 | COB effet 1 |
| 14–22 | COB effet 2 |
| 23–31 | COB effet 3 |
| 32–40 | COB effet 4 |
| 41–49 | COB effet 5 |
| 50–58 | COB effet 6 |
| 59–67 | COB effet 7 |
| 68–76 | COB effet 8 |
| 77–85 | COB effet 9 |
| 86–94 | COB effet 10 |
| 95–103 | COB effet 12 |
| 104–112 | COB effet 13 |
| 113–121 | COB effet 14 |
| 122–130 | COB effet 15 |
| 131–139 | COB effet 16 |
| 140–148 | COB effet 17 |
| 149–157 | COB effet 18 |
| 158–166 | COB effet 19 |
| 167–175 | COB effet 20 |
| 176–184 | COB effet 21 |
| 185–193 | COB effet 22 |
| 194–202 | COB effet 23 |
| 203–211 | COB effet 24 |
| 212–220 | COB effet 25 (boucle) |
| 221–244 | Mode son (⚠️ selon l'annexe) |
| 245–255 | Mode son (⚠️ selon le tableau des canaux) |

⚠️ La notice ne donne aucune plage pour l'effet COB 11 (entre 86–94 et 95–103), la table est sautée.

Pas : **9** entre les effets (⚠️ le tableau des canaux dit « un effet tous les 7 valeurs » sans précision de canal, ce qui est ambigu).

### Effets RGB (CH12, mode 12CH)

| Valeur CH12 | Fonction |
|---|---|
| 0–4 | Aucun effet |
| 5–11 | Effet de remplissage 1 |
| 12–18 | Effet de remplissage 2 |
| 19–25 | Effet de remplissage 3 |
| 26–32 | Effet de remplissage 4 |
| 33–39 | Effet de remplissage 5 |
| 40–46 | Effet de remplissage 6 |
| 47–53 | Effet de remplissage 7 |
| 54–60 | Effet de remplissage 8 |
| 61–67 | Effet de remplissage 9 |
| 68–74 | Effet de remplissage 10 |
| 75–81 | Effet de remplissage 11 |
| 82–88 | Effet de remplissage 12 |
| 89–95 | Effet de remplissage 13 |
| 96–102 | Effet de remplissage 14 |
| 103–109 | Effet de remplissage 16 |
| 110–116 | Effet de remplissage 17 |
| 117–123 | Effet de remplissage 18 |
| 124–130 | Effet de remplissage 19 |
| 131–137 | Effet de remplissage 20 |
| 138–144 | Effet de remplissage 21 |
| 145–151 | Effet de remplissage 22 |
| 152–158 | Effet de remplissage 23 |
| 159–165 | Effet de remplissage 24 |
| 166–172 | Effet de remplissage 25 |
| 173–179 | Effet de remplissage 26 |
| 180–186 | Effet de remplissage 27 |
| 187–193 | Effet de remplissage 28 |
| 194–200 | Effet de remplissage 29 |
| 201–207 | Effet de remplissage 30 (boucle) |
| 208–255 | Non décrit dans la notice |

⚠️ L'effet 15 n'a pas de plage dans le tableau source (il est sauté entre 96–102 et 103–109).

---

## Vitesse des effets

- **Avant** : valeur 0–127, plus la valeur est grande, plus c'est rapide.
- **Arrière** : valeur 128–255, plus la valeur est grande, plus c'est rapide.

S'applique à CH11 (COB) et CH13 (RGB).

---

*Fin de la conversion. Version allemande de la notice non reprise (même contenu).*
