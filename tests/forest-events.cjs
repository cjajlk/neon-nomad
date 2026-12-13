const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('./fixtures/game-environment.cjs');
const snap=(run,s)=>JSON.parse(run(`JSON.stringify(${s})`));
test('one marked moth only in Adventure 11; constellation uses existing connected pickups only in Adventure 16',()=>{
 for(const mobile of [false,true]){
  const {run}=setup(mobile,4,{mode:'adventure'});
  run('level=11;board()');assert.equal(run('enemies.length'),4);
  assert.equal(run('enemies.filter(e=>e.ambush).length'),1);assert.equal(run('constellation'),null);
  run('level=16;board()');assert.equal(run('enemies.filter(e=>e.ambush).length'),0);
  assert.equal(run('constellation.keys.length'),4);
  for(const key of snap(run,'constellation.keys')) assert.equal(run(`pellets.get('${key}')`),1);
  assert.equal(run("constellation.keys.slice(1).every((k,i)=>{const [x,y]=k.split(',').map(Number),[u,v]=constellation.keys[i].split(',').map(Number);return Math.abs(x-u)+Math.abs(y-v)===1})"),true);
  run("runMode='classic';level=11;board()");assert.equal(run('enemies.filter(e=>e.ambush).length'),0);
  run('level=16;board()');assert.equal(run('constellation'),null);
 }
});
test('moth warns for 850 ms, locks its direction, cannot move on warning; flower interrupts charge',()=>{
 const {run}=setup(true,4,{mode:'adventure'});
 run("level=11;board();map=['########','#......#','#......#','#......#','########'];const special=enemies[0];special.x=2;special.y=2;special.ambush.cooldown=0;player.x=6;player.y=2;tickForestMoth(special);");
 assert.deepEqual(snap(run,"[special.ambush.phase,special.ambush.direction,special.ambush.wait,special.x]"),['warning','right',850,2]);
 run("player.x=1;for(let i=0;i<7;i++)tickForestMoth(special)");
 assert.equal(run("special.ambush.phase"),'warning');assert.equal(run('special.x'),2);
 run("tickForestMoth(special)");assert.equal(run("special.ambush.phase"),'dash');assert.equal(run('special.x'),2);
 run("tickForestMoth(special)");assert.equal(run('special.x'),3);
 run("power=60;tickForestMoth(special)");assert.equal(run("special.ambush.phase"),'patrol');assert.equal(run('special.x'),3);
});
test('charge respects walls and constellation gives score only, once, in order',()=>{
 const {run}=setup(true,4,{mode:'adventure'});
 run("level=11;board();map=['######','#..#.#','######'];const special=enemies[0];special.x=2;special.y=1;Object.assign(special.ambush,{phase:'dash',direction:'right',left:3});tickForestMoth(special)");
 assert.equal(run('special.x'),2);assert.equal(run("special.ambush.phase"),'patrol');
 run(`level=16;board();const startScore=score, coins=Progression.view().coins;
 const gather=k=>{[player.x,player.y]=k.split(',').map(Number);gatherConstellation()};
 constellation.keys.forEach(gather);constellation.keys.forEach(gather)`);
 assert.equal(run('score-startScore'),120);assert.equal(run('Progression.view().coins-coins'),0);
 run('level=16;board();const beforeWrong=score;gather(constellation.keys[2]);constellation.keys.forEach(gather)');
 assert.equal(run('score-beforeWrong'),0);assert.equal(run('constellation.status'),'missed');
 assert.equal(run('constellation.keys.every(k=>pellets.get(k)===1)'),true);
});
