# MyStrow — catalogue des menus, boutons et fonctions

Source : vidéos d'Édition, Connexion, Affichage et À propos (28 nov. 2026) ; textes d'interface et docstrings extraits de `MyStrow.exe` en mémoire (archive PyInstaller, aucune écriture dans le dossier MyStrow). Ce document décrit ce que l'interface **montre**. La logique interne n'est pas décompilée.

## 1. Barre de menus
- **Fichier** : Nouveau Show (Ctrl+N), Ouvrir Show (Ctrl+O), Enregistrer (Ctrl+S), Enregistrer sous (Ctrl+Maj+S), Départ programmé, Récents, Importer / Exporter une configuration, Charger les mémoires par défaut, Charger les effets par défaut, Effacer les données, Quitter.
- **Édition** : Patch DMX, DMX Tester, Moniteur DMX, Éditeur d'effets, IA Lumière, Synchro lumière / vidéo, Lumière entre deux médias (Clear / Enchaîné).
- **Connexion** : Contrôle ▸, Sortie DMX ▸, Sortie Audio ▸, Sortie Vidéo ▸, Diagnostic ▸, Raccourcis clavier.
- **Affichage** : Séquenceur média, Mode Live, Surface Pads, Aucun panneau, Fenêtre externe ▸.
- **À propos** : Mises à jour, Quoi de neuf ?, Tutoriels, Matériel recommandé, Licence, Communauté ▸, Langue / Language ▸, Redémarrer.

