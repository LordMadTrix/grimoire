// Test pixel par pixel d'une carte fictive. Aucune campagne, aucun hub réel.
// Le même composant MapCanvas est monté dans un navigateur jetable via Vite.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const require=createRequire(import.meta.url);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const { chromium }=require(path.join(root,'map-editor','node_modules','playwright'));
const chrome='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const executablePath=process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined);

const harness=`
import {mount,unmount} from 'svelte';
import MapCanvas from '/src/components/MapCanvas.svelte';
import * as PIXI from 'pixi.js';
import {renderTokens} from '/src/lib/vtt/rendu/tokens.ts';
import {syncPlayerCharacter} from '/src/lib/stores/vtt.svelte.ts';
import {vttStore} from '/src/lib/stores/vtt.svelte.ts';
import {renderMobileMapSnapshot,captureMobileMapSnapshot,mobileVisibleTokens,mobileVisiblePins,mobileSnapshotSize} from '/src/lib/vtt/mobileSnapshot.ts';
const makeCanvas=(w=160,h=100,color='#e13742')=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);return c;};
const sample=makeCanvas(); const base=sample.getContext('2d');base.fillStyle='#22a455';base.fillRect(0,0,80,100);
const token=(extra={})=>({id:'demo',name:'Pion',x:30,y:50,size:12,visible:true,...extra});
const pin=(extra={})=>({id:'p',label:'Repère',x:30,y:40,...extra});
const visible=(x,y,w,h,op='reveal')=>({type:'rect',op,x,y,width:w,height:h});
const wall={type:'wall',points:[{x:50,y:0},{x:50,y:100}]};
const defaults={width:160,height:100,map:sample,gridSize:10,showGrid:false,showTokenNames:false,showTokenHpBars:false,showPins:true,fowEnabled:true,fowShapes:[],tokens:[],pins:[],walls:[],blackout:false};
const render=(extra={})=>renderMobileMapSnapshot({...defaults,...extra});
const px=(c,x,y)=>Array.from(c.getContext('2d').getImageData(x,y,1,1).data);
const encoded=c=>c.toDataURL();
const fog=[10,14,26,255],green=[34,164,85,255],red=[225,55,66,255];
const checks=[];function equal(a,b,name){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(name+': '+JSON.stringify(a)+' !== '+JSON.stringify(b));checks.push(name);}
window.__runPixelChecks=()=>{
 let c=render({fowShapes:[visible(0,0,80,100)]});equal(px(c,40,40),green,'zone révélée');equal(px(c,120,40),fog,'zone secrète opaque');
 c=render({fowShapes:[visible(0,0,80,100),visible(20,20,20,20,'hide')]});equal(px(c,30,30),fog,'masquage manuel opaque');
 const baseline=encoded(render({fowEnabled:false}));
 equal(encoded(render({fowEnabled:false,tokens:[token({visible:false,color:0xff00ff,visionRange:100}),token({conditions:['invisible'],color:0xff00ff})],pins:[pin({secret:true,revealed:false,color:0xff00ff}),pin({playerVisible:false,color:0xff00ff})]})),baseline,'pions masqués et épingles secrètes sans aucun pixel');
 equal(px(render({tokens:[token({visible:false,visionRange:100})]}),30,50),fog,'pion masqué sans vision');
 equal(px(render({tokens:[token({visionRange:100,conditions:['invisible']})]}),30,50),fog,'pion invisible sans vision');
 c=render({tokens:[token({visionRange:10})],walls:[wall]});equal(px(c,40,50),green,'vision devant mur');equal(px(c,70,50),fog,'mur bloque la révélation');
 c=render({tokens:[token({visionRange:10})],walls:[{...wall,type:'door',isOpen:true}]});equal(px(c,70,50),green,'porte ouverte laisse voir');
 c=render({tokens:[token({x:60,y:50,visionRange:5,visionAngle:90,rotation:90})]});equal(px(c,95,50),red,'cône en avant');equal(px(c,30,50),fog,'arrière du cône masqué');
 c=render({tokens:[token({visionRange:10})],fowShapes:[visible(60,40,20,20,'hide')]});equal(px(c,70,50),fog,'masquage manuel prioritaire sur vision');
 c=render({tokens:[token({visionRange:10})],fowShapes:[visible(60,40,20,20,'hide'),visible(60,40,20,20)]});equal(px(c,70,50),green,'révélation manuelle ultérieure');
 const overlay=makeCanvas(160,100,'#ff00ff');c=render({fowShapes:[visible(0,0,80,100)],dungeon:overlay,spells:overlay,drawings:overlay});equal(px(c,120,50),fog,'décors et sorts sous le brouillard');
 c=render({blackout:true,map:null,fowEnabled:false,tokens:[token()],pins:[pin()],dungeon:overlay});equal(px(c,30,50),fog,'écran noir sans fond ni pions');
 equal(mobileVisiblePins([pin({secret:true,revealed:true}),pin({playerVisible:false}),pin({secret:true})]).length,1,'seule épingle révélée');
 equal(mobileVisibleTokens([token({visible:false}),token({conditions:['invisible']}),token({visible:true})],10,[]).length,1,'seul pion autorisé');
 equal(mobileSnapshotSize(4000,2000),{width:1440,height:720,scale:.36},'taille bornée');
 const ally=token({id:'hero',x:120,y:50,playerId:'online',visible:true});
 const portrait=makeCanvas(20,20,'#a335ea');
 c=render({tokens:[ally,token({id:'hidden',playerId:'other',visible:false,x:100,y:50}),token({id:'enemy',isEnemy:true,x:140,y:50})],portraits:new Map([['hero',portrait]])});
 equal(px(c,120,50),[163,53,234,255],'portrait joueur public visible sur brouillard');
 equal(px(c,112,38),fog,'décor caché intact à côté du portrait');
 equal(px(c,100,50),fog,'joueur masqué sur brouillard');
 equal(px(c,140,50),fog,'ennemi reste masqué');
 equal(px(render({tokens:[{...ally,conditions:['invisible']}],portraits:new Map([['hero',portrait]])}),120,50),fog,'joueur invisible reste masqué');
 equal(px(render({blackout:true,tokens:[ally],portraits:new Map([['hero',portrait]])}),120,50),fog,'blackout masque aussi le joueur');
 return checks;
};
window.__checkPlayerSync=async()=>{
 const redP=makeCanvas(32,32,'#d02020').toDataURL(),blueP=makeCanvas(32,32,'#2040d0').toDataURL();
 const hero=token({id:'sync-hero',name:'Madtrix',playerId:'old-id',imageUrl:redP,hp:3,maxHp:5,x:25,y:30,visible:true});
 vttStore.tokens=[hero,token({id:'npc',name:'Madtrix',isEnemy:true,x:25,y:40})];
 vttStore.activeMapId='a';vttStore.maps=[{id:'a',name:'A',tokens:[]},{id:'b',name:'B',tokens:[{...hero,id:'off-hero',x:75}]}];
 vttStore.combatants=[{id:'combat',tokenId:'sync-hero',name:'Madtrix',hp:3,maxHp:5,initiative:12,isEnemy:false}];
 syncPlayerCharacter({id:'new-id',name:'Madtrix',character:{nom:'Madtrix',portrait:blueP,imageUrl:redP,hp:7,maxhp:10}});
 const current=vttStore.tokens[0];
 equal([current.imageUrl,current.hp,current.maxHp,current.playerId,current.x,current.y],[blueP,7,10,'new-id',25,30],'fiche vers pion : portrait, PV, PV max, reconnexion, position conservée');
 equal([vttStore.maps[1].tokens[0].imageUrl,vttStore.maps[1].tokens[0].x],[blueP,75],'scène inactive synchronisée sans déplacement');
 equal([vttStore.combatants[0].hp,vttStore.combatants[0].maxHp],[7,10],'initiative et PV synchronisés');
 equal(vttStore.tokens[1].imageUrl,undefined,'PNJ homonyme intact');
 // Vrai pipeline PIXI : même identifiant, image différente.
 const world=new PIXI.Container(),layer=new PIXI.Container();world.addChild(layer);
 const ctx={tokenLayer:layer,worldContainer:world,tokenSprites:new Map(),loadingTextures:new Set(),tokens:[hero],isGM:false,vaultPath:'',gridSize:10,spotlightTokenId:null,selectedTokenIds:new Set(),dragOffsets:new Map(),draggedTokenId:null,onTokenPointerDown:()=>{},cleanSvgDataUrl:x=>x,vttMode:'select'};
 const sprite=()=>ctx.tokenSprites.get(hero.id)?.__tokenSprite;
 const awaitReady=async()=>{for(let i=0;i<100;i++){if(sprite()?.visible)return;await new Promise(r=>setTimeout(r,10));}throw Error('texture non chargée');};
 renderTokens(ctx);await awaitReady();const first=sprite().texture.label;
 const readCenter=()=>px(sprite().texture.source.resource,256,256);
 equal(readCenter(),[208,32,32,255],'portrait initial rouge dans texture réelle');
 ctx.tokens=[{...hero,imageUrl:blueP}];renderTokens(ctx);await awaitReady();
 equal(readCenter(),[32,64,208,255],'même pion : nouvelle texture bleue');
 if(sprite().texture.label===first)throw Error('cache portrait inchangé');
 // Retrait et changement rapide : ancienne requête ne doit pas revenir.
 ctx.tokens=[{...hero,imageUrl:redP}];renderTokens(ctx);
 ctx.tokens=[{...hero,imageUrl:blueP}];renderTokens(ctx);
 await awaitReady();await new Promise(r=>setTimeout(r,100));
 equal(readCenter(),[32,64,208,255],'chargements successifs : dernière image conservée');
 ctx.tokens=[{...hero,imageUrl:undefined}];renderTokens(ctx);
 equal(sprite().visible,false,'portrait retiré : texture non affichée');
 ctx.tokens=[];renderTokens(ctx);world.destroy({children:true});
 vttStore.tokens=[];vttStore.maps=[];vttStore.activeMapId=null;vttStore.combatants=[];
 return checks.slice(-8);
};
window.__mountMapHarness=()=>{
 const map=sample.toDataURL('image/png');vttStore.currentMap=map;vttStore.isBlackout=false;vttStore.gridSize=10;vttStore.showGrid=false;vttStore.showTokenNames=false;vttStore.showTokenHpBars=false;vttStore.showPins=true;vttStore.dungeonTiles=[];vttStore.ambientLight='day';
 window.__mapComponent=mount(MapCanvas,{target:document.getElementById('host'),props:{isGM:true,mapUrl:map,gridEnabled:false,gridSize:10,fowEnabled:true,fowShapes:[visible(0,0,80,100)],tokens:[token({visible:false,color:0xff00ff}),token({id:'allowed',visible:true,x:10,y:15}),token({id:'mobile-hero',playerId:'player-demo',visible:true,x:145,y:80,imageUrl:makeCanvas(20,20,'#a335ea').toDataURL()})],pins:[pin({secret:true,revealed:false})],walls:[]}});
};
window.__capture=()=>captureMobileMapSnapshot();
window.__checkCaptured=async()=>{
 for(let i=0;i<100;i++){
   const uri=captureMobileMapSnapshot();const image=new Image();image.src=uri;await image.decode();const c=makeCanvas(image.naturalWidth,image.naturalHeight);c.getContext('2d').drawImage(image,0,0);
   if(JSON.stringify(px(c,145,80))!==JSON.stringify([163,53,234,255])){await new Promise(r=>setTimeout(r,20));continue;}
   equal(px(c,120,50),fog,'pipeline réel MapCanvas : secret opaque');
   equal(px(c,40,40),green,'pipeline réel MapCanvas : visible');
   equal(px(c,145,80),[163,53,234,255],'pipeline réel MapCanvas : portrait joueur visible sur brouillard');
   return uri;
 }
 throw Error('portrait joueur non rendu dans l’aperçu réel');
};
window.__checkBlackout=async()=>{vttStore.isBlackout=true;const img=new Image();img.src=captureMobileMapSnapshot();await img.decode();const c=makeCanvas(img.naturalWidth,img.naturalHeight);c.getContext('2d').drawImage(img,0,0);equal(px(c,50,50),fog,'pipeline réel MapCanvas : écran noir');vttStore.isBlackout=false;};
window.__stale=()=>{vttStore.currentMap='data:image/png;base64,invalid';try{captureMobileMapSnapshot();return false;}catch{return true;}};
window.__unmount=async()=>{await unmount(window.__mapComponent);try{captureMobileMapSnapshot();return false;}catch{return true;}};
window.__ready=true;
`;
async function freePort(){const s=net.createServer();await new Promise((resolve,reject)=>s.once('error',reject).listen(0,'127.0.0.1',resolve));const port=s.address().port;await new Promise(resolve=>s.close(resolve));return port;}
const port=await freePort();
const plugin={name:'grimoire-mobile-map-test',resolveId(id){if(id==='virtual:grimoire-map-test')return '\0'+id;},load(id){if(id==='\0virtual:grimoire-map-test')return harness;},configureServer(server){server.middlewares.use('/__grimoire_map_test',async(req,res)=>{try{const html='<html><head><meta charset="utf-8"></head><body style="margin:0"><div id="host" style="width:800px;height:600px;position:relative"></div><script type="module" src="/@id/virtual:grimoire-map-test"></script></body></html>';res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__grimoire_map_test',html));}catch(e){res.statusCode=500;res.end(String(e));}});}};
const server=await createServer({root,plugins:[plugin],server:{host:'127.0.0.1',port,strictPort:true},logLevel:'error'});
let browser;
try{
 await server.listen();browser=await chromium.launch({executablePath,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:900,height:700},serviceWorkers:'block'});
 const origin='http://127.0.0.1:'+port;
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/__grimoire_map_test');await page.waitForFunction(()=>window.__ready===true,{},{timeout:30000});
 const checked=await page.evaluate(()=>window.__runPixelChecks());for(const check of checked)console.log('✔ '+check);
 const synced=await page.evaluate(()=>window.__checkPlayerSync());for(const check of synced)console.log('✔ '+check);
 assert.equal(await page.evaluate(()=>{try{window.__capture();return false;}catch{return true;}}),true,'aucun fournisseur GM : pas de capture');
 await page.evaluate(()=>window.__mountMapHarness());await page.waitForFunction(()=>{try{return window.__capture().startsWith('data:image/png;base64,');}catch{return false;}},{},{timeout:15000});
 const uri=await page.evaluate(()=>window.__checkCaptured());console.log('✔ composant MapCanvas réel : capture masquée et pixels visibles');
 await page.evaluate(()=>window.__checkBlackout());console.log('✔ composant MapCanvas réel : écran noir');
 assert.equal(await page.evaluate(()=>window.__stale()),true,'changement de carte bloqué');
 assert.equal(await page.evaluate(()=>window.__unmount()),true,'fournisseur détruit : pas de capture');
 assert.deepEqual(errors,[]);
 if(process.env.GRIMOIRE_MAP_SNAPSHOT_SCREENSHOT){fs.writeFileSync(process.env.GRIMOIRE_MAP_SNAPSHOT_SCREENSHOT,Buffer.from(uri.split(',')[1],'base64'));}
 console.log('✅ Aperçu joueur sécurisé : contrôles pixel et rendu MapCanvas réussis.');
 await ctx.close();
}finally{await browser?.close();await server.close();}