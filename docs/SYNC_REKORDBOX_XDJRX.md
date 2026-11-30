# Synchroniser Glow Logic avec Rekordbox et le XDJ-RX

Document d'analyse (28-29 nov. 2026). Il sépare ce qui est vérifié dans le code ou la doc, et ce qui reste à confirmer sur matériel.

## 1. Ce que le XDJ-RX peut et ne peut pas faire

Sur la face arrière du XDJ-RX (photo fournie) :

| Connecteur | Rôle pour Glow Logic |
|---|---|
| USB (type B, icône PC) | Liaison avec le PC : audio et MIDI/contrôle Rekordbox. C'est la voie utile. |
| LINK | Réseau DJ Link, mais réservé à Rekordbox sur PC ou au WiFi pour l'app mobile. Pas une source de tempo pour Glow Logic. |
| MASTER 1 / 2 (XLR, RCA), BOOTH OUT | Sorties audio analogiques. |
| CH1 / CH2, MIC1 / MIC2 | Entrées audio. |

**Pro DJ Link (LINK) : non.** Les mainteneurs de Beat Link indiquent que le XDJ-RX et le XDJ-RX2 n'implémentent pas le protocole DJ Link complet, et que le port LINK ne sert qu'à Rekordbox ou au WiFi ([source : wiki Beat Link](https://github.com/Deep-Symmetry/beat-link/wiki), résumé de recherche). Un signalement indique aussi que le XDJ-RX plantait quand un analyseur réseau se lançait ; à éviter. Je n'ai pas trouvé de source spécifique au XDJ-RX Pro.

## 2. Ce que Rekordbox expose

- **Rekordbox ne sort pas de MIDI timecode (MTC/LTC)** d'après mes recherches. Non vérifié dans les réglages actuels : à confirmer dans le manuel Rekordbox.
- **Mode LIGHTING de Rekordbox** (vérifié sur la [FAQ officielle](https://rekordbox.com/en/support/faq/lighting-7/), novembre 2026) :
  - Fenêtre à trois écrans : FIXTURE LIBRARY (assignation des projecteurs), MACRO MAPPING (lien entre phrases et scènes), MACRO EDITOR (édition rapide des scènes).
  - Il sort lui-même le DMX. Interfaces prises en charge : **RB-DMX1, DDJ-FLX10, ENTTEC Open DMX, ENTTEC DMX USB Pro, ENTTEC DMX USB Pro Mk2**. Le XDJ-RX n'est pas dans cette liste.
  - Il faut un abonnement Creative ou Professional, une connexion Internet (bibliothèque de projecteurs et scènes), et les pistes doivent être analysées en phrases. Sans analyse, pas de synchro.
  - Projecteurs pris en charge : par, bar, moving head, strobe, spot. Effets, lasers, machines à fumée et systèmes tout-en-un ne le sont pas.
  - Mode Ambient : lance les effets quand plus aucune piste ne joue.
  - Réglages exportables et importables (Fichier > Bibliothèque > Exporter les réglages d'éclairage), à partir de la version 6.5.4.
  - **Conséquence** : Rekordbox peut piloter les projecteurs seul, avec un ENTTEC Pro, sans Glow Logic. Glow Logic ne peut pas lire ce DMX : les deux systèmes se disputeraient les mêmes projecteurs.
- **Ableton Link** et **OSC** ne sont pas natifs. Ils passent par un outil tiers, décrit ci-dessous.

## 3. Outil tiers : rkbx_link

[rkbx_link](https://github.com/grufkork/rkbx_link) lit la mémoire de Rekordbox et expose le tempo, la position, les phrases et les infos de piste. Sorties : Ableton Link, OSC, sACN, fichier de piste, historique de set.

**Points utiles pour Glow Logic :**
- Sortie OSC : `/master/bpm/current` (BPM), `/master/beat/trigger/[x]` (déclencheur sur un nombre de temps), `/master/beat/subdiv/[x]` (valeur 0 à 1 en boucle), `/master/time` (position en secondes), `/master/phrase/current|next|countin`, `/master/track/title|artist|album`.
- Sortie sACN : tempo et compteur de temps sur deux canaux DMX.
- Port OSC par défaut : destination `127.0.0.1:4460`, source `127.0.0.1:4450`, réglables.
- Compensation de latence : `keeper.delay_compensation`.

**Limites :**
- Il faut une **licence payante** pour les dernières versions de Rekordbox. La version d'essai Windows ne couvre que la 7.2.2.
- Il lit la mémoire de Rekordbox, ce qui peut aller à l'encontre des conditions d'utilisation de Rekordbox. À vérifier avant usage commercial.
- Un commentaire de l'auteur dans l'historique du dépôt indique que la synchro était jugée « bonne pour des visuels, pas pour de la musique » avec les versions 7+. Information ancienne, à retester.

## 4. Comment MyStrow fait

Extraction des modules `live_audio`, `midi_handler` et `main_window` (bytecode Python 3.12, sans exécution). MyStrow dispose de trois sources de tempo en mode LIVE :

1. **Horloge MIDI** (`0xF8`) : il écoute un port MIDI nommé, avec un nom de source connu. La liste contient `rekordbox` et `virtualdj`. Il attend l'horloge depuis un bus MIDI virtuel (IAC sur Mac, loopMIDI sous Windows) ou depuis le logiciel.
2. **API HTTP VirtualDJ** : il interroge `http://127.0.0.1:<port>` toutes les 200 ms et lit `deck 1 currentBPM`, `deck 2 currentBPM` et `masterBPM`.
3. **Capture audio en boucle** avec détection de battements. La liste des sources contient Rekordbox (priorité 9), Traktor, Serato, Ableton, etc.

Rekordbox n'apparaît pas comme API dans MyStrow : il passe par la capture audio ou l'horloge MIDI. MyStrow ne lit ni Pro DJ Link ni la mémoire de Rekordbox.

### 4.1 Détail de la source MIDI « Rekordbox »

- MyStrow n'envoie rien à Rekordbox : il **écoute** une horloge MIDI (`0xF8`, un message par 1/24 de noire).
- Il énumère les ports MIDI entrants (`rtmidi`, `get_ports`) et ouvre en priorité un port dont le nom contient « Rekordbox » (`hint='Rekordbox'`).
- Si rien ne répond, il réessaie les autres ports (`_clock_hunt`, `_clock_open_next`), et journalise « horloge trouvée sur … » ou « AUCUN port MIDI (IAC en ligne ?) ».
- Le tempo vient de l'intervalle entre les `0xF8` reçus.
- **À vérifier :** que Rekordbox envoie bien cette horloge, et dans quel réglage. Il faut probablement un bus MIDI virtuel (loopMIDI sous Windows).

### 4.2 Décalage de synchro

MyStrow a une clé `light_sync_offset_ms` (décalage en millisecondes entre le son et la lumière). Glow Logic n'a pas d'équivalent : à ajouter si une source audio ou réseau est utilisée, pour compenser la latence de la chaîne son et DMX.

### 4.3 Sources VirtualDJ

Lecture HTTP sur `127.0.0.1` (`deck 1 currentBPM`, `deck 2 currentBPM`, `masterBPM`) toutes les 200 ms. Ce n'est pas une API Rekordbox.

## 5. Ce que Glow Logic a déjà

| Capacité | Fichier | État |
|---|---|---|
| Entrée OSC, `/glow/bpm` sur port 7800 | `apps/server/services/oscControl.ts` | Oui. Ne reconnaît que les adresses `/glow/...`. |
| Détection de battements FFT (micro ou boucle) | `apps/web/src/lib/ShowAudioEngine.ts` | Oui. Capture via `getUserMedia`, BPM estimé sur les basses. |
| Sortie sACN | `apps/server/services/sacn.ts` | Oui. |
| Sortie Art-Net | `apps/server/services/artnet.ts` | Oui, trame vérifiée identique à MyStrow. |
| Horloge MIDI, VirtualDJ, Rekordbox | - | Absent. |

## 6. Solutions proposées, classées

**A. Audio en boucle + détection de battements (sans logiciel tiers, à tester en premier)**
- Le XDJ-RX sert de carte son USB. Le son de Rekordbox sort par le XDJ-RX et arrive sur le PC.
- Glow Logic capture la sortie du périphérique via un périphérique de boucle (Stereo Mix, ou VB-Cable), puis `ShowAudioEngine` estime le BPM.
- Avantages : rien à installer côté Rekordbox, aucune licence.
- Limites : BPM estimé, sans phrases ni déclencheurs précis. Dépend du mixage et du volume.
- À vérifier : que le XDJ-RX envoie bien le master sur le port USB audio dans le mode choisi.

**B. rkbx_link vers OSC vers Glow Logic (précision, à recommander pour la musique)**
- rkbx_link envoie `/master/bpm/current` et `/master/beat/trigger/1` vers Glow Logic.
- Glow Logic n'accepte aujourd'hui que `/glow/...`. Il faut ajouter le mappage de ces adresses dans `oscControl.ts`, par exemple `/master/bpm/current` vers `smart:bpm` et `/master/beat/trigger/1` vers un événement de battement.
- Avantage : précision du tempo et des phrases, latence réglable.
- Coût : licence rkbx_link, et risque de conditions d'utilisation.

**C. sACN direct depuis rkbx_link**
- rkbx_link envoie le tempo et le compteur de temps sur deux canaux sACN. Glow Logic a déjà un récepteur de données DMX, mais pas de récepteur sACN entrant. Option pour une intégration sans OSC, à évaluer.

**D. Horloge MIDI (si confirmée)**
- MyStrow utilise `0xF8`. Si Rekordbox ou le XDJ-RX peuvent envoyer une horloge MIDI sur USB, Glow Logic pourrait lire la même horloge. Non vérifié : le manuel du XDJ-RX cite un mode « USB MIDI MIXER », sans mention d'horloge.

**Non recommandé** : Pro DJ Link, pour les raisons de la section 1.

## 7. Plan de vérification sur matériel

1. Confirmer dans le manuel XDJ-RX et Rekordbox si l'USB envoie l'audio master et une horloge MIDI.
2. Test A : capturer la sortie du XDJ-RX sur le PC et vérifier le BPM affiché dans Glow Logic.
3. Test B : installer une licence rkbx_link, envoyer `/master/bpm/current` sur le port OSC de Glow Logic, et vérifier la réception.
4. Comparer la précision et la latence entre A et B avec un morceau connu.

## 8. Protocole Pro DJ Link (réseau) et le port LINK

### Ce que fait le réseau Pro DJ Link (CDJ, DJM, mode export)

Protocole UDP, documenté par Deep Symmetry ([startup](https://djl-analysis.deepsymmetry.org/djl-analysis/startup.html), [statut des appareils](https://djl-analysis.deepsymmetry.org/djl-analysis/vcdj.html)) :

| Port UDP | Rôle | Détail |
|---|---|---|
| 50000 | Annonce, attribution du numéro de platine, keep-alive | Diffusion (broadcast). Keep-alive environ toutes les 2 s sur un CDJ, 1,5 s sur un mixeur. |
| 50001 | Battements (beat) | Indiqué par une référence Now Playing et un client Rust, non vérifié dans le détail. |
| 50002 | Statut des platines | Envoyé à un « Virtual CDJ » qui se lie à 50002 et émet des keep-alive vers 50000. Environ toutes les 200 ms. |
| 50004 | Compteur de paquets | Vu sur les platines, pas tous les modèles. |

Chaque paquet commence par la signature ASCII `Qspt1WmJOL` (hex `51 73 70 74 31 57 6d 4a 4f 4c`), suivie d'un octet de type (`0a` annonce, `06` keep-alive, `02` ou `04` pour l'attribution). Le statut contient notamment le BPM (`100 × BPM`, octets `92-93`), l'état de lecture, le numéro de « master » et le compteur de temps (`a0-a3`).

Ce protocole donne le tempo et la position en temps réel, même sans rekordbox. C'est ce que Glow Logic devrait écouter pour une synchro réseau.

### Ce que fait le port LINK du XDJ-RX

- **Ce n'est pas du Pro DJ Link.** Les mainteneurs de Beat Link écrivent que « les XDJ-RX n'implémentent pas le protocole DJ Link. Ils n'ont que des prises Ethernet pour charger des pistes depuis Rekordbox » ([beat-link-trigger, issue #74](https://github.com/Deep-Symmetry/beat-link-trigger/issues/74)).
- **Ce que la doc Pioneer en dit.** Le tableau « What DJ units support PRO DJ LINK ? » ([AlphaTheta](https://support.alphatheta.com/en-us/articles/8875829291929)) donne le XDJ-RX en colonne « Wi-Fi », pour Rekordbox Android. Le LINK sert donc à Rekordbox sur PC (et au Wi-Fi pour l'app mobile), pas au réseau entre appareils.
- **Ce que cela implique.** Un PC branché sur le LINK ne doit pas recevoir de keep-alive DJ Link de la part du XDJ-RX. C'est vérifiable (section 8.3).
- **Ce qu'on ignore.** Le protocole exact entre Rekordbox et le XDJ-RX sur ce port n'est pas publié. Je n'ai trouvé aucune analyse de ce protocole.

### 8.3 Vérification avec le matériel que vous avez

1. Installer Wireshark sur le PC, puis capturer sur l'interface Ethernet branchée au LINK.
2. Lancer Rekordbox, connecter le XDJ-RX en LINK, charger une piste.
3. Filtrer `udp.port == 50000 || udp.port == 50001 || udp.port == 50002`.
4. Si rien n'apparaît sur ces ports, la conclusion ci-dessus est confirmée. Si des paquets `Qspt1WmJOL` apparaissent, il faut revoir la conclusion et décoder le trafic.

Ce test observe votre propre appareil sur votre propre réseau, sans rien modifier. Il reste à faire.

## 9. Checklist de test (à faire avec la platine branchée)

1. [ ] Brancher le XDJ-RX en USB, allumer, attendre « Your devices are ready for use ».
2. [ ] Vérifier dans Windows (paramètres son) qu'un périphérique d'entrée XDJ-RX est listé. Noter son nom exact.
3. [ ] Sans Rekordbox, jouer une clé USB sur la platine. Relever : le son sort-il bien par MASTER ?
4. [ ] Brancher la sortie BOOTH ou MASTER sur l'entrée ligne du PC. Vérifier le niveau sur Windows.
5. [ ] Glow Logic : passer en source « micro/boucle », vérifier que le BPM affiché correspond à un morceau connu (battement tapé au métronome).
6. [ ] Refaire le test avec l'annulation d'écho, la suppression de bruit et le gain automatique désactivés (section 10.1).
7. [ ] Option rkbx_link : régler `osc.destination` sur le port d'écoute de Glow Logic, puis vérifier la réception de `/master/bpm/current`.
8. [ ] Comparer les BPM des trois sources (audio, rkbx_link, valeur affichée dans Rekordbox) sur un même morceau.

## 10. Analyse du code existant (lecture seule)

### 10.1 Entrée audio (`ShowAudioEngine.ts`, méthode `setSource`)
- Le micro est demandé par `navigator.mediaDevices.getUserMedia({ audio: true })`, **sans identifiant de périphérique**. Glow Logic prend donc l'entrée par défaut de Windows. Pour choisir le XDJ-RX ou une carte son, il faut soit changer l'entrée par défaut dans Windows, soit ajouter un sélecteur (`enumerateDevices` puis `deviceId`).
- Les contraintes par défaut activent l'annulation d'écho, la suppression de bruit et le contrôle automatique de gain. Ces traitements déforment souvent la basse, donc la détection des battements. À désactiver pour une source audio propre.
- Une entrée « Stereo Mix » est listée par Windows, mais son état est à vérifier avant d'y compter.

### 10.2 OSC (`oscControl.ts`, fonction `handleMessage`)
- Seules les adresses `/glow/...` sont acceptées. `/master/bpm/current` est ignoré aujourd'hui.
- `/glow/bpm` émet `smart:bpm` côté serveur, et `liveControl.ts` le rediffuse. **Aucun écouteur `smart:bpm` n'existe côté web** : seul `TopBar.tsx` émet cet événement. Le BPM reçu en OSC n'atteint donc pas l'interface.
- Pour l'option rkbx_link, il faut donc deux ajouts : (a) accepter `/master/bpm/current` dans `handleMessage`, (b) ajouter un écouteur `socket.on("smart:bpm", …)` qui appelle `useStore.getState().setBpm(bpm)`. Le BPM serait alors partagé avec le reste de l'app.
- Pas de risque de boucle : `TopBar` n'émet que sur ses propres changements, et l'écouteur ne réémet rien.
- Port : `oscControl` écoute par défaut sur **7800**. rkbx_link envoie par défaut sur **4460**. Il faut donc régler l'un des deux.

### 10.3 Ce qui n'est pas fait
- Aucune modification du code à ce stade, uniquement une analyse et une checklist.
- Les deux ajouts (sélecteur audio, mappage OSC + écouteur) sont à faire après test, pour ne pas coder à l'aveugle.

## 11. Notes pour plus tard (à reprendre)

### 11.1 Objectif retenu
- **Mode MANUAL** : vous pilotez la lumière depuis Glow Logic (mood, banque, couleur, strobe, blackout), comme la barre AUTO / MANUAL de Rekordbox.
- **Mode AUTO (DJ)** : Glow Logic suit le tempo et les phrases, et écrit seul sur l'ENTTEC Pro. Rekordbox ne pilote pas le même DMX.

### 11.2 Source de données à tester
- **Clé USB exportée par Rekordbox**, lue sur le PC : grille des battements (PQTZ) et phrases avec mood (PSSI). Permet de jouer sans Rekordbox ouvert.
- **Position dans le morceau** : déduite du son (entrée audio du PC), alignée sur la grille des battements.
- **rkbx_link** : utile seulement si Rekordbox tourne sur le PC et lit le deck. Ne convient pas à la lecture seule sur clé.

### 11.3 Tests à faire quand la platine est branchée
1. Mise à jour du pilote XDJ-RX (après accord pour télécharger).
2. Liste des cartes réseau et MIDI après branchement USB : apparaît-il une interface réseau virtuelle ?
3. Surveillance MIDI pendant lecture, changement de pitch, arrêt : horloge ou position ?
4. Capture Wireshark sur le port LINK pendant la lecture d'un morceau du PC.
5. Entrée ASIO : le XDJ-RX a-t-il des canaux d'entrée vers le PC ?
6. Plan Rekordbox (badge « Free ») et compte connecté (affiché « reverse@revolutionize.com ») : à vérifier.

### 11.4 Éléments observés dans Rekordbox
- **Mood** (HIGH / MID / LOW) : détermine le vocabulaire des phrases. HIGH : intro 1-2, up 1-3, chorus 1-2, down, outro 1-2. MID : intro, verse 1-6, chorus, bridge, outro.
- **Banque** (COOL, NATURAL, HOT, SUBTLE, WARM, VIVID, CLUB 1, CLUB 2) : palette de couleurs, indépendante des phrases.
- **DMX DIRECT CONTROL** : 32 réglages par bouton (canal, valeur On et Off, knob, note, lien au blackout).
- **Onglet PRO DJ LINK LIGHTING** : six panneaux PLAYER pilotés par les platines Pro DJ Link. Vide avec le XDJ-RX.
- **Bibliothèque de scènes** : filtres et séparation entre scènes utilisateur et scènes fournies.

### 11.5 Points non vérifiés
- Le mot « LINK » affiché dans la barre PERFORMANCE : connexion LAN active, ou autre ? À confirmer avec la platine branchée.
- Le format complet du tag PSSI sur les clés exportées (masquage XOR à traiter).
- Si l'ASIO du XDJ-RX renvoie le son de la platine vers le PC.

## 12. Frontend de MyStrow (analyse des fichiers, sans décompilation)

### 12.1 Où il se trouve
- `_internal\tablet\index.html` : télécommande tablette (105 Ko), avec `manifest.json` et `sw.js` (application web installable, cache hors ligne pour les fichiers statiques).
- `_internal\scenes3d\` : trois scènes GLB (concert, scène 6x5, structure en treillis) et leurs vignettes.
- `_internal\vendor\three\` : Three.js, utilisé pour afficher ces scènes.

### 12.2 Connexion tablette
- Appairage par code à 6 chiffres, puis jeton Bearer par appareil. Blocage temporaire après des échecs (`_pair_fails`, `_pair_locked_until`).
- État en continu : `EventSource` sur `/stream?t=<jeton>`.
- Commandes : POST sur `/api/event`.
- Autres routes : `/api/pair`, `/api/session`, `/ping`, `/whoami`.

### 12.3 Commandes disponibles
- Transport : lecture, pause, précédent, suivant.
- Faders, pads, pages de banques.
- Scènes : tout sélectionner, tout effacer.
- Projecteurs : pan et tilt, stroboscope, muet, niveau, gobo, roue de couleurs, couleur.
- Enregistrement, rangée de séquence, effets, faders et actions externes.

### 12.4 Points à retenir
- Le serveur écoute sur `0.0.0.0` : accessible à tout le réseau local, pas seulement au PC.
- Le blocage après échecs limite les essais de code, mais le risque reste à considérer en salle.
- Pour Glow Logic : une télécommande appairée par code est pertinente pour le mode manuel. Le flux d'état (SSE) et les commandes (POST) peuvent se faire avec le socket.io déjà en place. Je ne reprendrais pas les fichiers GLB, qui appartiennent à MyStrow.

### 12.5 Non fait
- Je n'ai pas lancé MyStrow pour voir l'interface réelle.
- Les modules serveur de la télécommande (`tablet_server.py`) ne sont analysés qu'en surface.

## Sources

- [Beat Link (Deep Symmetry), wiki](https://github.com/Deep-Symmetry/beat-link/wiki)
- [rkbx_link, README](https://github.com/grufkork/rkbx_link)
- [Rekordbox, FAQ Lighting](https://rekordbox.com/en/support/faq/lighting-6/)
- [Manuel XDJ-RX (PDF)](https://www.lndsonorisation.com/wp-content/uploads/XDJ-RX_manual_EN.pdf)
- Extraction MyStrow : modules `live_audio`, `midi_handler`, `main_window` (bytecode Python 3.12, scratchpad)
