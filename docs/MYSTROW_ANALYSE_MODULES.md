# MyStrow installé sur ce PC — analyse des panneaux et modules

Cible : `C:\Program Files (x86)\MyStrow\MyStrow.exe` (PE x86_64, 12,9 Mo, PyInstaller, Python 3.12 / PySide6).
Date d'analyse : 25 octobre 2026. Aucun code, asset ni clé de MyStrow n'est repris dans Glow Logic : on note des comportements observables.

## Méthode et limites
- **REA (MCP)** : `open_binary` et `inspect_artifact` sur l'exécutable ; `analyze_javascript_application` sur `_internal/tablet`.
  Les moteurs d'analyse native de REA (Ghidra, IDA, Kuna) ne sont **pas configurés** sur ce PC : pas de désassemblage ni de décompilation.
- **Modules Python** : lus en mémoire (archive PyInstaller, aucune écriture dans le dossier MyStrow) ; docstrings et chaînes d'interface de 60+ modules.
- **Ressources web** : `plan_3d_web.html` (plan 3D, Three.js), `tablet/index.html` (tablette), `fixtures_qlcplus.json` (1 710 profils).
- Le logiciel n'a pas été exécuté pour cette analyse ; ce qui suit vient du texte du code, pas d'un essai sur du matériel.
- Attention : le module `core` de MyStrow embarque des identifiants de services cloud (Firebase, e-mailing) en clair. Ne rien copier de ce genre.

## 1. Panneaux de configuration et connexion
| Panneau (module) | Ce qu'il fait | Glow Logic |
|---|---|---|
| Sortie DMX / assistant (`enttec_setup`) | Colonne matériel + 3 étapes guidées : connecter → diagnostiquer → activer | `DmxSetupWizard.tsx` existe : à comparer |
| Sortie Node (`node_connection`) | Détecte et corrige les problèmes Art-Net ; nodes ElectroConcept en 2.0.0.15 ; aiguillage ligne → node | Un seul hôte Art-Net (`artnet_host`) : pas d'aiguillage, pas de découverte |
| Diagnostic BRAD (`brad_diagnostic`) | Rapport DMX/réseau copiable en un clic | Absent |
| DMX Tester (`dmx_tester`) | 512 faders verticaux, sélection multiple, coupe le rendu du show pendant son ouverture | Absent |
| Moniteur DMX (`dmx_monitor`) | Fenêtre en lecture seule des valeurs réellement émises | Absent |
| DMX entrant (`artnet_input`, `dmx_in_link`) | Un pupitre envoie de l'Art-Net ; table de 512 adresses → groupe A–H, mémoire 1–99, effet FX 1–8, volume, vitesse des effets ; le canal qui bouge passe en cyan (apprentissage sans mode) | Absent |
| Contrôleurs MIDI (`midi_handler`, `controller_mapping_wizard`, `controller_profile`, `controller_share`) | APC40/APC20/APC Mini, Launchpad Mini MK1-3, MIDImix ; assistant pour contrôleur inconnu ; profils JSON partagés entre utilisateurs ; fenêtre de diagnostic (voyants, ports, trafic brut) | APC mk1/mk2 + MIDI Learn ; pas d'assistant ni de partage |
| Éditeur de colonnes AKAI (`AkaiLayoutEditorDialog`) | 8 colonnes par page, types groupe / MEM / FX / POS / PLAY / VIDÉO / VFX, banques | Grille 8×8 par défaut seulement |
| Manette (`gamepad_*`) | Stick = vitesse (zone morte, accumulation des fractions) ; boutons assignables | Fait (voir `lib/gamepad.ts`) |
| Stream Deck (`streamdeck_api`) | REST local 127.0.0.1:8765 | Absent (prévoir une authentification) |
| Tablette (`tablet_server`, `tablet_cloud`, `tablet/index.html`) | Serveur local Flask + SSE port 5000, appairage par code, onglets AKAI / MEDIA / SCÈNE / SURFACE, boutons POSITION / GOBO / ROUE COULEUR / STROBE / DIM / SELECT ALL / NOMS / MUTE / CLEAR, « Changer de PC », ajout à l'écran d'accueil ; version cloud sans PC | Absent |
| OBS / vMix (`obs_*`, `vmix_*`, `video_link`) | Liaison à sens unique régie → lumière, déclenchement au front montant | Absent |
| IA Lumière par média (`ia_settings_dialog`) | 7 réglages (étaient 12) : palette, nervosité, niveau, un seul choix de strobe à 4 entrées ; changement fusionné couleur + mouvement | Copilote IA, pas de réglages par média |
| LIVE audio (`live_audio`) | Loopback WASAPI, micro/ligne, MIDI Clock, VirtualDJ HTTP ; beat + sections | `ShowAudioEngine.ts` : BPM sur les basses, périphérique par défaut seulement |
| Compte / cloud (`cloud_sync`, `license_*`, `updater`) | Patch et effets synchronisés avec le compte, licence, mises à jour | Hors périmètre |