## 2. Connexion (détail)
- **Contrôle** : Contrôleur MIDI (APC mini, APC40, APC20, MIDImix, Launchpad Mini MK1/MK2/MK3 ; détection automatique ; entrée et sortie MIDI avec leur état ; diagnostic de trafic ; LED pleine luminosité ; ajouter un contrôleur ; contrôleurs de la communauté ; importer un profil ; rescanner). Paramètres contrôleur (8 faders, pages 1/20, superposition d'effets, pad couleur sur fader baissé = flash, bouton bas-droite = TAP BPM, luminosité ON / OFF des LED). Stream Deck (connecté / installé). Entrée Externe (activer → QR code, adresse, code d'appairage à 6 chiffres, copier, désactiver). Envoyer ma config vers la tablette (récapitulatif et avertissement sur les mémoires à plusieurs cues). vMix (hôte, port 8099, détecter, tester, tableau entrée → action → cible). OBS Studio (hôte, port 4455, mot de passe, tester, tableau scène → action → cible). Manette (boutons avec pages et modificateur L2 ; sticks pan/tilt : vitesse, zone morte 12 %, course complète en secondes, cible, inverser pan / tilt, aperçu en direct). Entrée DMX pupitre (activer, table canal → tranche, patch par défaut, tout effacer, avertissement si rien n'arrive).
- **Sortie DMX** : configuration du node Art-Net (carte réseau, adresse du node, aiguillage des sorties DMX 1-4 → univers → node) ou interface USB (ENTTEC Open DMX USB, ENTTEC DMX USB Pro, Eurolite USB-DMX512 PRO MK2, OPTO OPEN DMX, USB NODE DMX, DMXKing UltraDMX Micro, autre). Pour l'USB : port COM, diagnostic, Test 100 %, Test RTS/DTR, utiliser cette interface. Envoyer un test. Assistant de câblage du boîtier : une prise réseau + une prise USB, ou une seule prise USB.
- **Sortie Audio** : envoyer un son de test ; choix du périphérique (coche sur le périphérique actif).
- **Sortie Vidéo** : envoyer un logo de test ; diffuser sur un écran (Écran 1, 1366×768) ; paramétrer la sortie vidéo : écran, taille et position (largeur, hauteur, décalage X / Y), cadrage (ajuster, ratio conservé), luminosité, cadre noir, réglage des quatre coins à la souris, afficher la mire, réinitialiser les coins, tout réinitialiser. Bouton « Sortie vidéo active — éteindre ».
- **Diagnostic** : Test RJ45 (réseau / Node Art-Net), Test USB (interface DMX), Test tablette (dépendances, serveur tablette, adresse du PC, tablettes connectées), Diagnostic complet (BRAD). BRAD enchaîne : scan réseau, ping du boîtier, ArtPoll (diffusion puis adresse), envoi de test ArtDMX, liste des projecteurs, nombre de problèmes détectés. Rapport copiable ; envoi au support par e-mail pré-rempli.
- **Raccourcis clavier** : Lecture (Espace, Page Up / Down, F1-F4 cartouches) ; Fichiers (Ctrl+N, O, S, Maj+S) ; Couleurs rapides (W blanc, R rouge, O orange, Y jaune, G vert, C cyan, B bleu, M magenta, P rose, K noir, S strobe on/off sur la sélection) ; Effets (F5-F12) ; Plan de feu (Ctrl+A, Échap, Échap ×3 éteindre tout, F faces, 1-6 groupes contre/latéraux/douches, 3 = tous contre + latéraux) ; Éditeur timeline (Espace, Ctrl+Z / Y, Suppr, Ctrl+A / C / X / V, C mode CUT, Échap).

## 3. Fenêtre principale
- **Pads** : grille colorée nommée (couleurs fixes : Rouge, Vert, Cyan, Magenta, Bleu, Jaune, Orange, Blanc, Black Light, Tous) ; effets (Strobe Classique, Strobe Lent, Strobe Alternance, Flash Couleur, Chase Blanc / Rapide / Retour / Doux, Passage Blanc, Pulse Doux, Étoile filante, Ping Pong…) ; BLACKOUT, CLEAR, REC, PLAY, NEXT, TAP TEMPO, Strobe, Sélec. Tout, Désélec., Coupe DMX, Coupe Vidéo, Stop Effets, Mes Effets.
- **Cartouches** : Cartouche 1 à 4 (SLOT 1-4), Vide une cartouche, Arrête la cartouche en cours, SANS SLOT.
- **Faders** : A, B, C, D, M01-M04, Vit. FX, Master.
- **Plan 3D** : vue des projecteurs ; bouton 3D / 2D / DMX / SELEC / CLEAR.
- **Journal** : une ligne horodatée par action (ex. « MEM 1 — fader à 0 : gobo/position »).
- **Transport** : début, lecture / pause, fin ; durée et temps restant ; Loop, Snap, Follow (selon l'écran).
- **Playlist** : Titre, Durée, Vol %, DMX ; boutons ajouter, supprimer, monter, descendre.
- **Statut** : MASTER, voyant de connexion, heure.

## 4. Fonctions de programmation (Édition)
- **Patch DMX** : liste des projecteurs (adresse, univers, groupe, canaux), profil en pastilles numérotées (Pan, PanFine, Tilt, TiltFine, Speed, Dim, Mode, ColorWheel, Gobo1, Prism, Reset…), limites de mouvement (carré à poignées, débattement 540° / 270°, appliquer à toutes les lyres), plan de feu (Aligner H/V, Répartir H/V, Répartir X à Y cm, Tout sélectionner, Désélectionner, Groupes, Renommer, Supprimer, Localiser), sélection multiple par case à cocher, Annuler / Rétablir, Auto Adresse, Enregistrer.
- **Créer votre fixture** : manuellement, ou via IA (coller un footprint, analyse, mapping vers les types MyStrow).
- **Bibliothèque** : fabricants (Générique, American DJ, Chauvet, Martin, Eurolite, Ibiza…), modèles, modes DMX, importer XML grandMA 2/3 et QLC+.
- **Éditeur de fixture** : marque, modèle, type, nom du mode, canaux typés (Dim, Strobe, Pan, Tilt, Pan fin, Tilt fin, Speed, Mode, ColorWheel, Gobo, Prism, Zoom, Iris, Shutter, Fumée, Flamme, Étincelles, Brouillard…), réordonnable, supprimable, exporter.
- **Roue de couleur** : positions DMX exactes de chaque couleur, par fixture ; éditeur de roue de gobos.
- **Presets** : valeurs nommées sur un canal Preset (Auto 1, Auto 2, Sound active…).
- **Pixels** : barres et matrices LED (Barre LED RGB, Matrice LED) avec cellule répétée détectée, adresse de base.
- **Éditeur d'effets** : bibliothèque par familles (Strobe / Flash, Chase, Lyre, Vague, Couleur…) ; table de couches (Cible, Canal, Forme, Vitesse, Amplitude, Min, Max, Décalage, Phase, Sens, Couleur, Position, Symétrie) ; Ajouter une couche ; plan de feu en direct ; En boucle / 1× ; Sortie live ; Annuler ; Sauvegarder ; Effet importé ; effets lyre (Papillon, Cercle, Figure 8, Balancier, Canon, Éventail, Infini, Pendule…).
- **IA Lumière** : nervosité, effet DROP (Flash Blanc…), niveau maximum par groupe A-H, « un seul choix à quatre entrées ».
- **Synchro lumière / vidéo** : décalage lumière en ms (vidéos seulement).
- **Lumière entre deux médias** : Clear (comme CLEAR) ou Enchaîné (pas de noir).
- **DMX Tester** : 512 faders en 4 rangées de 128 ; assistant « canaux par groupe » (1→5, suivant) ; envoyer à 100 %, envoyer les suivants, envoyer uniquement les suivants ; Full ON / Full OFF ; valeur fine ; sélecteur d'univers.
- **Moniteur DMX** : lecture seule des valeurs émises, univers par univers, canaux non nuls en couleur, compteur de canaux actifs et cadence (40 img/s).

## 5. Timeline et Rec Lumière (extraits des tutoriels)
- Clips de séquence (groupes A-H, effets, couleurs), fondus entrée / sortie, copie vers un autre groupe (clic droit), zoom Maj + molette, export / import d'un montage lumière, génération IA par groupe et par bloc.
- Onglets : Scènes, Chasers, Cues, 3D.

## 6. Son, vidéo, tablette et réseau (modules)
- **Live audio** : périphériques (Haut-parleur, Stereo Mix, Virtual DJ, Serato, FL Studio, Ableton, MIDI Clock, loopback WASAPI, IAC sur Mac) ; états LIVE.
- **Tablette** : serveur local, adresse sur le réseau, code d'appairage, tablettes connectées, mode sans PC (Récupérer la config du PC).
- **Node Art-Net** : découverte de tous les nodes joignables, carte réseau, IP cible, mode Art-Net actif, trace des scans.
- **Entrée DMX** : Art-Net entrant (ArtDmx) depuis une console, univers reçus, aiguillage du port en entrée.
- **OBS et vMix** : WebSocket écrit à la main (OBS) ; vMix par TCP 8099.
- **Stream Deck** : API locale (port 8765), commandes memoire, colonnes 1-8, rangées 1-8, lecture / pause, nom d'effet.
- **Mise à jour et licence** : vérification, mot de passe, packs de fixtures, abonnement.

## 7. Comparaison avec Glow Logic (à vérifier dans le code)

| Fonction MyStrow | Glow Logic (état connu) | Priorité |
|---|---|---|
| Menus Fichier / Édition / Connexion / Affichage / À propos | Pas de menu équivalent identifié | Haute |
| Raccourcis : couleurs W/R/O/Y/G/C/B/M/P/K, effets F5-F12, groupes du plan 1-6 | Raccourcis limités (Espace, 1-9, flèches, L) | Haute |
| Liste des raccourcis consultable | Absente | Moyenne |
| Diagnostic en quatre tests + rapport copiable | Diagnostic unique prévu | Haute |
| Assistant de câblage du node (réseau ou USB) | Prévu (assistant existant à comparer) | Moyenne |
| Choix du transport USB + assistant RTS/DTR | Prévu | Moyenne |
| Réglage des quatre coins de la sortie vidéo | Absent | Basse |
| Entrée DMX pupitre (table canal → tranche) | Prévu (lot 14) | Moyenne |
| Testeur DMX et moniteur DMX | Prévu (lot 1) | Haute |
| Éditeur d'effets en table de couches, Sortie live | Effets prêts à l'emploi seulement | Haute |
| Auto Adresse avec aperçu | Fait (non vérifié à l'écran) | — |
| Manette : aperçu en direct, zone morte, course en secondes | Manette existante, réglages à comparer | Moyenne |
| Journal horodaté des actions | Absent | Moyenne |

## 8. Limites
- Textes extraits sans décompilation : ce sont les libellés et les docstrings, pas la logique.
- 8 modules compressés non lus.
- Le module `firebase_client` (identifiants cloud) est volontairement exclu.
- Les textes de traduction (`i18n`) ne sont pas listés ici.
