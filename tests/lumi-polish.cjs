const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('./fixtures/game-environment.cjs');
const Balance=require('../game-balance.js');
const configure=(run,enemy,pellet)=>run(`state='playing';freeze=0;power=0;runBonus.clearTransient();map=['#######','#.....#','#######'];player={x:1,y:1,dir:'right',next:'right'};enemies=${enemy?[{x:enemy,y:1,dir:'left'}].map(e=>JSON.stringify(e)).join(',').replace(/^/,'[').replace(/$/,']'):'[]'};pellets=new Map([['${pellet}',1]]);dashCooldown=0`);
test('ordinary bond loses a life on an intermediate moth, Vesper crosses',()=>{
 for(const companion of ['lumi','vesper']){
  const {run}=setup(true,1,{mode:'adventure',companion});configure(run,2,'5,1');
  run('dash()');assert.equal(run('lives'),companion==='lumi'?4:5);
  assert.equal(run('pellets.size'),1);
  if(companion==='vesper')assert.equal(run('player.x'),4);
 }
});
test('last light collected mid-bond immediately completes the clearing and awards once',()=>{
 const {run}=setup(true,1,{mode:'adventure'});configure(run,0,'2,1');
 run('dash()');assert.equal(run('state'),'cleared');assert.equal(run('level'),2);
 assert.equal(run('Progression.view().coins'),25);assert.equal(run('Progression.completeAdventure(1,25)'),0);
});
test('blocked bond never advances a challenge or spends recharge',()=>{
 const {run}=setup(true,1,{mode:'adventure'});configure(run,0,'5,1');
 run("player.dir=player.next='up';dash()");
 assert.equal(run('dashCooldown'),0);assert.equal(run("Progression.view().missions.find(m=>m.id==='dashes').count"),0);
});
test('last-lights timer runs for three or fewer and freezes on pause',()=>{
 const {run}=setup(true,1,{mode:'adventure'});configure(run,0,'5,1');
 run("player.dir=player.next='up';for(let i=0;i<60;i++)step();pause();step()");
 assert.equal(run('lastLightsMs'),8000);assert.equal(run('pellets.size'),1);
 run('collectReward(1)');assert.equal(run('lastLightsMs'),0);
});
test('Adventure caps at 90 percent; Classic keeps its previous curve',()=>{
 assert.equal(Balance.enemyRatio(21,'adventure'),.9);
 assert.equal(Balance.enemyRatio(400,'adventure'),.9);
 assert.equal(Balance.enemyRatio(23,'classic'),1);
 assert.equal(Balance.enemyRatio(5,'classic'),.55);
});