## 2. Configuration des fixtures
- **Bibliothèque** (`builtin_fixtures`, `fixture_packs`, `fixture_share`, `admin_pack_editor`) : profils intégrés, packs distants publiés depuis un panneau admin, partage communautaire.
- **Import** (`fixture_parser`) : XML grandMA 2/3, format `.mystrow` ; import d'un patch complet QLC+ `.qxw` avec **relecture** avant import (`patch_import`, `patch_import_ui`) : les lignes inexploitables (univers au-delà de 4, adresse qui déborde 512) arrivent décochées avec leur raison.
- **Éditeur de fixture** (`fixture_editor`) : « Mes projecteurs » + formulaire, canaux typés (Dim, Strobe, Pan, Tilt, PanFine, TiltFine, Zoom, Focus, Iris, Prism, PrismRot, Gobo1/2, Gobo1Rot, Shutter, Speed, Mode, ColorWheel, CTO, CTB, Smoke, Fan, Spark, Flame, Preset1-4, couleurs R/V/B/W/Ambre/Orange/Cyan/Magenta/UV…).
- **Roue de couleurs** (`color_wheel_editor`) : positions DMX exactes de chaque couleur, par fixture. **Gobos** : roue nommée. **Presets** (`preset_editor`) : valeurs nommées sur un canal « Preset » (« Auto 1 », « Sound active »…) sans effet sur le rendu 2D/3D.
- **Limites de mouvement** (`PanTiltLimitWidget`) : carré interactif pan/tilt par lyre ; conservées après redémarrage et annulation ; inversions pan/tilt.
- **Fixtures à pixels** (`pixel_fixture`) : barres et matrices ; la cellule répétée est devinée depuis le profil DMX (au moins 2 répétitions, cellule d'au moins 2 canaux avec une couleur, plus petite période) ; ordre de chaîne, serpentin, glisser une case pour échanger les adresses.
- **Valeur par défaut d'un canal** (shutter à 100 %), groupes A–H, adressage compact par défaut, univers jusqu'à 4.
- **Groupes de départ** : Public, Fumée, Lyres, Barres, Face 1-4, Douche 1-3, Lat 1-2, Contre 1-6, Stroboscope, machines à fumée / brouillard / étincelles, lance-flammes.
- **Export** (`patch_export`) : Excel (feuilles « Patch » et « Adresses ») et PDF.

## 3. Programmation et jeu
- **Éditeur d'effets** (`effect_editor`) : couches Canal × Forme × Vitesse × Taille × **Décalage** (étalement de phase entre fixtures, 0 = ensemble, 100 = étalé) × **Phase** (décalage global de la couche, pour déphaser R/V/B) ; presets + plan de feu en direct.
- **Modes de répartition** (`core`, SPREAD_MODES) : linéaire (chenillard), miroir (du centre vers les bords), miroir inversé, pair/impair, aléatoire reproductible ; chenillard exclusif « un par un » avec aller-retour.
- **Cercle rond** : la course du pan (540°) étant le double de celle du tilt (270°), l'amplitude du pan est réduite du rapport des courses pour qu'un cercle soit vraiment rond (`PAN_ANGULAR_RATIO`). *Glow Logic : corrigé dans `lib/effectPresets.ts` (`PAN_TILT_CIRCLE_RATIO`) pour les presets « Poursuite » et « Cercle de lyres ».*
- **Presets de position** : rappelés par adresse DMX, puis par nom, puis par rang (trois passes) pour survivre aux renommages et re-patchs.
- **Rec Lumière / timeline** (`light_timeline`, `timeline_editor`, `recording_waveform`) : bicolores déplaçables, anti-collision, fades étirables, forme d'onde ; `cue_list` : éditeur de cues flottant.
- **Surface EXT** (`ext_window`) : exécuteurs configurables façon grandMA, banques, grille magnétique, bascule Édition / Live ; blocs couleur, strobe, position, mémoire.
- **Playlist** (`sequencer`) : audio, vidéo, photo, pauses (indéterminées ou fixes), pages web (`web_display`), enchaînement ou clear entre deux médias, relocalisation des médias manquants.

## 4. Sortie vidéo et 3D
- **Sortie vidéo** (`VideoOutputWindow`, `VideoGeometry`) : second moniteur, cadrage, étirement, **déformation 4 coins** (homographie, mire de réglage), masque, calque d'effet vidéo, dalle LED.
- **Plan 3D** (`plan_3d_web.html`, Three.js) : shaders de faisceau (`BEAM_VERT/FRAG`) et de tache au sol (`POOL_VERT/FRAG`), presets de caméra, **scènes types** (DJ mobile, discothèque, scène de festival, conférence, sapin de Noël), machines à fumée/étincelles/flammes en particules (`MACHINE_PARAMS`), prisme à facettes, textures de gobo, import de modèles glTF, bloom et vignette, **qualité adaptative** selon la fréquence d'image, clignotement de la sélection, captures d'écran, écran LED alimenté par la vidéo.
- **Horloges** : timers haute résolution Windows (1 ms) et `PreciseTimer` Qt pour le DMX et les effets (le timer grossier arrondit 25 ms à ~31 ms) ; horloge média lissée avec correction de dérive.

## 5. Écarts retenus pour Glow Logic (ordre de valeur)
1. Presets d'effets nommés avec décalage + phase + modes de répartition (fait en partie : lot 1) ; ajouter les modes miroir / pair-impair / aléatoire / un par un avec aller-retour.
2. ~~Corriger le rapport pan/tilt des presets circulaires~~ (fait).
3. Limites de mouvement par lyre, presets de position, défaut de canal (shutter) — lot 3.
4. DMX Tester + moniteur DMX en lecture seule.
5. Import de patch QLC+ `.qxw` avec relecture ; export Excel/PDF du patch.
6. Aiguillage multi-nodes Art-Net, DMX entrant, assistant de contrôleur MIDI.
7. 3D : scènes types, qualité adaptative, bloom, caméra prédéfinies, machines fumée/flammes.
8. Tablette, OBS/vMix, Stream Deck (avec authentification), surface EXT, fixtures à pixels, sortie vidéo 4 coins.
