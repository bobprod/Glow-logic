# Sortie USB DMX : chemins A et B

## État actuel (option A)
- La sortie USB passe par le **pont Python** (`apps/server/dmx_bridge.py`), qui génère le signal de « break » avec les API Windows (SetCommBreak). C'est le chemin validé avec le UTD-10 (DoReMiDi, puce FTDI FT232R).
- La cadence d'envoi est réglable : réglage `dmx_bridge_hz` (défaut 44 Hz, borné entre 10 et 60 Hz). À utiliser pour comparer la fluidité et le décalage entre lyres.
- L'envoi USB direct depuis Node est **désactivé par défaut** (`POST /api/dmx/usb-config` répond 409).

## Chemin B (envoi direct depuis Node) : expérimental
- Activé uniquement avec `GLOW_EXPERIMENTAL_NODE_USB=1`.
- Problème connu : `serialport` ne fournit pas de break fiable sur Windows avec ce pilote. Le timing observé peut varier fortement (une demande de 1 ms a donné de 6 à 175 ms dans un retour d'expérience).

## Conditions pour réévaluer le chemin B
1. Break mesuré à l'oscilloscope ou via un analyseur DMX (durée ≥ 92 µs, MAB ≥ 8 µs).
2. Trames stables sur plusieurs minutes, sans erreur d'écriture.
3. Test de bout en bout avec les deux lyres, au même niveau que le pont Python.

## Pistes à plus long terme
- Un boîtier avec microcontrôleur (type ENTTEC DMX USB Pro), qui gère le break et la trame lui-même.
- Une sortie Art-Net vers un nœud réseau, qui évite le timing USB.
