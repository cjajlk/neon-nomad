const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('./fixtures/game-environment.cjs');
const {LumiModeRecords}=require('../companion-powers.js');
const Balance=require('../game-balance.js');
const store=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))});
test('legacy records are not rewritten; Normal retains legacy Adventure, and new records are isolated',()=>{
 const data=new Map([['lumi-best','777'],['lumi-best-adventure-v1','811'],['lumi-mode-v1','adventure']]);
 const m=new LumiModeRecords(store(data));
 assert.equal(m.difficulty,'normal');assert.equal(m.best(),811);assert.equal(data.size,3);
 assert.equal(m.chooseDifficulty('invalid'),false);
 m.chooseDifficulty('easy');m.record('adventure',123);m.chooseDifficulty('hard');m.record('adventure',456);
 assert.equal(data.get('lumi-best'),'777');assert.equal(data.get('lumi-best-adventure-v1'),'811');
 const restored=new LumiModeRecords(store(data));assert.equal(restored.difficulty,'hard');
 assert.equal(restored.best(),456);assert.equal(restored.best('adventure','easy'),123);assert.equal(restored.best('adventure','normal'),811);
});
test('Easy softens the late curve, Hard differs only by hearts, Classic unchanged',()=>{
 for(let n=1;n<80;n++){
  assert.equal(Balance.stepMs(n,'adventure','hard'),Balance.stepMs(n,'adventure','normal'));
  assert.equal(Balance.enemyRatio(n,'adventure','hard'),Balance.enemyRatio(n,'adventure','normal'));
  assert.ok(Balance.stepMs(n,'adventure','easy')>=Balance.stepMs(n,'adventure','normal'));
  assert.ok(Balance.enemyRatio(n,'adventure','easy')<=Balance.enemyRatio(n,'adventure','normal'));
  assert.equal(Balance.stepMs(n,'classic','easy'),Balance.stepMs(n,'classic'));
  assert.equal(Balance.enemyRatio(n,'classic','easy'),Balance.enemyRatio(n,'classic'));
 }
 assert.equal(Balance.stepMs(16,'adventure','normal'),102.5);
 assert.equal(Balance.stepMs(16,'adventure','easy'),118.1);
 assert.equal(Balance.maxLives('adventure','hard'),3);
 assert.equal(Balance.maxLives('adventure','normal'),5);
 assert.equal(Balance.maxLives('adventure','easy'),5);
});
test('run is pinned to selected difficulty, recovery uses its cap, progress and rewards remain shared',()=>{
 const {run,storage}=setup(true,4,{mode:'adventure'});
 run("state='menu';LumiModes.chooseDifficulty('hard');start()");
 assert.equal(run('lives'),3);assert.equal(run('runDifficulty'),'hard');
 run("LumiModes.chooseDifficulty('easy');pause();start()");
 assert.equal(run('runDifficulty'),'hard');assert.equal(run('lives'),3);
 run("lives=2;pellets.clear();finishClearing()");
 assert.equal(run('lives'),3);assert.equal(run('level'),2);assert.equal(run('Progression.view().coins'),25);
 assert.equal(run('Progression.completeAdventure(1,25)'),0);
 assert.equal(Number(storage.get('lumi-best-adventure-hard-v1')),500);
 assert.equal(storage.get('lumi-best-adventure-v1'),undefined);
 run("state='menu';start()");
 assert.equal(run('runDifficulty'),'easy');assert.equal(run('level'),2);assert.equal(run('lives'),5);
});
