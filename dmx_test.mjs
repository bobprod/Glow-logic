// DMX Test Script — Glow Logic
// Teste le beam 12ch branché sur Universe 1, Adresse 1
import { io } from 'socket.io-client';

const socket = io('http://localhost:3005');
const UNIVERSE = 1;
const START_CH = 1; // adresse DMX du beam

// Channels du Moving Head 12ch
const CH = {
  pan:    1,
  panFine: 2,
  tilt:   3,
  tiltFine: 4,
  speed:  5,
  dimmer: 6,
  strobe: 7,
  color:  8,
  gobo:   9,
  prism:  10,
  macro:  11,
  reset:  12,
};

function send(ch, value) {
  const abs = START_CH + ch - 1;
  socket.emit('dmx_update', { universe: UNIVERSE, channel: abs, value });
  console.log(`  CH${abs} (${Object.keys(CH).find(k=>CH[k]===ch)}) = ${value}`);
}

socket.on('connect', () => {
  console.log('\n✅ Connecté au backend Glow Logic\n');
  console.log('🔦 TEST 1 — Allumage (Dimmer full + Centre Pan/Tilt)');
  send(CH.speed, 0);      // Vitesse max (0 = vitesse max sur ce fixture)
  send(CH.pan, 127);      // Pan centre
  send(CH.tilt, 90);      // Tilt légèrement vers l'avant
  send(CH.dimmer, 255);   // Dimmer FULL
  send(CH.strobe, 0);     // Pas de strobe
  send(CH.color, 0);      // Blanc (0-19 = white light)
  send(CH.gobo, 0);       // Pas de gobo (0-9 = white)
  send(CH.prism, 0);      // Prisme off

  setTimeout(() => {
    console.log('\n🎨 TEST 2 — Couleur 1 (CH8 = 25)');
    send(CH.color, 25);   // Color 1 (20-39)
  }, 2000);

  setTimeout(() => {
    console.log('\n🌀 TEST 3 — Mouvement Pan sweep');
    send(CH.speed, 50);
    send(CH.pan, 50);
    send(CH.tilt, 110);
  }, 4000);

  setTimeout(() => {
    console.log('\n✨ TEST 4 — Gobo + Pan retour centre');
    send(CH.pan, 127);
    send(CH.tilt, 90);
    send(CH.gobo, 15);    // Gobo 1 (10-19)
    send(CH.color, 0);    // Blanc
  }, 6000);

  setTimeout(() => {
    console.log('\n⚡ TEST 5 — Strobe rapide');
    send(CH.strobe, 150); // Strobe (11-255)
  }, 8000);

  setTimeout(() => {
    console.log('\n🌑 TEST 6 — Extinction propre');
    send(CH.strobe, 0);
    send(CH.gobo, 0);
    send(CH.dimmer, 0);
  }, 10000);

  setTimeout(() => {
    console.log('\n✅ Test terminé. Le beam devrait avoir répondu à tous les tests.');
    socket.disconnect();
    process.exit(0);
  }, 12000);
});

socket.on('connect_error', (err) => {
  console.error('❌ Erreur connexion:', err.message);
  console.error('   Vérifie que le backend Glow Logic tourne sur http://localhost:3005');
  process.exit(1);
});
