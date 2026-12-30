
import test from 'node:test';
import assert from 'node:assert/strict';
import {findLinkedPlayerToken,playerPortrait,playerVitals,reconcilePlayerTokens,reconcilePlayerCombatants} from '../../src/lib/vtt/playerTokenSync.ts';

const old='data:image/png;base64,AAAA',fresh='data:image/png;base64,BBBB';
const pawn={id:'p',name:'Madtrix',playerId:'old-session',x:10,y:15,size:50,hp:3,maxHp:5,imageUrl:old,visible:false,visionRange:7};
test('fiche : portrait canonique, PV, PV max, reconnexion et nom stable',()=>{
  const npc={...pawn,id:'npc',playerId:undefined,isEnemy:true};
  const identity={id:'new-session',name:'Madtrix',character:{nom:'Héros renommé',portrait:fresh,imageUrl:old,hp:7,maxhp:10}};
  const result=reconcilePlayerTokens([pawn,npc],identity);
  assert(result.changed);
  assert.deepEqual(result.tokens[0],{...pawn,playerId:'new-session',playerAccountName:'Madtrix',name:'Héros renommé',hp:7,maxHp:10,imageUrl:fresh});
  assert.equal(result.tokens[1],npc);
  assert.equal(findLinkedPlayerToken(result.tokens,{id:'later-session',name:'Madtrix'}).id,'p');
  const relink=reconcilePlayerTokens(result.tokens,{id:'later-session',name:'Madtrix'});
  assert.equal(relink.tokens[0].playerId,'later-session');
  assert.equal(relink.tokens[0].imageUrl,fresh);
  assert.equal(reconcilePlayerTokens(relink.tokens,{id:'later-session',name:'Madtrix'}).tokens,relink.tokens);
});
test('protéger les pions non liés et ignorer un chemin arbitraire',()=>{
  const npc={...pawn,id:'npc',playerId:undefined};
  const identity={id:'old-session',name:'Madtrix',character:{portrait:'C:/secret.png',hp:'0',maxhp:'12'}};
  const result=reconcilePlayerTokens([npc,pawn],identity);
  assert.equal(result.tokens[0],npc);
  assert.equal(result.tokens[1].imageUrl,old);
  assert.equal(result.tokens[1].hp,0);assert.equal(result.tokens[1].maxHp,12);
  assert.equal(playerPortrait({avatar:old}),old);
  assert.deepEqual(playerVitals({hp:null,bless:0,maxhp:'invalid',profil:{act:{b:8}}}),{hp:0,maxHp:8});
});
test('combat : ne pas toucher un ennemi homonyme',()=>{
  const a={id:'combat',tokenId:'p',name:'Madtrix',hp:3,maxHp:5,initiative:12,isEnemy:false};
  const b={...a,id:'enemy',tokenId:'npc',isEnemy:true};
  const out=reconcilePlayerCombatants([a,b],{name:'Madtrix',character:{hp:7,maxhp:10}},new Set(['p']));
  assert.deepEqual(out[0],{...a,hp:7,maxHp:10});
  assert.equal(out[1],b);
});
