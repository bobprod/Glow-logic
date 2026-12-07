import { expect, test } from '@playwright/test';
import { openSmart } from './helpers/openSmart';
import { stubBackend } from './helpers/stubBackend';

// Tests visuels alignés sur l'interface actuelle (design à trois étapes).
// Les éléments qui ne sont visibles qu'après une action (mode PERFORM, menu Statut,
// menu ⋯, accordéon des modèles) sont ouverts explicitement, comme le ferait l'opérateur.

test.describe('Glow Logic visual smoke', () => {
  test.beforeEach(async ({ page }) => {
    await stubBackend(page);
  });

  test('shows core Smart modules and safety indicators', async ({ page }) => {
    await openSmart(page);
    // Les pads et le mixeur DMX sont dans le mode PERFORM.
    await page.getByRole('button', { name: /PERFORM/ }).click();
    // La surface par défaut du widget est APC ; les scènes live sont sur le bouton « Live » voisin.
    await page.getByRole('button', { name: 'APC', exact: true }).locator('xpath=preceding-sibling::button[1]').click();

    await expect(page.locator('.scene-pads-grid')).toBeVisible();
    await expect(page.locator('.dmx-groups-mixer')).toBeVisible();
    await expect(page.getByText('Master dimmer').first()).toBeVisible();

    // LASER et PYRO sont dans le sous-menu Statut de la barre du haut.
    await page.getByRole('button', { name: /^Statut/ }).click();
    await expect(page.getByText('LASER', { exact: true })).toBeVisible();
    await expect(page.getByText('PYRO', { exact: true })).toBeVisible();
  });

  test('guided tour reaches project export and import steps', async ({ page }) => {
    await openSmart(page);
    // Le guide écoute l'événement après le montage : on réessaie jusqu'à ce qu'il s'affiche.
    await expect(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event('glowlogic:start-tour')));
      await expect(page.getByText('Guide 1/11')).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15000 });

    for (let index = 0; index < 7; index += 1) {
      await page.getByRole('button', { name: /Suivant/i }).click();
    }

    await expect(page.getByText('Export show propre')).toBeVisible();
    await expect(page.locator('.project-export-button')).toBeVisible();

    await page.getByRole('button', { name: /Suivant/i }).click();
    await expect(page.getByText('Import projet')).toBeVisible();
    await expect(page.locator('.project-import-button')).toBeVisible();
  });

  test('project modal exposes final import and export controls', async ({ page }) => {
    await openSmart(page);
    // « Projet : … » est dans le menu ⋯ de la barre du haut (titre « Ouvrir le projet courant »).
    await page.getByRole('button', { name: "Menu plus d'options" }).click();
    await page.getByTitle('Ouvrir le projet courant').click();

    await expect(page.locator('.project-export-button')).toBeVisible();
    await expect(page.locator('.project-import-button')).toBeVisible();
    await expect(page.getByText('Exporter .glowproject')).toBeVisible();
    await expect(page.getByText('Importer .glowproject')).toBeVisible();
  });

  test('fixture profile import entry is visible in patch view', async ({ page }) => {
    await openSmart(page);
    // Le Patch est dans le mode DESIGN ; les entrées d'import et de scan sont dans
    // l'accordéon « Modèles de projecteurs » du tiroir « Mes projecteurs ».
    await page.getByRole('button', { name: 'DESIGN', exact: true }).click();
    await page.getByRole('button', { name: /Modèles de projecteurs/ }).click();

    await expect(page.locator('.fixture-profile-import-entry')).toBeVisible();
    await expect(page.locator('.fixture-profile-scan-entry')).toBeVisible();
  });
});
