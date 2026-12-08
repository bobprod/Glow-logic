import type { Page } from '@playwright/test';

// Ouvre /smart et attend que React ait hydraté la page.
// Sans cette attente, un clic envoyé juste après le chargement (serveur de dev lent,
// comme sur la CI) tombe sur du HTML sans gestionnaire et il est perdu : le bouton
// reste visible mais l'état ne change pas.
export async function openSmart(page: Page) {
  await page.goto('/smart');
  await page.waitForFunction(() => {
    const bouton = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'DESIGN',
    );
    // React pose __reactProps$… sur les noeuds du DOM une fois la page hydratée.
    return !!bouton && Object.keys(bouton).some((cle) => cle.startsWith('__reactProps$'));
  });
}
