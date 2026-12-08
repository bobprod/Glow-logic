# Analyse de MyStrow : comment il envoie le DMX

Date : 2026-12-08. Sources : binaire `MyStrow.exe` (REA, PE x86_64), archive PyInstaller `_internal` (modules Python 3.12 désassemblés), `ftd2xx.dll` présent dans `_internal`, pages mystrow.fr (marketing, à vérifier sur l'appareil).

Méthode : le `.exe` est un bootloader PyInstaller ; la logique est dans l'archive PYZ. Les recherches de chaînes natives (`ftd2xx`, `ArtDmx`, `SetCommBreak`) ne donnent rien dans le `.exe`, ce qui est normal. Les constantes ci-dessous viennent des désassemblages Python (`artnet_dmx.py`, `enttec_setup.py`, `dmx_monitor.py`). Ce sont des faits observés dans le code, pas des hypothèses, sauf mention contraire.

## 1. Deux chemins d'envoi vers l'interface USB

| Chemin | Fonctions | Rôle |
|---|---|---|
| D2XX (pilote FTDI natif, `ftd2xx.dll`) | `ArtNetDMX._connect_enttec_d2xx`, `_d2xx_loop`, `_send_enttec_d2xx`, `_start_d2xx_thread` | Le break est fait par `FT_SetBreakOn/Off` (`setBreakOn`/`setBreakOff`), la trame est écrite directement. |
| Port série (COM) | `_connect_enttec`, `_enttec_loop`, `_send_enttec` | Chemin de repli, purge des tampons avant envoi (`PURGE_TX`, `PURGE_RX`). |
| ENTTEC Pro (paquets Pro) | `_connect_enttec_pro`, `_pro_loop`, `_build_pro_packet` | Trame avec en-tête 0x7E/0xE7 : le boîtier génère lui-même le break. |

Le choix entre les trois est persisté dans `~/.mystrow_dmx.json`. Un seul thread d'envoi est actif à la fois (`_stop_other_transports`) : même principe que notre règle S1 (un seul émetteur série).

## 2. La boucle D2XX : temporisation

Constantes trouvées dans `_d2xx_loop` (extraites du bytecode, voir désassemblage) :

- `sleep(0.02)` puis `sleep(0.0001)` puis `sleep(1.2e-05)` : séquence break / MAB (*mark after break*). 0,0001 s = 100 µs de break, 1,2e-05 s = 12 µs de MAB. Ces valeurs respectent le minimum DMX512 (break ≥ 88 µs, MAB ≥ 8 µs).
- `sleep(0.026)` et `sleep(0.025)` : pause entre trames.
- `sleep(0.001)` dans la même boucle (rythme de contrôle).
- Compteur de cadence : affichage `" fps (cible ~36)"`, avec un intervalle de mesure de 1,0 s. MyStrow vise donc **environ 36 trames par seconde**.

Lecture : la trame est répétée environ toutes les 27 ms. Le `sleep` de Windows n'est pas précis à la microseconde : la durée réelle du break dépend de la résolution du minuteur système. C'est exactement le risque de notre piste 2 (remplacer `time.sleep` par une attente active `perf_counter`).

## 3. Art-Net en entrée (réception)

- Le paquet est reconnu par l'en-tête `b'Art-Net\x00'` suivi de `\x00P` (OpCode 0x5000 = `ArtDmx`, little-endian) et de `\x00\x0e` (version de protocole 14).
- Port UDP **6454**.
- `ArtNetDMX._build_artnet_packet` construit les trames d'envoi ; `input_universes` liste les univers reçus ; `_artnet_dest` choisit la destination.

Remarque : MyStrow peut donc **recevoir** de l'Art-Net (console ou logiciel externe) et le **retransmettre** sur l'USB. C'est une passerelle, pas seulement un émetteur.

## 4. Moniteur DMX (lecture seule)

Docstring de `dmx_monitor` : lecture seule de `ArtNetDMX.dmx_data`. Le moniteur n'écrit rien. Le testeur DMX met le rendu d'affichage en pause (`_run_diag`, `_unpause_live`) pour ne pas mélanger les trames de test avec la scène en cours.

## 5. Comparaison avec Glow Logic (specs S1 à S9)

| Sujet | MyStrow | Glow Logic actuel | Écart / action |
|---|---|---|---|
| Un seul émetteur série | Oui (`_stop_other_transports`) | Oui (S1, `serialPolicy.ts`) | Aligné. |
| Break/MAB | Break 100 µs, MAB 12 µs, via `FT_SetBreak` (D2XX) | `pythonDmx`, `SetCommBreak` via pont Python | Même principe. Vérifier la durée réelle du break par mesure (piste 1 de HANDOFF). |
| Cadence | Cible ~36 fps | 44 Hz par défaut | Pas de conflit. 36 fps est un choix mesuré côté MyStrow : à comparer sur le matériel. |
| Précision du temps | `sleep` Python (non précis) | `time.sleep(0.001)` / `(0.0001)` dans le pont | Même faiblesse. Piste 2 (attente active) justifiée. |
| Art-Net entrée + sortie USB | Oui (passerelle, UDP 6454) | Art-Net sortie seulement, entrée prévue (S2) | Confirme S2 : l'entrée Art-Net est une vraie fonctionnalité, pas un détail. |
| Moniteur lecture seule | Oui, sans écriture | Prévu (S6) | Aligné sur le plan. |
| Test de canal / pause du rendu pendant le test | Oui | Testeur DMX à faire | À ajouter au testeur : mettre le rendu en pause. |
| Pilote D2XX | Oui (`ftd2xx.dll`) | Non (pont Python COM) | Piste 6 (D2XX) : MyStrow prouve que c'est faisable. Exige de ne pas mélanger D2XX et VCP. |

## 6. Conclusions

1. MyStrow ne fait pas de magie : il génère le break en logiciel, à partir de temporisations courtes, comme Glow Logic. Il a la même limite de précision sous Windows.
2. Sa cadence cible (~36 fps) est plus basse que notre 44 Hz : à tester sur le boîtier UTD-10 pour voir si la gigue diminue.
3. La piste la plus rentable pour nous reste la mesure (journal de période entre trames), puis l'attente active. La piste D2XX est prouvée dans MyStrow mais demande une migration de pilote.
4. Les fonctions Art-Net entrée + passerelle USB confirment l'intérêt de S2.

## Limites

- Analyse statique : les valeurs de `sleep` viennent du bytecode, pas d'une mesure sur le matériel.
- Les pages mystrow.fr sont du marketing ; les chiffres (36 fps) sont ceux du code, pas une garantie.
- Les appelants de `FT_SetBreakOn` / `FT_SetBreakOff` dans le `.exe` n'ont pas été vérifiés (xrefs non faits) ; les fonctions internes de `ftd2xx.dll` n'ont pas de noms (PDB non chargé).

## 7. Vérification REA de `ftd2xx.dll` (ajout)

`ftd2xx.dll` : PE x86_64, SHA-256 `52260f7751fbc545573ca29e4c27bfe005a97a98e9a7e5c28b77735568d6c5d5`. Chaînes de l'API D2XX trouvées (Ghidra 12.1.4) :

| Fonction | Adresse | Rôle DMX |
|---|---|---|
| `FT_SetBreakOn` | 0x1800b7f34 | Début du break |
| `FT_SetBreakOff` | 0x1800b7f25 | Fin du break |
| `FT_Purge` | 0x1800b7eac | Vidage des tampons avant envoi |
| `FT_SetBaudRate` | 0x1800b7f08 | Vitesse 250 000 bauds |
| `FT_SetLatencyTimer` | 0x1800b7fbf | Délai de remontée du pilote (concerne les données reçues du chip, pas l'envoi DMX ; voir section 9) |
| `FT_Write` | 0x1800b8234 | Écriture de la trame |
| `FT_Open` / `FT_OpenEx` | 0x1800b7e9a / 0x1800b7ea2 | Ouverture du port |

Confirmation : MyStrow génère le break en logiciel via D2XX (`SetBreakOn`/`SetBreakOff`), comme nous, mais par le pilote natif. Le réglage `FT_SetLatencyTimer` est à vérifier dans notre pont.

## 8. Analyse REA approfondie de `ftd2xx.dll` (décompilation Ghidra)

Ajout du 2026-12-08. Adresses de la session REA du jour (différentes de la section 7, qui pointait la table de chaînes).

| Fonction | Adresse | Corps décompilé (Ghidra) | Code IOCTL |
|---|---|---|---|
| `FT_SetBreakOn` | 0x180001d8e | `FT_IoCtl(handle, 0x220110, nul, 0, nul, 0, …)` | 0x220110 |
| `FT_SetBreakOff` | 0x180002bc1 | `FT_IoCtl(handle, 0x220114, nul, 0, nul, 0, …)` | 0x220114 |
| `FT_SetLatencyTimer` | 0x180002149 | `FT_IoCtl(handle, 0x220170, &valeur, 1, nul, 0, …)` | 0x220170 |

Lecture :
- Le break n'est pas une écriture de trame : `FT_SetBreakOn` et `FT_SetBreakOff` ne sont que deux appels à `FT_IoCtl` sans donnée, un pour commencer le break, un pour le relâcher. C'est la durée entre les deux appels, côté Python (100 µs, section 2), qui fait le break.
- `FT_SetLatencyTimer` envoie un seul octet de valeur au pilote. La valeur réelle utilisée par MyStrow n'est pas connue : elle dépend de l'appelant Python, non analysé.
- Aucun appelant interne au DLL : ce sont des exports. Les appelants sont dans le `.exe` (pont Python via ctypes), pas trouvés par cette analyse.
- Décodage des codes (calcul à partir de la définition Windows `CTL_CODE`, non vérifié dans la doc FTDI) : les trois codes ont le même type de périphérique 0x22 et des numéros de fonction 0x44, 0x45 et 0x5C. C'est cohérent avec trois commandes distinctes du même pilote.

Conséquence pour Glow Logic : le pont Python fait déjà le break par `SetCommBreak` (port COM), donc une couche D2XX ne ferait pas le break plus précis. `FT_SetLatencyTimer` ne change rien à l'envoi DMX (voir section 9) : la latence n'est pas un levier pour notre sortie.

Limites : pas de décompilation de l'appelant Python, pas de valeur de latence trouvée, IOCTL décodés par calcul sans vérification externe.

## 9. Recherche FTDI et autres logiciels (ajout)

Sources : documentation FTDI (D2XX Programmer's Guide, notes AN232B-04), documentation ENTTEC (comparatif Open DMX / Pro), issue QLC+ #1656 (mcallegari/qlcplus, janvier 2025, fermée sans confirmation explicite de la correction).

### Timing Windows (cause principale)
- QLC+ #1656 : sous Windows, break et MAB passent à plus de 15 ms. Cause décrite : `usleep` et `Sleep` arrondissent à la milliseconde, et la résolution réelle du minuteur système vaut 15,625 ms par défaut.
- Piste proposée dans l'issue : `timeBeginPeriod(1)` pour le processus (`timeGetDevCaps` / `timeEndPeriod` pour le relâcher). L'auteur de l'issue note que QLC+ l'appelle au démarrage mais sans effet visible sur le DMX USB.
- Notre pont Python fait `time.sleep(0.001)` et `time.sleep(0.0001)` : même risque. Ce cas confirme la piste 3 (résolution du minuteur) du HANDOFF, à mesurer avant d'adopter.

### Architecture matérielle
- ENTTEC Open DMX USB (70303) : aucun processeur, aucun tampon. Le PC fabrique tout le timing ; l'éditeur indique que le flux se dégrade quand le PC est occupé.
- ENTTEC DMX USB Pro (70304) : processeur et tampon de trames dans le boîtier, isolation 1500 V, break et MAB configurables. Le timing ne dépend plus du PC.
- Notre UTD-10 (Open DMX) est dans la première catégorie : sa stabilité dépend du timing logiciel. Une amélioration logicielle a donc une limite.

### Latence FTDI
- Le timer de latence (16 ms par défaut, réglable de 1 à 255 ms avec `FT_SetLatencyTimer` en D2XX) agit sur les données qui remontent du chip vers le PC (AN232B-04 ; Stack Overflow sur la latence VCP/D2XX).
- Il ne change rien à l'écriture DMX. La note de la section 8 est corrigée en conséquence.

### VCP ou D2XX
- VCP : émule un port série standard (accès via le port COM). D2XX : accès direct au périphérique par DLL.
- Non vérifié : si les deux peuvent coexister sur un même boîtier. Les sources trouvées ne le disent pas ; à ne pas affirmer sans test.

### Durées DMX512-A
- Break : au moins 92 µs côté émetteur (88 µs minimum côté récepteur, selon les anciennes versions).
- MAB : au moins 8 µs.

### Ce que cela change pour nous
1. Le risque principal est le timing Windows, pas le choix du pilote. Une mesure (journal de période entre trames, déjà prévu) doit venir avant tout changement.
2. Tester `timeBeginPeriod(1)` dans le pont est peu coûteux et directement relié au problème documenté.
3. Une amélioration durable de la régularité passe par un boîtier avec processeur (type DMX USB Pro). Notre matériel actuel ne le permet pas.

## 10. Test de `timeBeginPeriod(1)` (ajout)

### État du code
- `apps/server/dmx_bridge.py` appelle déjà `winmm.timeBeginPeriod(1)` dans `main()` (ligne 243), et `timeEndPeriod(1)` si l'ouverture du port échoue. La piste « résolution du minuteur » est donc déjà en place. Ma formulation précédente (« à tester ») était fausse : elle est appliquée depuis le départ.
- Le pont fait toujours `time.sleep(0.001)` pour le break et `time.sleep(0.0001)` pour le MAB, dans `send_frame`.

### Mesure (processus Python séparé, 400 échantillons par durée, machine de test)
| Cas | sleep(1 ms) médiane / p95 / max | sleep(0,1 ms) médiane / p95 / max |
|---|---|---|
| Minuterie par défaut | 1,753 / 2,167 / 3,256 ms | 0,684 / 0,926 / 1,779 ms |
| Après `timeBeginPeriod(1)` | 1,769 / 2,207 / 3,258 ms | 0,682 / 0,948 / 1,330 ms |

Lecture :
- Aucune différence mesurable ici, parce que la résolution système est déjà à 1,000 ms (`NtQueryTimerResolution`, valeur courante). Un autre processus (serveur ou navigateur) a demandé la haute résolution, donc le cas à 15,6 ms de QLC+ n'existe pas sur cette machine à ce moment.
- Le cas du bug existe quand aucun processus ne demande la haute résolution. Le réglage du pont l'élimine dans ce cas. Ce bénéfice n'a pas été mesuré, car il faudrait arrêter les autres applications.
- La durée réelle du break et du MAB sur le fil (oscilloscope ou analyseur logique) n'a pas été mesurée : c'est la seule mesure qui compte, et elle reste à faire.

### Correction de la section 9
- La piste « tester `timeBeginPeriod(1)` » est faite dans le code. Ce qui reste à faire : mesurer les durées sur le fil, avec un analyseur logique sur la ligne DMX, pour voir si la gigue vient du PC ou du boîtier Open DMX.
