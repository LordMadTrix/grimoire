import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('../map-editor/node_modules/playwright');

const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;

function startPreviewServer() {
  return spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { stdio: 'ignore' }
  );
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Serveur pas encore prêt
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Serveur preview injoignable après ${timeoutMs} ms`);
}

async function run() {
  const server = startPreviewServer();
  let browser;
  const pageErrors = [];
  try {
    await waitForServer(URL);

    const executablePath =
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

    browser = await chromium.launch({
      executablePath,
      headless: true,
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    await page.addInitScript(() => {
      localStorage.setItem('grimoire_ollama_onboard_dismissed', 'true');
      localStorage.setItem('grimoire_whats_new_seen', '99.0.0');
    });

    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.accueil-profil, .app-layout', { timeout: 15000 });

    if (await page.locator('.accueil-profil').isVisible()) {
      await page.locator('.accueil-profil button:has-text("Ouvrir le profil")').click();
      await page.waitForSelector('.app-layout', { timeout: 15000 });
    }

    const logoText = await page.locator('.logo-text').textContent();
    assert.equal(logoText?.trim(), 'Grimoire', 'Le logo Grimoire doit être visible');

    // Tester la bascule vers la vue Éditeur (lazy-loading de Editor.svelte)
    const editorBtn = page.locator('button:has-text("Notes"), button:has-text("Éditeur"), button[title*="Éditeur"]').first();
    if (await editorBtn.count()) {
      await editorBtn.click();
      await page.waitForSelector('.editor-wrapper, .empty-editor, .editor-container', { timeout: 8000 }).catch(() => {});
    }

    // Tester l'ouverture des Paramètres (lazy-loading de SettingsModal.svelte)
    const settingsBtn = page.locator('button[title*="Paramètres"], button:has-text("Paramètres")').first();
    if (await settingsBtn.count()) {
      await settingsBtn.click();
      await page.waitForSelector('.settings-modal, [role="dialog"]', { timeout: 8000 });
      await page.keyboard.press('Escape');
    }

    // Tester le Guide de l'Herboriste (lazy-loading de HerboristeModal.svelte)
    const herboBtn = page.locator('button:has-text("Herboriste")').first();
    if (await herboBtn.count()) {
      await herboBtn.click({ force: true });
      await page.waitForSelector('.herbo-overlay', { timeout: 8000 });
    }

    assert.deepEqual(pageErrors, [], `Erreurs JS détectées dans la page : ${pageErrors.join(' | ')}`);
    console.log('✅ Test E2E fumée réussi (0 erreur JS, UI et lazy-loading validés).');
  } catch (err) {
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    throw err;
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
  }
}

run().catch((err) => {
  console.error('❌ Échec E2E :', err);
  process.exit(1);
});
