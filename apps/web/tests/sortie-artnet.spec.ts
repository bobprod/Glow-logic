import { expect, test, type Browser, type Page } from "@playwright/test";
import { attendre, demarrerBanc, pause, PARC, type Banc } from "../../server/tests/helpers/bancArtnet";
import { openSmart } from "./helpers/openSmart";

// Ce qui sort vraiment en Art-Net quand on se sert de l'écran : vraie page, vrai serveur, base neuve à chaque essai.
// Le port 3005 doit être libre : le banc refuse de démarrer si Glow Logic est déjà ouvert.
// Les pannes du serveur seul sont dans apps/server/tests/sortieArtnet.test.ts.

const CALME = 1200; // largement plus que les envois différés de l'écran (250 ms) et la boucle du serveur (25 ms)

/**
 * Panne connue, pas encore réparée : seul le constat final a le droit d'échouer, une préparation ratée reste un échec.
 * Le jour où elle est réparée, l'essai échoue et demande de remplacer `panneConnue` par le constat seul.
 */
async function panneConnue(tache: number, constat: () => Promise<void>) {
  try {
    await constat();
  } catch (error) {
    test.info().annotations.push({ type: `panne connue, tâche ${tache}`, description: (error as Error).message.split("\n")[0] });
    return;
  }
  throw new Error(`Réparé : retirez panneConnue(${tache}, …) de cet essai et gardez son constat.`);
}

const sortieDevient = (banc: Banc, universe: number, channel: number, value: number) =>
  expect.poll(() => banc.sortie(universe, channel), { message: `univers ${universe}, canal ${channel}`, timeout: 3000 }).toBe(value);

const look = {
  id: 900, name: "Rouge PAR", color: "bg-red-500", textColor: "text-white", iconName: "Zap",
  qlcPage: 1, qlcWidget: 900, midiNote: -1, midiChannel: 1, gridCol: 0, gridRow: 0, gridW: 1, gridH: 1, page: 0, slot: 0,
  dmxCommands: [{ universe: 1, channel: 201, value: 255 }, { universe: 1, channel: 202, value: 255 }],
};

const blocDuLook = {
  id: "bloc-rouge", track: "lights", name: "ROUGE PAR", startTime: 0, duration: 60000, color: "bg-red-500", textColor: "text-white",
  qlcPage: look.qlcPage, qlcWidget: look.qlcWidget, dmxCommands: look.dmxCommands, sourceType: "pad", sourceId: String(look.id),
};

/** Un navigateur neuf. `etat` complète ce que l'écran garde d'une visite à l'autre. */
async function ouvrir(browser: Browser, etat: Record<string, unknown> = {}) {
  const contexte = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await contexte.newPage();
  await page.addInitScript((state) => {
    if (!localStorage.getItem("glow-logic-storage")) localStorage.setItem("glow-logic-storage", JSON.stringify({ state, version: 0 }));
  }, etat);
  await openSmart(page);
  return page;
}

async function etape(page: Page, nom: "Patch" | "Programmer" | "Séquencer") {
  await page.getByRole("button", { name: "DESIGN", exact: true }).click();
  await page.locator("nav").getByRole("button", { name: new RegExp(nom) }).first().click();
}

const carte = (page: Page, nom: string) =>
  page.locator("div.cursor-pointer", { has: page.getByRole("button", { name: `Renommer ${nom}`, exact: true }) });

async function choisir(page: Page, nom: string) {
  await etape(page, "Patch");
  await carte(page, nom).getByText(/^Univers \d+ · /).click();
}

async function lancerLeLook(page: Page) {
  await etape(page, "Programmer");
  await page.getByRole("button", { name: look.name }).first().click();
}

async function ouvrirLesCues(page: Page) {
  await etape(page, "Séquencer");
  await page.locator(".timeline-tab-cues").click();
}

