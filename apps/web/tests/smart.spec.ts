import { expect, test } from '@playwright/test';
import { stubBackend } from './helpers/stubBackend';

// Vérifie la page Smart (Perform) telle qu'elle est aujourd'hui.
// Utilise le simulateur de backend : pas besoin d'un serveur API lancé.
test.describe('SMART Page Tests', () => {
  test.beforeEach(async ({ page }) => {
    await stubBackend(page);
  });

  test('loads /smart and shows the BPM and safety indicators', async ({ page }) => {
    const response = await page.goto('/smart');
    expect(response?.status()).toBe(200);

    await expect(page.getByText('BPM').first()).toBeVisible();
    await expect(page.getByText('LASER', { exact: true })).toBeVisible();
    await expect(page.getByText('PYRO', { exact: true })).toBeVisible();
  });

  test('has no critical console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/smart');
    await expect(page.getByText('BPM').first()).toBeVisible();

    // Erreurs non bloquantes connues : favicon et hydratation.
    const critical = errors.filter((e) => !e.includes('favicon') && !e.includes('hydration'));
    expect(critical).toHaveLength(0);
  });
});
