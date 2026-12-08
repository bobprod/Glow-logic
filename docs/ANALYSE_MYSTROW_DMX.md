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
| `FT_SetLatencyTimer` | 0x1800b7fbf | Délai de remontée du pilote (à maîtriser côté pont) |
| `FT_Write` | 0x1800b8234 | Écriture de la trame |
| `FT_Open` / `FT_OpenEx` | 0x1800b7e9a / 0x1800b7ea2 | Ouverture du port |

Confirmation : MyStrow génère le break en logiciel via D2XX (`SetBreakOn`/`SetBreakOff`), comme nous, mais par le pilote natif. Le réglage `FT_SetLatencyTimer` est à vérifier dans notre pont.
