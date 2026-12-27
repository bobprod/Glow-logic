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

  test('Programmer : commandes assez grandes, rangées vides repliées, look repris dans le Séquenceur', async ({ page }) => {
    const channels = ['dimmer', 'red', 'green', 'blue'].map((type, index) => ({
      channel: index + 1, name: type, type, minVal: 0, maxVal: 255, defaultVal: 0,
    }));
    // Enregistré après le bouchon du beforeEach, celui-ci est prioritaire.
    await stubBackend(page, {
      fixtures: [1, 2].map((id) => ({
        id, name: `PAR LED ${id}`, manufacturer: 'Glow Test', total_channels: 4, start_address: 1 + (id - 1) * 4, channels,
      })),
    });
    await openSmart(page);
    await page.getByRole('button', { name: 'DESIGN', exact: true }).click();
    await page.locator('nav').getByRole('button', { name: /Programmer/ }).click();

    // Les emplacements vides ne sont plus des boutons désactivés ; la prochaine case libre reste repérée.
    await expect(page.getByTestId('apc-next-free')).toHaveCount(1);
    await expect(page.getByTitle('Emplacement libre')).toHaveCount(0);

    // Onglets de catégorie : état actif exposé, et flèches du clavier.
    const tabs = page.getByRole('tablist', { name: 'Catégories de looks' });
    await expect(tabs.getByRole('tab', { name: 'Pour vous' })).toHaveAttribute('aria-selected', 'true');
    await tabs.getByRole('tab', { name: 'Pour vous' }).press('ArrowRight');
    await expect(tabs.getByRole('tab', { name: 'Ambiances' })).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.getByRole('tab', { name: 'Ambiances' })).toBeFocused();
    await expect(page.getByRole('tabpanel', { name: 'Ambiances' })).toBeVisible();

    // Un look ajouté prend un pad de 36 px ou plus.
    await page.getByRole('button', { name: 'Ajouter le look Lagon aux pads' }).click();
    const pad = page.getByRole('button', { name: 'Lagon', exact: true });
    await expect(pad).toBeVisible();
    for (const control of [
      pad,
      page.getByRole('button', { name: 'Rangée 1', exact: true }),
      page.getByRole('button', { name: 'Rouge', exact: true }),
      page.getByTitle(/Couper toutes les sorties/),
    ]) {
      const box = await control.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(36);
    }

    // Le même look est dans la palette du Séquenceur et se pose sur la timeline.
    await page.locator('nav').getByRole('button', { name: /Séquencer/ }).click();
    const clips = page.locator('.timeline-clip');
    const before = await clips.count();
    await page.getByRole('button', { name: 'Ajouter le look Lagon à la timeline' }).click();
    await expect(clips).toHaveCount(before + 1);
    await expect(clips.filter({ hasText: /Lagon/i })).toHaveCount(1);
  });
});
