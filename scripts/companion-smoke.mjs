// Test visuel/fonctionnel sans table réelle, sans stockage du joueur et sans réseau.
// npm run test:companion (source PWA) ; npm run test:companion -- --apk (copie embarquée).
// CHROME_PATH est facultatif. En l’absence de Chrome installé, utilise Chromium Playwright.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = require(path.join(root, 'map-editor', 'node_modules', 'playwright'));
const apk = process.argv.includes('--apk');
const html = fs.readFileSync(path.join(root, apk ? 'player-companion/www/index.html' : 'src-tauri/src/commands/player_app.html'), 'utf8');
const url = apk ? 'http://localhost/' : 'http://grimoire-preview.invalid/';
const screenshots = process.env.GRIMOIRE_COMPANION_SCREENSHOTS;
const windowsChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const executablePath = process.env.CHROME_PATH || (fs.existsSync(windowsChrome) ? windowsChrome : undefined);

async function context(browser, width, height, mobile = true) {
  const c = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
  await c.addInitScript(({ apk }) => {
    // Aucun WebSocket réel : les trames et actions sont conservées dans ce contexte jetable.
    window.__testSockets=[];window.__testPong=true;window.__testWakeCalls=[];window.__testVisible=true;
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__testVisible?'visible':'hidden'});
    window.__testSetVisible=visible=>{window.__testVisible=visible;document.dispatchEvent(new Event('visibilitychange'));window.__testNativeAppState?.({isActive:visible});};
    let webSentinel=null;
    Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async(type)=>{
      if(type!=='screen')throw new Error('wake lock invalide');
      window.__testWakeCalls.push(true);
      const sentinel=new EventTarget();sentinel.released=false;
      sentinel.release=async()=>{if(!sentinel.released){sentinel.released=true;window.__testWakeCalls.push(false);sentinel.dispatchEvent(new Event('release'));}};
      webSentinel=sentinel;return sentinel;
    }}});
    window.__testReleaseWake=()=>webSentinel?.release();
    class MockSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      constructor() {
        this.readyState = 0;
        this.sent = [];
        window.__testSocket = this;window.__testSockets.push(this);
        setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 10);
      }
      send(raw) {
        const message = JSON.parse(raw);
        this.sent.push(message);
        if (message.event === 'join') setTimeout(() => this.emit('welcome', { id: 'demo-player', heartbeat:true }), 10);
        if (message.event === 'client_ping' && window.__testPong) setTimeout(()=>this.emit('client_pong',{}),10);
      }
      emit(event, data) { this.onmessage?.({ data: JSON.stringify({ event, data }) }); }
      close() { const was=this.readyState;this.readyState = 3;if(was!==3)setTimeout(()=>this.onclose?.(),0); }
    }
    window.WebSocket = MockSocket;
    if (apk) {
      localStorage.setItem('grimoire_server_addr', 'grimoire-preview.invalid');
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: { ScreenAwake:{setEnabled:async({enabled})=>{window.__testWakeCalls.push(enabled);return {enabled};}}, App: { addListener: (event, handler) => { if (event === 'backButton') window.__testNativeBack = handler; if(event==='appStateChange')window.__testNativeAppState=handler; }, minimizeApp: () => { window.__testMinimized = true; } } }
      };
    }
  }, { apk });
  // Bloque également les requêtes HTTP externes, la découverte réseau et les mises à jour.
  await c.route('**/*', r => r.request().url() === url
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    : r.fulfill({ status: 404, body: '' }));
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.stack || e.message));
  await p.goto(url);
  await p.waitForTimeout(120);
  return { c, p, errors };
}
const active = p => p.locator('#app .panel.active').getAttribute('id');
async function offline(p) {
  await p.locator('#join .jbtn').filter({ hasText: 'Fiche Hors-Ligne' }).click();
  await p.locator('#app').waitFor({ state: 'visible' });
}
async function nav(p, id) { await p.locator(`.mobile-nav-btn[data-mobile-target=${id}]`).click(); }
async function connect(p, host = 'grimoire-preview.invalid') {
  await p.locator('#conn-toggle-btn').click();
  await p.locator('#server-address').fill(host);
  await p.locator('#player-name').fill('Éclaireur démo');
  await p.locator('#join-btn').click();
  await p.waitForFunction(() => playerTableConnected());
}
async function mockMap(p, w = 1200, h = 800, key = null, offset = 0) {
  await p.evaluate(({ w, h, key, offset }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#ded1a6'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#b59463'; x.lineWidth = 2;
    for (let i = 0; i < w; i += 80) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let j = 0; j < h; j += 80) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
    x.fillStyle = '#405a48'; x.fillRect(80, 80, 240, 160);
    x.fillStyle = '#49505a'; x.fillRect(700, 300, 330, 240);
    x.fillStyle = '#c09946'; x.beginPath(); x.arc(600 + offset, 400, 32, 0, Math.PI * 2); x.fill();
    window.__testSocket.emit('map_snapshot', { image_data: c.toDataURL('image/png'), ...(key===null?{}:{live:true,map_key:key}) });
  }, { w, h, key, offset });
}
async function screenshot(p, name) {
  if (!screenshots) return;
  fs.mkdirSync(screenshots, { recursive: true });
  await p.screenshot({ path: path.join(screenshots, name) });
}
async function run() {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const { c, p, errors } = await context(browser, 390, 844);
    await offline(p);
    assert.equal(await active(p), 'tab-home');
    await p.locator('#home-wake-btn').click();
    await p.waitForFunction(()=>document.querySelector('#home-wake-status').textContent==='Activé');
    assert.equal(await p.locator('#home-wake-btn').getAttribute('aria-pressed'),'true');
    assert.equal(await p.evaluate(()=>localStorage.getItem('grimoire_keep_screen_on')),'1');
    await p.evaluate(()=>window.__testSetVisible(false));
    await p.waitForFunction(()=>!wakeActive&&wakeWanted);
    await p.evaluate(()=>window.__testSetVisible(true));
    await p.waitForFunction(()=>wakeActive&&wakeWanted);
    if(!apk){
      await p.evaluate(()=>window.__testReleaseWake());await p.waitForFunction(()=>!wakeActive&&wakeWanted);
      await p.evaluate(()=>window.__testSetVisible(true));await p.waitForFunction(()=>wakeActive);
    }
    await p.locator('#home-wake-btn').click();await p.waitForFunction(()=>!wakeActive&&!wakeWanted);
    assert.equal(await p.evaluate(()=>localStorage.getItem('grimoire_keep_screen_on')),'0');
    console.log('Écran : option mémorisée, maintien '+(apk?'natif Android':'navigateur')+', libération arrière-plan et reprise OK');
    assert.equal(await p.locator('.mobile-nav-btn:visible').count(), 5);
    assert.equal(await p.locator('.tabs:visible').count(), 0);
    await nav(p, 'plus');
    assert.equal(await active(p), 'tab-plus');
    await p.locator('#tab-plus button').filter({ hasText: 'Modifier le personnage' }).click();
    assert.equal(await active(p), 'tab-perso');
    await p.locator('#f-nom').fill('Éclaireur démo');
    await p.locator('#bless-max').fill('12');
    await p.locator('#f-bless').fill('9');
    await nav(p, 'home');
    assert.equal(await p.locator('#mobile-hero-name').textContent(), 'Éclaireur démo');
    assert.equal(await p.locator('#mobile-hp').textContent(), '9');
    await p.locator('#tab-home button[aria-label="Retirer 1 point de vie"]').click();
    assert.equal(await p.locator('#mobile-hp').textContent(), '8');
    assert.equal(await p.locator('#f-bless').inputValue(), '8');
    await p.locator('#tab-home button[aria-label="Ajouter 1 point de vie"]').click();
    assert.equal(await p.locator('#mobile-hp').textContent(), '9');
    if (screenshots) { await p.waitForTimeout(3500); await screenshot(p, 'companion-accueil.png'); }

    for (const id of ['perso','fiche','combat','equip','herbo','des','carte','aide','chat','groupe','journ','recus']) {
      await p.evaluate(id => goPlayerTab(id), id);
      assert.equal(await active(p), `tab-${id}`);
      assert.equal(await p.locator('#app .panel.active').count(), 1);
      if (id === 'fiche') assert((await p.locator('#sheet-content').textContent()).trim().length > 0);
    }
    console.log('12 panneaux existants accessibles, accueil et santé synchronisés');
    await nav(p, 'carte');
    assert(await p.locator('#map-empty').isVisible());
    assert(await p.locator('#map-spawn-btn').isDisabled());
    assert(await p.locator('#map-zoom-in').isDisabled());
    await connect(p);
    await p.waitForFunction(()=>window.__testSocket.sent.some(m=>m.event==='client_ping')&&heartbeatPendingAt===0);
    // Fermer la connexion pendant une suspension; aucune boucle cachée,
    // reconnexion immédiate au retour et pas de deuxième tentative concurrente.
    const socketsBefore=await p.evaluate(()=>window.__testSockets.length);
    await p.evaluate(()=>{window.__testSetVisible(false);window.__testSocket.close();});
    await p.waitForFunction(()=>!playerTableConnected());
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>window.__testSockets.length),socketsBefore);
    await p.evaluate(()=>{lastResumeAt=0;window.__testSetVisible(true);});
    await p.waitForFunction(()=>playerTableConnected());
    assert.equal(await p.evaluate(()=>window.__testSockets.length),socketsBefore+1);
    // Détecter un socket resté OPEN alors que le serveur ne répond plus.
    await p.evaluate(()=>{window.__testPong=false;heartbeatPendingAt=Date.now()-11000;heartbeatTick();window.__testPong=true;});
    await p.waitForFunction(()=>window.__testSockets.length>=3&&playerTableConnected());
    const total=await p.evaluate(()=>window.__testSockets.length);
    assert.equal(total,socketsBefore+2);
    await p.evaluate(()=>{const stale=window.__testSockets.at(-2);stale.emit('auth_error',{message:'ancien'});stale.onclose?.();});
    assert(await p.evaluate(()=>playerTableConnected()));
    console.log('Reconnexion : après veille, détection socket muet et événements obsolètes ignorés OK');
    await nav(p, 'carte');
    assert.equal(await active(p), 'tab-carte');
    assert(await p.locator('#map-spawn-btn').isEnabled());
    await mockMap(p);
    await p.locator('#map-img').waitFor({ state: 'visible' });
    await p.waitForFunction(() => document.querySelector('#map-img').naturalWidth === 1200);
    assert(!(await p.locator('#map-empty').isVisible()));
    await p.locator('#map-zoom-in').click(); await p.locator('#map-zoom-in').click();
    assert.equal(await p.locator('#map-zoom-label').textContent(), '200 %');
    await p.locator('#map-zoom-out').click();
    assert.equal(await p.locator('#map-zoom-label').textContent(), '150 %');
    await p.locator('#map-zoom-in').click();
    const box = await p.locator('#map-container').boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2, { steps: 4 });
    await p.mouse.up();
    assert.notEqual(await p.evaluate(() => mapView.x), 0);
    await mockMap(p);
    assert.equal(await p.locator('#map-zoom-label').textContent(), '200 %');
    await p.locator('#map-reset').click();
    assert.equal(await p.locator('#map-zoom-label').textContent(), '100 %');

    // Événements tactiles réels de Chromium : pincement à deux doigts.
    const cdp = await c.newCDPSession(p);
    const bb = await p.locator('#map-container').boundingBox();
    const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:cx-20,y:cy,id:1},{x:cx+20,y:cy,id:2}] });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:cx-65,y:cy,id:1},{x:cx+65,y:cy,id:2}] });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    assert((await p.evaluate(() => mapView.zoom)) > 1, 'pincement');
    await p.locator('#map-reset').click();
    // Une image live actuelle remplace la précédente sans casser le zoom.
    await p.evaluate(() => window.__testSocket.emit('map_live_state',{state:'waiting',clear:true}));
    assert(await p.locator('#map-empty').isVisible());
    await mockMap(p,1200,800,'scene-a');
    await p.waitForFunction(() => mapView.ready && mapView.mapKey==='scene-a');
    assert.match(await p.locator('#map-status').textContent(), /Carte en direct/);
    await p.locator('#map-zoom-in').click();await p.locator('#map-zoom-in').click();
    await p.mouse.move(box.x + box.width/2, box.y + box.height/2);
    await p.mouse.down();await p.mouse.move(box.x+box.width/2-35,box.y+box.height/2,{steps:4});await p.mouse.up();
    const pan=await p.evaluate(()=>mapView.x); assert.notEqual(pan,0);
    const previous=await p.locator('#map-img').getAttribute('src');
    await mockMap(p,1200,800,'scene-a',50);
    await p.waitForFunction(old=>document.querySelector('#map-img').src!==old && mapView.ready,previous);
    assert.equal(await p.locator('#map-zoom-label').textContent(),'200 %');
    assert.equal(await p.evaluate(()=>mapView.x),pan);
    await p.evaluate(()=>window.__testSocket.emit('map_live_state',{state:'paused',clear:false}));
    assert.match(await p.locator('#map-status').textContent(),/Carte en pause/);
    assert(await p.locator('#map-img').isVisible());
    await mockMap(p,1200,800,'scene-a',50); // même image : reprise sans clignotement
    await p.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('Carte en direct'));
    assert.equal(await p.locator('#map-zoom-label').textContent(),'200 %');
    await mockMap(p,1200,800,'scene-b',100); // même taille, autre carte
    await p.waitForFunction(()=>mapView.mapKey==='scene-b' && mapView.ready);
    assert.equal(await p.locator('#map-zoom-label').textContent(),'100 %');
    await p.evaluate(()=>{window.__testSocket.emit('map_live_state',{state:'off',clear:true});});
    assert(await p.locator('#map-empty').isVisible());
    assert(!(await p.locator('#map-img').isVisible()));
    await mockMap(p,1200,800,'scene-c');await p.locator('#map-img').waitFor({state:'visible'});
    console.log('Carte en direct : image dynamique, zoom et pan préservés, pause/reprise et changement de carte de même taille OK');
    if (screenshots) { await p.waitForTimeout(3000); await screenshot(p, 'companion-carte.png'); }
    const before = await p.locator('#map-container').boundingBox();
    await p.locator('#map-expand').click();
    assert.equal(await p.locator('#map-expand').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('.mobile-nav:visible').count(), 0);
    const after = await p.locator('#map-container').boundingBox();
    assert(after.height > before.height);
    if (apk) await p.evaluate(() => window.__testNativeBack());
    else assert(await p.evaluate(() => closeTopLayer()));
    assert.equal(await p.locator('#map-expand').getAttribute('aria-pressed'), 'false');
    p.once('dialog', d => d.accept());
    await p.locator('#map-spawn-btn').click();
    assert(await p.evaluate(() => window.__testSocket.sent.some(x => x.event === 'spawn_token')));
    await p.evaluate(() => { window.__testSocket.readyState = 3; updateStatusBanner(); });
    assert(await p.locator('#map-spawn-btn').isDisabled());
    await connect(p, 'other-demo.invalid');
    await nav(p, 'carte');
    assert(await p.locator('#map-empty').isVisible());
    assert(!(await p.locator('#map-img').isVisible()));
    await p.evaluate(() => window.__testSocket.emit('map_snapshot', {image_data:'data:image/png;base64,invalid'}));
    await p.waitForFunction(() => document.querySelector('#map-empty strong').textContent === 'Carte indisponible');
    await nav(p, 'home');
    await mockMap(p);
    await nav(p, 'carte');
    await p.locator('#map-img').waitFor({ state:'visible' });
    console.log('Carte : attente, réception simulée, zoom +/−, glisser, pincement, plein écran, reset, placement, hors-ligne, changement de table et image invalide OK');
    assert.deepEqual(errors, []);
    await c.close();

    for (const [w,h,mobile] of [[320,640,true],[844,390,true],[1000,800,false]]) {
      const {c,p,errors} = await context(browser,w,h,mobile);
      await offline(p);
      const isPhone = await p.evaluate(() => isPlayerPhone());
      assert.equal(await active(p), isPhone ? 'tab-home' : 'tab-perso');
      if (isPhone) {
        assert.equal(await p.locator('.mobile-nav-btn:visible').count(),5);
        assert((await p.locator('.mobile-nav').evaluate(e => e.scrollWidth-e.clientWidth)) <= 1);
        await nav(p,'carte');
        assert(await p.locator('#map-container').isVisible());
      } else {
        assert.equal(await p.locator('.tabs .tab:visible').count(),12);
        await p.locator('.tab[data-player-tab=carte]').click();
        assert.equal(await active(p),'tab-carte');
      }
      assert.deepEqual(errors,[]);
      await c.close();
      console.log(`Viewport ${w}×${h} : navigation ${isPhone?'mobile':'tablette/desktop'} OK`);
    }
    console.log(`✅ Compagnon ${apk?'APK embarqué (pont natif simulé)':'PWA'} : tous les contrôles réussis.`);
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exit(1); });