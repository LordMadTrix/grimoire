
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveMapController } from '../../src/lib/vtt/liveMapController.ts';

function fixture(overrides={}) {
  let vault='campaign-a', map='map-a', revision='r1', image='png-A', seq=0, captureCount=0, state;
  const calls=[];
  const ctl=createLiveMapController({
    vault:()=>vault,map:()=>map,revision:()=>revision,capture:()=>{ captureCount++; if(!image)throw Error('loading');return image; },
    start:async(path)=>{calls.push(['start',path]);return 'lease-'+(++seq);},
    update:async(...args)=>{calls.push(args);},
    pause:async(id)=>{calls.push(['pause',id]);},
    state:s=>state=s,interval:60000,...overrides,
  });
  return {ctl,calls, get state(){return state;},get captures(){return captureCount;},
    change:(p)=>{if('vault'in p)vault=p.vault;if('map'in p)map=p.map;if('revision'in p)revision=p.revision;if('image'in p)image=p.image;}
  };
}
test('direct est opt-in, envoi initial et changements seuls, même identifiant de carte',async()=>{
  const f=fixture();
  try{
    assert.equal(f.calls.length,0);
    await f.ctl.start();
    assert.equal(f.state.active,true);
    const first=f.calls.find(c=>c[1]==='frame');assert(first);
    await f.ctl.tick();assert.equal(f.captures,1);
    f.change({revision:'r2',image:'png-B'});
    await f.ctl.tick();
    const frames=f.calls.filter(c=>c[1]==='frame');assert.equal(frames.length,2);
    assert.equal(frames[0][2],frames[1][2]);
    assert.equal(frames[1][3],'png-B');
    f.change({revision:'r3'});await f.ctl.tick();assert.equal(f.calls.filter(c=>c[1]==='frame').length,2);
    await f.ctl.pause();assert.equal(f.state.active,false);
    f.change({revision:'r4',image:'png-C'});await f.ctl.tick();assert.equal(f.calls.filter(c=>c[1]==='frame').length,2);
    await f.ctl.start();const resumed=f.calls.filter(c=>c[1]==='frame').at(-1);assert.equal(resumed[2],first[2]);assert.equal(resumed[3],'png-C');
  }finally{await f.ctl.dispose();}
});
test('nouvelle carte, chargement : effacement puis nouvel identifiant; changement campagne arrête',async()=>{
  const f=fixture();
  try{
    await f.ctl.start();const first=f.calls.find(c=>c[1]==='frame');
    f.change({map:'map-b',revision:'loading',image:null});await f.ctl.tick();
    assert.equal(f.calls.at(-1)[1],'waiting');
    f.change({revision:'ready',image:'png-A'});await f.ctl.tick();
    assert.notEqual(f.calls.at(-1)[2],first[2]);
    const count=f.calls.filter(c=>c[1]==='frame').length;
    f.change({vault:'campaign-b',map:'map-c',revision:'r5',image:'secret-new'});
    await f.ctl.tick();assert.equal(f.state.active,false);
    assert.equal(f.calls.filter(c=>c[1]==='frame').length,count);
    assert(!JSON.stringify(f.calls).includes('secret-new'));
  }finally{await f.ctl.dispose();}
});
test('erreur de serveur : désactivation, aucun redémarrage implicite',async()=>{
  const f=fixture({update:async()=>{throw Error('Partage expiré');}});
  try{await f.ctl.start();assert.equal(f.state.active,false);assert.match(f.state.message,/expiré/);await f.ctl.tick();assert.equal(f.calls.filter(c=>c[0]==='start').length,1);}
  finally{await f.ctl.dispose();}
});
test('pause pendant un envoi empêche les suivantes',async()=>{
  let release, updates=0, unblock=new Promise(r=>release=r);
  const f=fixture({update:async()=>{updates++;if(updates===2)await unblock;}});
  try{
    await f.ctl.start();
    f.change({revision:'r2',image:'png-B'});
    const pending=f.ctl.tick();await Promise.resolve();
    await f.ctl.pause();release();await pending;
    await f.ctl.tick();assert.equal(updates,2);assert.equal(f.state.active,false);assert.equal(f.state.message,'Carte en pause');
  }finally{release();await f.ctl.dispose();}
});
