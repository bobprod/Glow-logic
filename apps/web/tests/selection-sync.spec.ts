import { expect, test, type Page } from "@playwright/test";
import { openSmart } from "./helpers/openSmart";
import { stubBackend } from "./helpers/stubBackend";

// Une seule sélection de projecteurs, partagée par le Patch, le tiroir de Programmer et le plan de feu.

const channels = [
  { channel: 1, name: "Dimmer", type: "dimmer" },
  { channel: 2, name: "Rouge", type: "red" },
  { channel: 3, name: "Vert", type: "green" },
  { channel: 4, name: "Bleu", type: "blue" },
];

const par = (id: number, name: string, startAddress: number, x: number) => ({
  id, name, manufacturer: "Glow Test", total_channels: 4, start_address: startAddress, channels,
  gridPosition: { x, y: 50, z: 3 },
});

const twoPars = () => [par(1, "PAR A", 1, 25), par(2, "PAR B", 11, 75)];

const DRAWER_EMPTY = "Sélectionne un projecteur pour ouvrir ses contrôles.";
const SELECTED = /ring-white/;

const plan = (page: Page) => page.locator('[data-plan-bg="1"][tabindex="0"]');
const planFixture = (page: Page, name: string) => plan(page).locator(`button[title="${name}"]`);
const drawerSelector = (page: Page) => page.getByTitle("Choisir un projecteur (Ctrl ou Maj : en ajouter)");
const patchCard = (page: Page, name: string) => page.locator("div.cursor-pointer", { has: page.getByRole("button", { name: `Renommer ${name}`, exact: true }) });

// Clic sur la ligne d'adresse : le centre de la carte est le bouton « Allumer », qui ne sélectionne pas.
const selectInPatch = (page: Page, name: string) => patchCard(page, name).getByText(/^Univers \d+ · /).click();

async function goToStep(page: Page, step: "Patch" | "Programmer") {
  await page.locator("nav").getByRole("button", { name: new RegExp(step) }).first().click();
}

async function openDesign(page: Page, step: "Patch" | "Programmer") {
  await openSmart(page);
  await page.getByRole("button", { name: "DESIGN", exact: true }).click();
  await goToStep(page, step);
}

async function addOneFixture(page: Page) {
  await page.getByRole("button", { name: /Ajouter/ }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Ajouter/ }).last().click();
}