test.describe("Sortie Art-Net depuis l'écran", () => {
  test.describe.configure({ timeout: 60_000 });
  test.use({ actionTimeout: 10_000 });
  let banc: Banc;

  test.beforeEach(async () => { banc = await demarrerBanc({ port: 3005 }); });
  test.afterEach(async ({ browser }) => {
    await Promise.all(browser.contexts().map((contexte) => contexte.close()));
    await banc?.arreter();
  });

  test("ouvrir PERFORM n'allume rien", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.getByRole("button", { name: "PERFORM", exact: true }).click();
    await expect(page.getByRole("button", { name: "APC", exact: true })).toBeVisible();
    await pause(CALME);
    // Aller-retour : l'écran est remonté, il ne doit rien envoyer non plus.
    await etape(page, "Patch");
    await expect(carte(page, PARC.par.name)).toBeVisible();
    await page.getByRole("button", { name: "PERFORM", exact: true }).click();
    await pause(CALME);
    expect(banc.canauxAllumes()).toEqual([]);
  });

  test("ouvrir PERFORM ne touche pas à une lumière déjà réglée", async ({ browser }) => {
    const socket = await banc.socket();
    socket.emit("dmx_update", { universe: 1, channel: 201, value: 77 });
    await sortieDevient(banc, 1, 201, 77);
    const page = await ouvrir(browser);
    await page.getByRole("button", { name: "PERFORM", exact: true }).click();
    await pause(CALME);
    expect(banc.sortie(1, 201)).toBe(77);
    expect(banc.canauxAllumes()).toEqual(["1:201"]);
  });

  test("l'univers et l'adresse choisis sont les mêmes dans un second navigateur et sur le serveur", async ({ browser }) => {
    const page = await ouvrir(browser);
    const autre = await ouvrir(browser);
    await choisir(page, PARC.par.name);
    await etape(autre, "Patch");
    await page.locator("label", { hasText: "Univers" }).locator("select").selectOption("2");
    await page.getByLabel(/^Numéro/).fill("401");
    await expect(carte(page, PARC.par.name).getByText("Univers 2 · 401–404")).toBeVisible();

    // Le navigateur déjà ouvert suit, un navigateur neuf aussi.
    await expect(carte(autre, PARC.par.name).getByText("Univers 2 · 401–404")).toBeVisible();
    const neuf = await ouvrir(browser);
    await etape(neuf, "Patch");
    await expect(carte(neuf, PARC.par.name).getByText("Univers 2 · 401–404")).toBeVisible();

    const fiches = (await banc.api("/api/fixtures")).body as { id: number; universe: number; start_address: number }[];
    expect(fiches.find((fiche) => fiche.id === banc.ids.par)).toMatchObject({ universe: 2, start_address: 401 });
  });

  test("« Retirer du patch » tient, ici et dans un second navigateur", async ({ browser }) => {
    const page = await ouvrir(browser);
    const autre = await ouvrir(browser);
    await etape(autre, "Patch");
    await expect(carte(autre, PARC.par.name)).toBeVisible();
    await etape(page, "Patch");
    await page.getByRole("button", { name: `Retirer ${PARC.par.name} du patch` }).click();
    await expect(carte(page, PARC.par.name)).toHaveCount(0);
    await expect(carte(autre, PARC.par.name)).toHaveCount(0);
    await pause(CALME);

    // Recharger relit la fiche sur le serveur : c'est là qu'elle revenait.
    await page.reload();
    await openSmart(page);
    await etape(page, "Patch");
    await expect(carte(page, PARC.lyre.name)).toBeVisible();
    await pause(CALME);
    await expect(carte(page, PARC.par.name)).toHaveCount(0);
  });

  test("un look suit l'adresse de son projecteur", async ({ browser }) => {
    const page = await ouvrir(browser, { smartPads: [look] });
    await choisir(page, PARC.par.name);
    await page.getByLabel(/^Numéro/).fill("401");
    await attendre("l'adresse 401 sur le serveur", async () => {
      const fiches = (await banc.api("/api/fixtures")).body as { id: number; start_address: number }[];
      return fiches.find((fiche) => fiche.id === banc.ids.par)?.start_address === 401;
    });
    await lancerLeLook(page);
    await panneConnue(4, () => sortieDevient(banc, 1, 402, 255));
  });

  test("baisser le Master baisse le look en cours", async ({ browser }) => {
    const page = await ouvrir(browser, { smartPads: [look] });
    await lancerLeLook(page);
    await sortieDevient(banc, 1, 201, 255);
    await page.getByRole("slider", { name: "Master Dimmer", exact: true }).first().fill("51");
    await panneConnue(9, () => sortieDevient(banc, 1, 201, 51));
  });

  test("un look posé sur la timeline n'allume que ses projecteurs", async ({ browser }) => {
    const page = await ouvrir(browser, { smartPads: [look], clips: [blocDuLook] });
    await etape(page, "Séquencer");
    await expect(page.locator(".timeline-clip").filter({ hasText: blocDuLook.name })).toBeVisible();
    await page.getByTitle("Play", { exact: true }).click();
    await sortieDevient(banc, 1, 202, 255);
    await pause(CALME);
    await panneConnue(11, async () => {
      expect(banc.canauxAllumes().sort()).toEqual(["1:201", "1:202"]);
    });
  });

  test("une cue enregistre le look en cours, même au canal 201", async ({ browser }) => {
    const page = await ouvrir(browser, { smartPads: [look] });
    await lancerLeLook(page);
    await sortieDevient(banc, 1, 202, 255);
    await ouvrirLesCues(page);
    await page.getByTitle("Nouvelle cue list").click();
    await page.getByTitle("Ajouter cue (capture DMX actuel)").click();
    const canaux = page.getByText(/^\d+ch$/);
    await expect(canaux).toBeVisible();
    await panneConnue(10, () => expect(canaux).toHaveText("2ch", { timeout: 1000 }));
  });

  test("« Cue suivant » passe à la cue suivante", async ({ browser }) => {
    const page = await ouvrir(browser);
    await ouvrirLesCues(page);
    await page.getByTitle("Nouvelle cue list").click();
    await page.getByTitle("Ajouter cue (capture DMX actuel)").click();
    await page.getByTitle("Ajouter cue (capture DMX actuel)").click();
    await page.getByRole("button", { name: "GO", exact: true }).click();
    await expect(page.getByText("Cue 1: Cue 1")).toBeVisible();
    await page.getByTitle("Cue suivant").click();
    // Sans cliquer, la cue 2 arriverait seule en 2,5 s : figée, elle n'arrive jamais.
    await panneConnue(10, () => expect(page.getByText("Cue 2: Cue 2")).toBeVisible({ timeout: 5000 }));
  });

  test("la liste de cues reste quand on change d'onglet", async ({ browser }) => {
    const page = await ouvrir(browser);
    await ouvrirLesCues(page);
    await page.getByTitle("Nouvelle cue list").click();
    await expect(page.getByText("Aucune Cue List")).toHaveCount(0);
    await page.locator(".timeline-tab-looks").click();
    await page.locator(".timeline-tab-cues").click();
    await expect(page.getByTitle("Nouvelle cue list")).toBeVisible();
    await panneConnue(10, () => expect(page.getByText("Aucune Cue List")).toHaveCount(0, { timeout: 1000 }));
  });
});
