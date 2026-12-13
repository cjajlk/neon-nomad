const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('./fixtures/game-environment.cjs');
const fn=(run,name)=>JSON.parse(run(`JSON.stringify(${name})`));
test('only Adventure level 6 has a deterministic optional shortcut on both boards',()=>{
 for(const mobile of [false,true]){
  const {run}=setup(mobile,1,{mode:'adventure'});
  run('level=6;board()');
  const g=fn(run,'moonGate');assert.ok(g.walk>=10&&g.flowerDistance<=10);
  assert.equal(run('playerOpen(moonGate.x,moonGate.y)'),false);
  assert.equal(run("pellets.has(moonGate.x+','+moonGate.y)"),false);
  run('level=6;board()');assert.deepEqual(fn(run,'moonGate'),g);
  for(const [mode,level] of [['classic',6],['adventure',5],['adventure',7]]){
   run(`runMode='${mode}';level=${level};board()`);assert.equal(run('moonGate'),null);
  }
 }
});
test('a flower opens the passage for Lumi, never for moths; pause cannot spend time',()=>{
 const {run,sandbox}=setup(true,1,{mode:'adventure'});
 run('level=6;board();collectReward(3)');
 assert.equal(run('moonMs'),5000);
 assert.equal(run('playerOpen(moonGate.x,moonGate.y)'),true);
 assert.equal(run('open(moonGate.x,moonGate.y)'),false);
 run('pause();step()');assert.equal(run('moonMs'),5000);
 run('start()');sandbox.blocked=true;run('step()');assert.equal(run('moonMs'),5000);
 sandbox.blocked=false;run('step()');assert.ok(run('moonMs')<5000);
});
test('closing passage cannot trap Lumi; a normal bond uses the open shortcut',()=>{
 const {run}=setup(true,1,{mode:'adventure'});
 run(`level=6;board();enemies=[];
 const direction=moonGate.axis==='h'?'right':'down';
 player={x:moonGate.a[0],y:moonGate.a[1],dir:direction,next:direction};moonMs=5000;dash();
 `);
 assert.equal(run("moonGate.axis==='h'?player.x>=moonGate.b[0]:player.y>=moonGate.b[1]"),true);
 run("player={x:moonGate.x,y:moonGate.y,dir:direction,next:direction};moonMs=1;step()");
 assert.equal(run('moonMs'),0);
 assert.equal(run('player.x===moonGate.b[0]&&player.y===moonGate.b[1]'),true);
});