test.describe("Sélection partagée Patch / Programmer / plan", () => {
  test("Échap dans Programmer désélectionne, et la désélection tient", async ({ page }) => {
    await stubBackend(page, { fixtures: twoPars() });
    await openDesign(page, "Programmer");
    await planFixture(page, "PAR B").click();
    await expect(drawerSelector(page)).toHaveText("PAR B");

    await page.keyboard.press("Escape");
    await expect(page.getByText(DRAWER_EMPTY)).toBeVisible();
    await expect(planFixture(page, "PAR A")).not.toHaveClass(SELECTED);

    // Aller-retour par le Patch : le tiroir est remonté, rien ne doit être resélectionné.
    await goToStep(page, "Patch");
    await expect(patchCard(page, "PAR A")).toBeVisible();
    await goToStep(page, "Programmer");
    await expect(page.getByText(DRAWER_EMPTY)).toBeVisible();
  });

  test("au premier passage dans Programmer, le premier projecteur reste choisi par défaut", async ({ page }) => {
    await stubBackend(page, { fixtures: twoPars() });
    await openDesign(page, "Programmer");
    await expect(drawerSelector(page)).toHaveText("PAR A");
  });

  test("un projecteur ajouté dans le Patch est retrouvé dans le tiroir et sur le plan", async ({ page }) => {
    await stubBackend(page, { fixtures: twoPars() });
    await openDesign(page, "Patch");
    await addOneFixture(page);
    await expect(patchCard(page, "Face 1")).toBeVisible();
    await goToStep(page, "Programmer");
    await expect(drawerSelector(page)).toContainText(/Face 1|projecteurs/);
    await expect(planFixture(page, "Face 1")).toHaveClass(SELECTED);
    await expect(planFixture(page, "PAR A")).not.toHaveClass(SELECTED);
  });

  test("un projecteur ajouté sur l'univers 2 y reste", async ({ page }) => {
    // Univers 1 presque plein : l'ajout part sur l'univers 2, que la base ne connaît pas.
    const full = Array.from({ length: 510 }, (_, index) => ({ channel: index + 1, name: `Canal ${index + 1}`, type: "custom" }));
    await stubBackend(page, { fixtures: [{ ...par(1, "MUR LED", 1, 25), channels: full, total_channels: 510 }] });
    await openDesign(page, "Patch");
    await expect(patchCard(page, "MUR LED")).toBeVisible();
    await addOneFixture(page);
    await expect(patchCard(page, "Face 1").getByText(/^Univers 2 · /)).toBeVisible();
    await goToStep(page, "Programmer");
    await expect(planFixture(page, "Face 1")).toHaveClass(SELECTED);
    await goToStep(page, "Patch");
    await expect(patchCard(page, "Face 1").getByText(/^Univers 2 · /)).toBeVisible();
  });

  test("une copie « Dupliquer » est un vrai projecteur, sans toucher à l'original", async ({ page }) => {
    const backend = await stubBackend(page, { fixtures: twoPars() });
    await openDesign(page, "Patch");
    await selectInPatch(page, "PAR B");
    await page.getByRole("button", { name: "⋯", exact: true }).click();
    await page.getByRole("button", { name: "Dupliquer", exact: true }).click();
    await expect(patchCard(page, "PAR B (copie)")).toBeVisible();
    await expect.poll(() => backend.fixtures.length).toBe(3);
    await goToStep(page, "Programmer");
    await expect(planFixture(page, "PAR B")).toBeVisible();
    await expect(planFixture(page, "PAR B (copie)")).toBeVisible();
  });

  test("choisir un projecteur dans le Patch désactive le groupe actif", async ({ page }) => {
    await stubBackend(page, {
      fixtures: twoPars(),
      fixtureGroups: [{ id: 1, name: "Face", role: "Face", color: "#ffffff", fixtureIds: [1] }],
    });
    await openDesign(page, "Programmer");
    await plan(page).getByRole("button", { name: "Face", exact: true }).click();
    await expect(planFixture(page, "PAR A")).toHaveClass(SELECTED);

    await goToStep(page, "Patch");
    await selectInPatch(page, "PAR B");
    await goToStep(page, "Programmer");
    await expect(planFixture(page, "PAR B")).toHaveClass(SELECTED);
    await expect(planFixture(page, "PAR A")).not.toHaveClass(SELECTED);
  });

  test("une sélection au lasso sur le plan est reprise par le tiroir du Patch", async ({ page }) => {
    await stubBackend(page, { fixtures: twoPars() });
    await openDesign(page, "Programmer");
    await expect(planFixture(page, "PAR A")).toBeVisible();
    const box = (await plan(page).boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 30, box.y + box.height * 0.8, { steps: 5 });
    await page.mouse.up();
    await expect(drawerSelector(page)).toHaveText("2 projecteurs");
    await goToStep(page, "Patch");
    await expect(page.getByText("2 projecteurs sélectionnés")).toBeVisible();
  });

  test("déplacer un projecteur sur le plan n'enregistre que sa position", async ({ page }) => {
    await stubBackend(page, { fixtures: twoPars() });
    const writes: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/fixtures") && request.method() !== "GET") {
        writes.push({ method: request.method(), path: url.pathname, body: request.postDataJSON() });
      }
    });
    // Le Patch change le numéro de PAR B : cette écriture part seule, le déplacement ne doit pas la refaire.
    await openDesign(page, "Patch");
    await selectInPatch(page, "PAR B");
    await page.getByRole("spinbutton", { name: /^Numéro/ }).fill("40");
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ method: "PUT", path: "/api/fixtures/2/patch", body: { startAddress: 40 } });
    writes.length = 0;
    await goToStep(page, "Programmer");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const handle = plan(page).getByRole("button", { name: "FX" }).nth(1);
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x - 80, box.y + 60, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ method: "PUT", path: "/api/fixtures/2/position" });
    expect(Object.keys(writes[0].body)).toEqual(["gridPosition"]);
  });
});
