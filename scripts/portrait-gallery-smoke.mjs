// Galerie Céleste dans la vraie page Compagnon (320px, sources réseau simulées).
// node scripts/portrait-gallery-smoke.mjs [--apk]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { portraitTokensOnly } from './portrait-catalog.mjs';
const require=createRequire(import.meta.url), root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {chromium}=require(path.join(root,'map-editor','node_modules','playwright'));
const apk=process.argv.includes('--apk'), url=apk?'http://localhost/':'http://grimoire-preview.invalid/';
const html=fs.readFileSync(path.join(root,apk?'player-companion/www/index.html':'src-tauri/src/commands/player_app.html'),'utf8');
const raw=JSON.parse(fs.readFileSync(path.join(root,'public','drive-fragments','Token.json'),'utf8'));
const catalogue=portraitTokensOnly(raw);
assert(catalogue.length>1000);
assert.deepEqual(portraitTokensOnly([
  ['abcdefghij','assets/maps/Token/map.png','Carte secrète'],
  ['1234567890','assets/Token/../maps/map.png','Carte cachée'],
  ['abcdefghik','assets/Token/heros.svg','SVG'],
  ['https://example.com','assets/Token/heros.png','URL'],
  ['1234567891','assets/Token/Humans/heros.png',' Héros '],
  ['1234567891','assets/Token/Humans/duplique.png','Dupliqué'],
]),[{id:'1234567891',name:'Héros',category:'Humans'}]);
if(apk)assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'player-companion/www/portrait-tokens.json'),'utf8')),catalogue,'projection APK identique');
const windowsChrome='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(fs.existsSync(windowsChrome)?windowsChrome:undefined),headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:320,height:680},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.addInitScript(({apk})=>{
    class MockSocket {
      static OPEN=1;static CONNECTING=0;static CLOSED=3;
      constructor(){this.readyState=0;this.sent=[];window.__portraitSocket=this;setTimeout(()=>{this.readyState=1;this.onopen?.();},10);}
      send(raw){const msg=JSON.parse(raw);this.sent.push(msg);if(msg.event==='join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({event:'welcome',data:{id:'portrait-demo',name:'Héros exemple'}})}),10);}
      close(){this.readyState=3;}
    }
    window.WebSocket=MockSocket;
    if(apk){localStorage.setItem('grimoire_server_addr','grimoire-preview.invalid');window.Capacitor={isNativePlatform:()=>true,Plugins:{App:{addListener:(event,handler)=>{if(event==='backButton')window.__portraitNativeBack=handler;},minimizeApp:()=>{}}}};}
  },{apk});
  const page=await ctx.newPage(), requests=[], errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const fixture=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=80;canvas.height=120;const x=canvas.getContext('2d');x.fillStyle='#534d94';x.fillRect(0,0,80,120);return canvas.toDataURL('image/png').split(',')[1]});
  const png=Buffer.from(fixture,'base64');
  let catalogFails=true,imageFails=false,delayImage=false;
  await ctx.route('**/*',async r=>{
    const request=r.request(),target=request.url();requests.push(target);
    if(target===url)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(target===new URL('/portrait-tokens.json',url).href)return r.fulfill({status:catalogFails?503:200,contentType:'application/json',body:catalogFails?'{}':JSON.stringify(catalogue)});
    if(/^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+=(?:w180|w512)$/.test(target)){
      if(target.endsWith('=w512')){
        assert(!request.headers().cookie,'aucun cookie Drive');
        if(delayImage)await new Promise(r=>setTimeout(r,500));
        if(imageFails)return r.fulfill({status:404,headers:{'access-control-allow-origin':'*'},body:''});
      }
      try{return await r.fulfill({status:200,contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:png});}catch{return;}
    }
    return r.fulfill({status:404,body:''});
  });
  await page.goto(url);
  await page.locator('#join .jbtn').filter({hasText:'Fiche Hors-Ligne'}).click();
  await page.locator('#app').waitFor({state:'visible'});
  await page.locator('.mobile-nav-btn[data-mobile-target=plus]').click();
  await page.locator('#tab-plus button').filter({hasText:'Modifier le personnage'}).click();
  await page.locator('#f-nom').fill('Héros exemple');
  await page.locator('#portrait-open').click();
  await page.locator('#portrait-status').filter({hasText:'Galerie indisponible'}).waitFor();
  assert(await page.locator('#portrait-retry').isVisible());
  catalogFails=false;await page.locator('#portrait-retry').click();
  await page.locator('.portrait-card').first().waitFor();
  assert.equal(await page.locator('.portrait-card').count(),36);
  assert.equal(await page.locator('#portrait-page').textContent(),`1 / ${Math.ceil(catalogue.length/36)}`);
  assert(await page.locator('#portrait-dialog-title').count()===0); // aucun autre portail Galerie
  const firstPage=await page.locator('.portrait-card-name').first().textContent();
  await page.locator('#portrait-next').click();
  assert.notEqual(await page.locator('.portrait-card-name').first().textContent(),firstPage);
  await page.locator('#portrait-category').selectOption('Humans');
  assert(!(await page.locator('#portrait-status').textContent()).includes('1924'));
  await page.locator('#portrait-search').fill('zzzz-no-such-token');
  assert.equal(await page.locator('.portrait-card').count(),0);
  assert.match(await page.locator('#portrait-status').textContent(),/Aucun token/);
  await page.locator('#portrait-search').fill('');
  const box=await page.locator('.portrait-dialog').boundingBox();assert(box.x>=0&&box.x+box.width<=321&&box.y>=0&&box.y+box.height<=681,'galerie contenue dans le viewport');
  await page.evaluate(()=>{ch.imageUrl='ancienne-image';ch.avatar='ancien-avatar';});
  await page.locator('.portrait-card').first().click();
  await page.locator('#portrait-gallery').waitFor({state:'hidden'});
  const chosen=await page.evaluate(()=>ch.portrait);
  assert.match(chosen,/^data:image\/png;base64,/);assert(chosen.length<1200000);
  assert.equal(await page.locator('#f-avatar-preview').getAttribute('src'),chosen);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('grimoire_wfrp2')||'{}').portrait===ch.portrait);
  assert(await page.evaluate(()=>!ch.imageUrl&&!ch.avatar));
  await page.locator('.mobile-nav-btn[data-mobile-target=home]').click();
  assert.equal(await page.locator('#mobile-avatar-img').getAttribute('src'),chosen);
  await page.evaluate(()=>goPlayerTab('fiche'));
  await page.locator('#sheet-content button').filter({hasText:'Choisir un portrait Céleste'}).click();
  await page.locator('.portrait-card').first().waitFor();
  imageFails=true;
  await page.locator('.portrait-card').first().click();
  await page.locator('#portrait-status').filter({hasText:'Image indisponible'}).waitFor();
  assert.equal(await page.evaluate(()=>ch.portrait),chosen,'ancien portrait préservé si fichier indisponible');
  imageFails=false;delayImage=true;
  await page.locator('.portrait-card').first().click();
  if(apk)await page.evaluate(()=>window.__portraitNativeBack());else assert(await page.evaluate(()=>closeTopLayer()));
  await page.locator('#portrait-gallery').waitFor({state:'hidden'});
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(()=>ch.portrait),chosen,'fermeture annule le téléchargement');
  delayImage=false;
  // Reconnexion et choix : vérifier le vrai flux character_update du Compagnon.
  await page.locator('#conn-toggle-btn').click();
  await page.locator('#server-address').fill('grimoire-preview.invalid');
  await page.locator('#player-name').fill('Héros exemple');await page.locator('#join-btn').click();
  await page.waitForFunction(()=>playerTableConnected());
  await page.evaluate(()=>goPlayerTab('perso'));
  await page.locator('#portrait-open').click();
  await page.locator('.portrait-card').first().click();
  await page.locator('#portrait-gallery').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__portraitSocket.sent.some(m=>m.event==='character_update'&&m.data.portrait===ch.portrait));
  // Import d'une photo personnelle depuis la fiche, avec vrai sélecteur de fichiers.
  await page.evaluate(()=>goPlayerTab('fiche'));
  const localJpeg=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#bc6345';ctx.fillRect(0,0,1600,1200);
    ctx.fillStyle='#284177';ctx.fillRect(0,0,800,600);
    return canvas.toDataURL('image/jpeg',.9).split(',')[1];
  });
  const oldPortrait=await page.evaluate(()=>ch.portrait);
  await page.evaluate(()=>{ch.imageUrl='ancien';ch.avatar='ancien';});
  const chooserPromise=page.waitForEvent('filechooser');
  await page.locator('#sheet-photo-btn').click();
  const chooser=await chooserPromise;
  await chooser.setFiles({name:'portrait-personnel.jpg',mimeType:'image/jpeg',buffer:Buffer.from(localJpeg,'base64')});
  await page.waitForFunction(old=>ch.portrait!==old&&ch.portrait.startsWith('data:image/png;base64,'),oldPortrait);
  const own=await page.evaluate(()=>ch.portrait);
  assert(own.length<1200000);
  assert.deepEqual(await page.evaluate(async()=>{const image=new Image();image.src=ch.portrait;await image.decode();return [image.naturalWidth,image.naturalHeight];}),[384,288]);
  assert(await page.evaluate(()=>!ch.imageUrl&&!ch.avatar));
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('grimoire_wfrp2')||'{}').portrait===ch.portrait);
  await page.waitForFunction(value=>window.__portraitSocket.sent.some(m=>m.event==='character_update'&&m.data.portrait===value),own);
  await page.locator('#f-avatar-upload').setInputFiles({name:'pas-une-photo.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')});
  await page.locator('.toast-title').filter({hasText:'Photo non importée'}).waitFor();
  assert.equal(await page.evaluate(()=>ch.portrait),own);
  await page.locator('#f-avatar-upload').setInputFiles({name:'cassee.png',mimeType:'image/png',buffer:Buffer.from('not png')});
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>ch.portrait),own);
  console.log('Photo personnelle : sélection depuis la fiche, JPEG 1600×1200 → PNG 384×288, sauvegarde et WS, refus SVG et PNG invalide OK');
  // Aucune demande vers le catalogue complet, les fragments de cartes ni le Drive privé.
  assert(!requests.some(r=>/drive-catalog|drive-fragments|\/maps\/|googleapis\.com\/drive/i.test(r)),requests.join('\n'));
  assert(requests.some(r=>/lh3\.googleusercontent\.com\/d\/.+=w512$/.test(r)));
  assert.deepEqual(errors,[]);
  if(process.env.GRIMOIRE_PORTRAIT_SCREENSHOT){await page.locator('#portrait-open').click();await page.locator('.portrait-card img').first().waitFor({state:'visible'});await page.screenshot({path:process.env.GRIMOIRE_PORTRAIT_SCREENSHOT});}
  console.log(`✅ Galerie ${apk?'APK':'PWA'} : ${catalogue.length} tokens, recherche/catégories/pages, refus hors Token, import PNG et synchronisation, erreurs/annulation, aucun accès maps.`);
  await ctx.close();
} finally {await browser.close();}
