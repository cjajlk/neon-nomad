const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),$=s=>document.querySelector(s);
let map=[],terrainCache=null,levelLayout=null,mobileRun=false,runMode='classic',runDifficulty='normal',runCompanion=null,runBonus=null,dashFlash=0,enemyProgress=0,currentWorld=null,sceneTime=0,levelStartScore=0,levelStartCoins=0,lastLightsMs=0,moonGate=null,moonMs=0,moonAnnounced=false,constellation=null,forestCueShown=false;
const sceneFX=typeof LumiForestFX==='function'?new LumiForestFX():null,soundscape=typeof LumiSoundscape==='function'?new LumiSoundscape((...args)=>tone(...args)):null;
const T=30,dirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]},colors=['#ff90c2','#84caff','#bd9cff','#ffb579'];
let runCoins=0,dashCooldown=0,dashTrail=[],pellets,player,enemies,score=0,best=0,level=1,lives=3,state='menu',power=0,tick=0,last=0,acc=0,muted=true,audio,freeze=0;
try{best=+localStorage.getItem('lumi-best')||0}catch{}
function tone(f=440,d=.08,type='sine',volume=.055){if(muted)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,audio.currentTime);g.gain.setValueAtTime(Math.max(.001,Math.min(.08,volume)),audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+d);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+d)}catch{}}
function open(x,y){return map[y]?.[x]!==undefined&&map[y][x]!=='#'}
function playerOpen(x,y){
 return open(x,y)||(moonMs>0&&moonGate?.x===x&&moonGate.y===y);
}
function chooseMoonGate(){
 if(runMode!=='adventure'||level!==6)return null;
 const vectors=Object.values(dirs),code=(x,y)=>y*map[0].length+x;
 const distances=(sx,sy)=>{
  const width=map[0].length,d=new Int16Array(width*map.length).fill(-1),q=[code(sx,sy)];
  d[q[0]]=0;
  for(let i=0;i<q.length;i++){
   const k=q[i],x=k%width,y=(k/width)|0;
   for(const [dx,dy] of vectors){
    const nx=x+dx,ny=y+dy,n=code(nx,ny);
    if(open(nx,ny)&&d[n]<0){d[n]=d[k]+1;q.push(n)}
   }
  }
  return d;
 };
 const flowers=[...pellets].filter(([,v])=>v===3).map(([k])=>k.split(',').map(Number));
 if(!flowers.length)return null;
 const flowerDistances=flowers.map(([x,y])=>distances(x,y)),start=distances(player.x,player.y);
 let best=null,score=-Infinity;
 for(let y=1;y<map.length-1;y++)for(let x=1;x<map[y].length-1;x++){
  if(open(x,y))continue;
  const h=open(x-1,y)&&open(x+1,y)&&!open(x,y-1)&&!open(x,y+1);
  const v=open(x,y-1)&&open(x,y+1)&&!open(x-1,y)&&!open(x+1,y);
  if(!h&&!v)continue;
  const a=[x-(h?1:0),y-(v?1:0)],b=[x+(h?1:0),y+(v?1:0)],ka=code(...a),kb=code(...b);
  if(Math.min(start[ka],start[kb])<4)continue;
  const walk=distances(...a)[kb];
  if(walk<10)continue;
  const nearest=flowerDistances.map(d=>Math.min(d[ka],d[kb]));
  const flowerDistance=Math.min(...nearest);
  if(flowerDistance>10||flowerDistance<1)continue;
  const value=walk-2.5*flowerDistance;
  if(value>score){best={x,y,axis:h?'h':'v',a,b,walk,flowerDistance,flower:flowers[nearest.indexOf(flowerDistance)]};score=value}
 }
 return best;
}
function openMoonGate(){
 if(!moonGate)return;
 moonMs=5000;
 toast('Passage de lune ouvert · 5 secondes');
 tone(784,.18,'sine',.029);
 tone(1174.66,.25,'sine',.015);
}
function drawMoonGate(){
 if(!moonGate)return;
 const {x,y,axis}=moonGate,ready=moonMs>0||(player.x===x&&player.y===y);
 const cx=x*T+15,cy=y*T+15;
 ctx.save();ctx.translate(cx,cy);if(axis==='v')ctx.rotate(Math.PI/2);
 ctx.fillStyle=ready?'#263f62':'#192e44';ctx.fillRect(-15,-10,30,20);
 ctx.strokeStyle=ready?'#d8fbff':'#8fa6c3';ctx.lineWidth=ready?2:1.3;
 ctx.beginPath();ctx.moveTo(-14,-10);ctx.lineTo(14,-10);ctx.moveTo(-14,10);ctx.lineTo(14,10);ctx.stroke();
 if(ready){
  ctx.fillStyle='#ceeaff';ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(0,-4);ctx.lineTo(6,0);ctx.lineTo(0,4);ctx.closePath();ctx.fill();
 }else{
  ctx.strokeStyle='#bdcef3';ctx.beginPath();ctx.arc(0,0,5,-1.15,1.15,true);ctx.stroke();
  ctx.strokeStyle='#8fa6c3';ctx.beginPath();ctx.moveTo(-9,-7);ctx.lineTo(-9,7);ctx.moveTo(9,-7);ctx.lineTo(9,7);ctx.stroke();
 }
 ctx.restore();
}
function armForestMoth(){
 if(runMode==='adventure'&&level===11&&enemies.length)enemies[0].ambush={phase:'patrol',cooldown:2200,direction:null,wait:0,left:0};
}
function tickForestMoth(e){
 const a=e?.ambush;if(!a)return false;
 const dt=LumiBalance.stepMs(level,runMode,runDifficulty);
 if(power>0){
  a.phase='patrol';a.cooldown=Math.max(a.cooldown,1800);a.wait=0;a.left=0;
  return false;
 }
 if(a.phase==='warning'){
  a.wait-=dt;
  if(a.wait<=0)a.phase='dash';
  return true; // Stay still for the entire announced beat.
 }
 if(a.phase==='dash'){
  const [dx,dy]=dirs[a.direction];
  if(a.left>0&&open(e.x+dx,e.y+dy)){e.x+=dx;e.y+=dy;e.dir=a.direction;a.left--}
  else a.left=0;
  if(!a.left){a.phase='patrol';a.cooldown=3200}
  return true;
 }
 a.cooldown=Math.max(0,a.cooldown-dt);
 const playerDistance=Math.abs(e.x-player.x)+Math.abs(e.y-player.y);
 if(a.cooldown>0||playerDistance<3||playerDistance>11)return false;
 const exits=Object.entries(dirs).filter(([, [dx,dy]])=>open(e.x+dx,e.y+dy));
 if(exits.length<3)return false;
 const choices=exits.map(([direction,[dx,dy]])=>{
  let reach=1;while(reach<3&&open(e.x+dx*(reach+1),e.y+dy*(reach+1)))reach++;
  return {direction,reach,distance:Math.abs(e.x+dx*reach-player.x)+Math.abs(e.y+dy*reach-player.y)};
 }).filter(c=>c.reach>=2&&c.distance<playerDistance).sort((a,b)=>a.distance-b.distance||b.reach-a.reach);
 if(!choices.length)return false;
 a.phase='warning';a.wait=850;a.left=choices[0].reach;a.direction=choices[0].direction;
 tone(392,.18,'triangle',.023);
 return true;
}
function drawForestMoth(e){
 const a=e.ambush;if(!a)return;
 const x=e.x*T+15,y=e.y*T+15;
 ctx.save();ctx.strokeStyle=a.phase==='warning'?'#ffcd84':'#ffb086';ctx.lineWidth=a.phase==='warning'?2.4:1.5;
 ctx.beginPath();ctx.moveTo(x,y-15);ctx.lineTo(x+14,y);ctx.lineTo(x,y+15);ctx.lineTo(x-14,y);ctx.closePath();ctx.stroke();
 if(a.phase==='warning'){
  const [dx,dy]=dirs[a.direction];
  for(let i=1;i<=a.left;i++){
   ctx.beginPath();ctx.arc(x+dx*T*i,y+dy*T*i,3+1/i,0,Math.PI*2);ctx.stroke();
  }
 }
 ctx.restore();
}
function chooseConstellation(){
 if(runMode!=='adventure'||level!==16)return null;
 const normal=new Set([...pellets].filter(([key,value])=>{if(value!==1)return false;const [x,y]=key.split(',').map(Number);return enemies.every(e=>Math.abs(e.x-x)+Math.abs(e.y-y)>2)}).map(([key])=>key));
 const coords=k=>k.split(',').map(Number),vectors=Object.values(dirs);
 const start=player.x+','+player.y, queue=[start],dist=new Map([[start,0]]);
 for(let i=0;i<queue.length;i++){
  const [x,y]=coords(queue[i]);
  for(const [dx,dy] of vectors){
   const nx=x+dx,ny=y+dy,k=nx+','+ny;
   if(open(nx,ny)&&!dist.has(k)){dist.set(k,dist.get(queue[i])+1);queue.push(k)}
  }
 }
 let best=null, merit=-Infinity;
 function explore(route,previousDir,turns){
  if(route.length===4){
   const first=dist.get(route[0]),tail=dist.get(route[3]);
   if(tail<first)return;
   const value=turns*4-Math.abs(first-6)-Math.max(0,tail-13);
   if(value>merit){best=route.slice();merit=value}
   return;
  }
  const [x,y]=coords(route.at(-1));
  vectors.forEach(([dx,dy],i)=>{
   const key=(x+dx)+','+(y+dy);
   if(normal.has(key)&&!route.includes(key))explore([...route,key],i,turns+(previousDir!==null&&i!==previousDir?1:0));
  });
 }
 for(const key of queue)if(normal.has(key)&&dist.get(key)>=3&&dist.get(key)<=14)explore([key],null,0);
 return best?{keys:best,next:0,status:'ready'}:null;
}
function gatherConstellation(){
 if(constellation?.status!=='ready')return;
 const key=player.x+','+player.y,i=constellation.keys.indexOf(key);
 if(i<0||i<constellation.next)return;
 if(i!==constellation.next){
  constellation.status='missed';
  return;
 }
 constellation.next++;
 if(constellation.next===constellation.keys.length){
  constellation.status='complete';
  score+=120; // Score only; neither currency ledger is touched.
  toast('Constellation complète · +120 points');
  tone(880,.17,'sine',.032);tone(1318.51,.3,'sine',.018);
 }
}
function drawConstellation(){
 if(constellation?.status!=='ready')return;
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 11px system-ui';ctx.lineWidth=1.1;
 for(let i=constellation.next;i<constellation.keys.length;i++){
  const [x,y]=constellation.keys[i].split(',').map(Number),px=x*T+15,py=y*T+15;
  ctx.strokeStyle=i===constellation.next?'#fff1a4':'#c3a45e';
  ctx.beginPath();ctx.arc(px,py,11,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#293125';ctx.fillRect(px+3,py-13,12,12);
  ctx.fillStyle='#fff0b0';ctx.fillText(String(i+1),px+9,py-7);
 }
 ctx.restore();
}
function forestEntryCue(){
 if(forestCueShown)return;
 forestCueShown=true;
 if(level===11&&runMode==='adventure')toast('Papillon embusqué · repère la ligne avant sa charge');
 if(constellation)toast('Constellation · suis les 4 lueurs numérotées pour un bonus de score');
}
function orientationBlocked(){return globalThis.LumiMobileSession?.isBlocked()||false}
function gameDialogOpen(){return document.querySelector('dialog[open]')?.open===true}
function spawn(){player={...(levelLayout?.player||{x:10,y:17}),dir:'left',next:'left'};enemies=(levelLayout?.enemies||[{x:9,y:9},{x:10,y:9},{x:11,y:9},{x:10,y:10}]).map((e,i)=>({...e,dir:'up',color:colors[i]}));power=0;moonMs=0;freeze=0;enemyProgress=0;dashCooldown=0;dashFlash=0;runBonus?.clearTransient();armForestMoth()}
function board(){currentWorld=typeof LumiForestWorlds==='function'?LumiForestWorlds.forLevel(level):null;if(document.body?.dataset)document.body.dataset.world=currentWorld?.id||'emerald';sceneFX?.clear();lastLightsMs=0;levelStartScore=score;levelStartCoins=runCoins;const classic=forest(level),normalCount=classic.join('').split('').filter(c=>c==='.').length-1;levelLayout=mobileRun?LumiLevelOneMobile.create({level,normalCount}):null;map=levelLayout?.map||classic;terrainCache=null;canvas.width=map[0].length*T;canvas.height=map.length*T;if(canvas.dataset)canvas.dataset.format=levelLayout?(level===1?'v3-level-one':'v3-mobile'):'classic';pellets=new Map();if(levelLayout)for(const p of levelLayout.collectibles)pellets.set(`${p.x},${p.y}`,p.value);else{map.forEach((r,y)=>[...r].forEach((c,x)=>{if(c!=='#')pellets.set(`${x},${y}`,c==='o'?3:1)}));pellets.delete('10,17')}spawn();moonGate=chooseMoonGate();moonAnnounced=false;constellation=chooseConstellation();forestCueShown=false;runBonus?.beginClearing();if(typeof window!=='undefined')window.dispatchEvent(new Event('lumi-board-resize'))}
function hud(){ $('#score').textContent=String(score).padStart(5,'0');$('#best').textContent=String(best).padStart(5,'0');$('#level').textContent=String(level).padStart(2,'0');$('#lives').textContent=runMode==='adventure'?'♥ '+lives+'/'+LumiBalance.maxLives(runMode,runDifficulty):'● '.repeat(lives).trim();}
function record(){if(score>best){best=score;if(globalThis.LumiModes)LumiModes.record(runMode,best,runDifficulty);else try{localStorage.setItem(runMode==='adventure'?'lumi-best-adventure-v1':'lumi-best',best)}catch{}}hud()}
function overlay(title,sub,button){$('#clearing-results').hidden=true;if($('#overlay').dataset)$('#overlay').dataset.kind='generic';$('#overlay').hidden=false;$('#overlay h2').innerHTML=title;$('#overlay p').textContent=sub;$('#start').innerHTML=button+' <span>↗</span>';$('.mini').textContent=state==='over'?'FIN DU VOYAGE':'LA FORÊT T’ATTEND';$('#overlay>small').textContent=state==='paused'?'ESPACE POUR REPRENDRE':state==='cleared'?'ESPACE POUR CONTINUER':'ESPACE POUR REJOUER'}
function start(){if(state==='playing'||gameDialogOpen()||orientationBlocked()&&state!=='menu')return;globalThis.CJGameIntegration?.suspend();if(state==='paused'||state==='cleared'){state='playing';last=0;acc=0}else{runCoins=0;score=0;runMode=globalThis.LumiModes?.choice||'classic';level=runMode==='adventure'?Progression.adventure().reached:1;runDifficulty=LumiBalance.difficulty(runMode==='adventure'?globalThis.LumiModes?.difficulty:'normal');lives=LumiBalance.maxLives(runMode,runDifficulty);runCompanion=Progression.companion();runBonus=typeof LumiCompanionBonus==='function'?new LumiCompanionBonus(runMode,runCompanion.id):null;if(globalThis.LumiModes)best=LumiModes.best(runMode,runDifficulty);mobileRun=globalThis.LumiMobileSession?.isMobile()||false;board();globalThis.LumiJourney?.reach(runMode,level);sceneTime=0;state='playing';last=0;acc=0;tick=0}$('#overlay').hidden=true;$('#pause').textContent='Ⅱ';hud();renderWallet();bonusHud();$('#dash').disabled=false;$('#dash-status').textContent='PRÊT';$('#overlay-menu').textContent='RETOUR AU MENU';if(moonGate&&!moonAnnounced){moonAnnounced=true;toast('Jardin lunaire · une fleur ouvre le passage de lune')}forestEntryCue();tone(660,.15)}
function pause(){if(orientationBlocked())return;globalThis.CJGameIntegration?.suspend();if(state==='playing'){state='paused';overlay('PETITE<br>ESCALE.','La lumière t’attend. Reprends quand tu veux.','REPRENDRE');$('#pause').textContent='▶'}else if(state==='paused'||state==='cleared')start()}
function move(d){if(state!=='playing'||orientationBlocked()||gameDialogOpen())return;player.next=d}
function collision(){if(runBonus?.invulnerable&&power===0)return false;for(const e of enemies){if(e.x===player.x&&e.y===player.y){if(power>0){score+=75;e.x=levelLayout?.home.x??10;e.y=levelLayout?.home.y??9;tone(880,.16);record()}else if(runBonus?.absorb()){sceneFX?.burst(player.x*T+15,player.y*T+15,'#ffe4a0',22);toast('Étoile gardienne · collision absorbée !');bonusHud();tone(1040,.25,'triangle');return true}else{lives--;tone(120,.35,'sawtooth');hud();if(!lives){state='over';record();overlay(runMode==='adventure'?'L’AVENTURE<br>CONTINUE.':'BEAU<br>VOYAGE.',runMode==='adventure'?'Niveau '+level+' conservé · Repars avec '+LumiBalance.maxLives(runMode,runDifficulty)+' vies. Score de tentative : '+score+'. Tes Éclats sont sauvegardés.':'Score : '+score+' · +'+runCoins+' Éclats gagnés',runMode==='adventure'?'REPRENDRE NIVEAU '+level:'REJOUER')}else{spawn();runBonus?.lifeLost();if(runMode==='adventure'&&runBonus)runBonus.invulnerable=Math.max(runBonus.invulnerable,10);bonusHud();freeze=8;$('#message').textContent='UN PAPILLON T’A SURPRIS. REPRENDS LE SENTIER.'}return true}}}return false}
function step(){if(state!=='playing'||orientationBlocked()||gameDialogOpen())return;if(freeze>0){freeze--;return}tick++;if(moonGate&&moonMs>0)moonMs=Math.max(0,moonMs-LumiBalance.stepMs(level,runMode,runDifficulty));lastLightsMs=pellets.size<=3?Math.min(8000,lastLightsMs+LumiBalance.stepMs(level,runMode,runDifficulty)):0;runBonus?.tick();if(dashFlash>0)dashFlash--;if(dashCooldown>0)dashCooldown--;$('#dash-status').textContent=dashCooldown?Math.ceil(dashCooldown*LumiBalance.stepMs(level,runMode,runDifficulty)/1000)+'s':'PRÊT';$('#dash').disabled=dashCooldown>0;if(power>0)power--;const n=dirs[player.next];if(playerOpen(player.x+n[0],player.y+n[1]))player.dir=player.next;const d=dirs[player.dir];if(playerOpen(player.x+d[0],player.y+d[1])){player.x+=d[0];player.y+=d[1]}const key=`${player.x},${player.y}`,p=pellets.get(key);if(p){pellets.delete(key);collectReward(p);score+=p===3?50:10;if(p===3){power=runBonus?.flowerDuration()??60;if(runBonus?.id==='nyx'&&!moonGate)toast('Voile lunaire · les papillons ralentissent');tone(520,.25,'triangle')}else if(tick%2===0)tone(260+tick%4*50,.04);record();if(pellets.size===0){finishClearing();return}}if(collision())return;
const enemyInterval=LumiBalance.enemyInterval(level,power>0,runMode,runDifficulty),adjustedInterval=runBonus?.enemyInterval(enemyInterval)??enemyInterval;let enemiesMove;if(level<=3)enemiesMove=tick%adjustedInterval===0;else{enemyProgress+=1/adjustedInterval;enemiesMove=enemyProgress+1e-9>=1;if(enemiesMove)enemyProgress=Math.max(0,enemyProgress-1)}const specialist=enemies.find(e=>e.ambush),busy=tickForestMoth(specialist);
if(busy&&collision())return;
if(enemiesMove){for(const e of enemies){if(e===specialist&&busy)continue;let opts=Object.keys(dirs).filter(k=>open(e.x+dirs[k][0],e.y+dirs[k][1]));const reverse=Object.keys(dirs).find(k=>dirs[k][0]===-dirs[e.dir][0]&&dirs[k][1]===-dirs[e.dir][1]);if(opts.length>1)opts=opts.filter(k=>k!==reverse);opts.sort((a,b)=>{const dist=k=>Math.abs(e.x+dirs[k][0]-player.x)+Math.abs(e.y+dirs[k][1]-player.y);return power?dist(b)-dist(a):dist(a)-dist(b)});e.dir=opts[Math.random()<.28?Math.floor(Math.random()*opts.length):0];e.x+=dirs[e.dir][0];e.y+=dirs[e.dir][1]}if(collision())return}
runBonus?.updatePath(map,player,pellets);bonusHud();
$('#message').textContent=power>0?'✦ LANTERNE ALLUMÉE · LES PAPILLONS S’ÉLOIGNENT':`${pellets.size} LUCIOLES À GUIDER · ESPACE : BOND`;
if(pellets.size===0)finishClearing();}
function round(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function polygon(points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
const characterImages=new Map();
function characterSprite(){if(typeof Image==='undefined')return null;const c=runCompanion||Progression.companion();if(!characterImages.has(c.id)){const img=new Image();img.src=c.art;characterImages.set(c.id,img)}const img=characterImages.get(c.id);return img.complete&&img.naturalWidth?img:null}
function fox(x,y,size=1,flip=false,t=0){const sprite=characterSprite();if(sprite){ctx.save();ctx.translate(x,y+Math.sin(t/100)*.7);ctx.scale(flip?-1:1,1);ctx.drawImage(sprite,-21*size,-24*size,42*size,42*size);ctx.restore();return;}ctx.save();ctx.translate(x,y);ctx.scale(flip?-size:size,size);const palette=runCompanion||Progression.companion();ctx.translate(0,Math.sin(t/100)*.7);polygon([[-5,4],[-16,1],[-18,-8],[-11,-4],[0,0]],palette.body);polygon([[-18,-8],[-11,-4],[-15,-1]],'#fff1cf');ctx.fillStyle=palette.body;round(-7,-1,16,13,6);ctx.fill();polygon([[-7,-3],[-8,-16],[-1,-10],[6,-10],[12,-16],[12,-3],[4,6]],palette.head);polygon([[-6,-12],[-5,-6],[-2,-9]],'#b15f77');polygon([[10,-12],[9,-6],[6,-9]],'#b15f77');polygon([[-6,-2],[3,1],[11,-2],[4,6]],'#fff1cf');ctx.fillStyle='#253530';ctx.fillRect(-2,-6,2,3);ctx.fillRect(7,-6,2,3);polygon([[2,1],[6,1],[4,4]],'#253530');ctx.fillStyle=palette.scarf;ctx.fillRect(-3,6,9,3);ctx.restore()}
const reducedMotion=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function drawFirefly(x,y,t,seed){const bob=Math.sin(t/400+seed)*.7,pulse=.65+Math.sin(t/550+seed)*.15,wing=2.7+Math.sin(t/65+seed)*.6;ctx.save();ctx.translate(x,y+bob);ctx.fillStyle=`rgba(187,255,111,${pulse*.1})`;ctx.beginPath();ctx.arc(0,2,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#c7f2e785';ctx.beginPath();ctx.ellipse(-3,-1,wing,1.65,-.65,0,Math.PI*2);ctx.ellipse(3,-1,wing,1.65,.65,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#b5dbc9';ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(-.5,-3);ctx.lineTo(-2,-5);ctx.moveTo(.5,-3);ctx.lineTo(2,-5);ctx.stroke();ctx.fillStyle='#557762';ctx.beginPath();ctx.ellipse(0,-1,1.5,3,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d6ff86';ctx.beginPath();ctx.ellipse(0,3,2,2.8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffd8';ctx.beginPath();ctx.ellipse(-.4,2.5,.8,1.2,0,0,Math.PI*2);ctx.fill();ctx.restore()}
function drawMoth(x,y,t,seed,color){const flap=.88+Math.sin(t/115+seed)*.12;ctx.save();ctx.translate(x,y);ctx.fillStyle=color;for(const side of [-1,1]){ctx.save();ctx.scale(side*flap,1);ctx.beginPath();ctx.moveTo(1,-4);ctx.bezierCurveTo(6,-10,11,-12,12,-8);ctx.bezierCurveTo(13,-4,9,0,4,2);ctx.bezierCurveTo(12,1,11,8,7,9);ctx.bezierCurveTo(4,10,2,5,1,2);ctx.closePath();ctx.fill();ctx.fillStyle='#ffffff35';ctx.beginPath();ctx.ellipse(7,-5,2,3,.6,0,Math.PI*2);ctx.fill();ctx.fillStyle=color;ctx.restore()}ctx.fillStyle='#e4dbb8';ctx.beginPath();ctx.ellipse(0,0,2,7,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e4dbb8';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-1,-5);ctx.quadraticCurveTo(-7,-11,-5,-12);ctx.moveTo(1,-5);ctx.quadraticCurveTo(7,-11,5,-12);ctx.stroke();ctx.fillStyle='#334238';ctx.fillRect(-1,-4,2,2);ctx.restore()}
function paintTerrain(c){
 const world=currentWorld||{floor:['#223b38','#192e2b','#122627'],hedge:['#527d51','#3b623e','#2a4a33'],stone:['#52686b','#3b5359','#30484b'],leaf:'#84aa5c',accent:'#dcfa8e',motif:'fern'};
 const box=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()};
 const oval=(x,y,rx,ry,color,a=0)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,a,0,Math.PI*2);c.fill()};
 const floor=c.createLinearGradient(0,0,canvas.width,canvas.height);floor.addColorStop(0,world.floor[0]);floor.addColorStop(.55,world.floor[1]);floor.addColorStop(1,world.floor[2]);c.fillStyle=floor;c.fillRect(0,0,canvas.width,canvas.height);
 // Deterministic ground detail: all decorations remain outside the movement rules.
 map.forEach((row,y)=>[...row].forEach((cell,x)=>{const px=x*T,py=y*T,s=(x*71+y*43)%17;if(cell!=='#'){
  oval(px+9,py+12,5,3,'#43534530',-.3);oval(px+21,py+22,4,2.5,'#72806a16',.4);
  if(s%3===0){c.strokeStyle='#9ba08620';c.lineWidth=.7;c.beginPath();c.moveTo(px+6,py+13);c.lineTo(px+11,py+12);c.stroke()}
  if(map[y-1]?.[x]==='#'){box(px,py,30,5,0,'#07171955');c.strokeStyle='#76926c38';c.beginPath();c.moveTo(px+3,py+3);c.lineTo(px+7,py+6);c.moveTo(px+21,py+2);c.lineTo(px+24,py+5);c.stroke()}
  if(map[y]?.[x-1]==='#')box(px,py,4,30,0,'#081b1b35');
 }}));
 // Cast shadows first, then build a stone base and a raised leafy canopy.
 map.forEach((row,y)=>[...row].forEach((cell,x)=>{if(cell==='#')box(x*T+3,y*T+5,29,29,7,'#0618198c')}));
 map.forEach((row,y)=>[...row].forEach((cell,x)=>{if(cell!=='#')return;const px=x*T,py=y*T,s=(x*71+y*43)%17,border=x===0||y===0||x===map[0].length-1||y===map.length-1;
  box(px+.6,py+2,29,29,6,border?'#273c40':'#1c382d');
  const top=c.createLinearGradient(px,py,px+15,py+27);top.addColorStop(0,border?world.stone[0]:world.hedge[0]);top.addColorStop(.45,border?world.stone[1]:world.hedge[1]);top.addColorStop(1,border?world.stone[2]:world.hedge[2]);box(px+.5,py-.3,29,25.5,6,top);
  if(border){c.strokeStyle='#a2b6a32b';c.lineWidth=1;c.beginPath();c.moveTo(px+6,py+3);c.lineTo(px+22,py+3);c.stroke();if(s%3===0){c.strokeStyle='#20383d77';c.beginPath();c.moveTo(px+18,py+6);c.lineTo(px+14,py+12);c.lineTo(px+17,py+17);c.stroke()}}
  else{oval(px+9,py+9,8,5,world.leaf+'55',-.35);oval(px+21,py+14,7,5,world.hedge[2]+'77',.3);oval(px+17,py+5,6,3,world.leaf+'40',-.4);c.strokeStyle='#a3bd7536';c.lineWidth=.9;c.beginPath();c.moveTo(px+5,py+7);c.lineTo(px+12,py+5);c.moveTo(px+16,py+13);c.lineTo(px+21,py+10);c.stroke();
   if(s===2||s===11){oval(px+9,py+17,2.2,1.5,'#dcc4ba88');oval(px+12,py+16,1.7,1.4,'#d6a4bd77');oval(px+10,py+15,1.3,1.3,'#eee0a888')}
  }
  if(!border&&(s===3||s===12)&&typeof LumiForestArt!=='undefined')LumiForestArt.detail(c,px+15,py+10,world,s);
  if(map[y-1]?.[x]==='#')box(px+2,py-1,26,3,0,border?world.stone[1]:world.hedge[1]);
  if(map[y]?.[x+1]==='#')box(px+27,py+3,3,21,0,border?world.stone[2]:world.hedge[2]);
 }));
 const light=levelLayout?c.createRadialGradient(canvas.width/2,canvas.height*.45,100,canvas.width/2,canvas.height/2,Math.hypot(canvas.width,canvas.height)/2):c.createRadialGradient(315,310,100,315,345,460);light.addColorStop(0,'#a5d7bd06');light.addColorStop(1,'#03171975');c.fillStyle=light;c.fillRect(0,0,canvas.width,canvas.height);if(typeof LumiForestArt!=='undefined')LumiForestArt.lighting(c,canvas.width,canvas.height,world);
}
function drawTerrain(){if(!terrainCache&&typeof document.createElement==='function'){terrainCache=document.createElement('canvas');terrainCache.width=canvas.width;terrainCache.height=canvas.height;paintTerrain(terrainCache.getContext('2d'))}if(terrainCache)ctx.drawImage(terrainCache,0,0);else paintTerrain(ctx)}
function draw(t){ctx.clearRect(0,0,canvas.width,canvas.height);drawTerrain();drawMoonGate();
const motion=reducedMotion?0:sceneTime;
for(const [key,p] of pellets){const [x,y]=key.split(',').map(Number),px=x*T+15,py=y*T+15;if(p===3){ctx.fillStyle='#ffa9d1';ctx.shadowColor='#ffa9d1';ctx.shadowBlur=14;ctx.beginPath();for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.moveTo(px+Math.cos(a)*5,py+Math.sin(a)*5);ctx.arc(px+Math.cos(a)*5,py+Math.sin(a)*5,3,0,Math.PI*2)}ctx.fill();ctx.shadowBlur=0}else drawFirefly(px,py,motion,x*7+y*11)}
drawLastLights();drawConstellation();drawBonusPath();
enemies.forEach((e,i)=>{drawMoth(e.x*T+15,e.y*T+15,motion,i,power?'#77978c':e.color);drawForestMoth(e)});
if(dashFlash>0){ctx.fillStyle='#8ff1d544';dashTrail.forEach(p=>{ctx.beginPath();ctx.arc(p.x*T+15,p.y*T+15,8,0,Math.PI*2);ctx.fill()})}if(power){ctx.strokeStyle='#dcfa8e77';ctx.lineWidth=2;ctx.beginPath();ctx.arc(player.x*T+15,player.y*T+15,18+Math.sin(sceneTime/200)*2,0,Math.PI*2);ctx.stroke()}fox(player.x*T+15,player.y*T+15,1,player.dir==='left',reducedMotion?0:sceneTime);drawBonusAura();sceneFX?.draw(ctx)}

function loop(t){const blocked=orientationBlocked();globalThis.LumiTouchControls?.tick(t);globalThis.CJGameIntegration?.tick(t,'lumi');if(!last)last=t;const dt=Math.min(t-last,250);last=t;const visible=typeof currentView!=='undefined'&&currentView==='game'&&!blocked&&!document.hidden;if(sceneFX)sceneFX.reduced=reducedMotion;if(visible&&(state==='playing'||state==='cleared')){sceneTime+=dt;sceneFX?.tick(dt)}if(currentWorld)soundscape?.tick(dt,visible&&state==='playing',muted,currentWorld);if(state==='playing'&&!blocked){acc+=dt;const speed=LumiBalance.stepMs(level,runMode,runDifficulty);while(acc>=speed&&state==='playing'){acc-=speed;step()}}else acc=0;if(typeof currentView!=='undefined'&&currentView==='game')draw(t);requestAnimationFrame(loop)}
$('#start').onclick=start;$('#pause').onclick=pause;$('#restart').onclick=()=>{if(state==='playing')pause();state='confirm';overlay('NOUVEAU<br>DÉPART ?',runMode==='adventure'?'Cette clairière repartira avec '+LumiBalance.maxLives(runMode,runDifficulty)+' vies et un score à zéro. Tes niveaux et tes Éclats restent sauvegardés.':'Ton score actuel sera remis à zéro.','RECOMMENCER')};$('#sound').onclick=()=>{muted=!muted;$('#sound').textContent=muted?'SON OFF':'SON ON';$('#sound').setAttribute('aria-label',muted?'Activer le son':'Couper le son');tone(550,.12)};
document.addEventListener('keydown',e=>{if(currentView!=='game'||orientationBlocked()||gameDialogOpen())return;if(e.key===' '&&e.target.closest('button'))return;const k=e.key.toLowerCase(),d={arrowup:'up',w:'up',z:'up',arrowdown:'down',s:'down',arrowleft:'left',a:'left',q:'left',arrowright:'right',d:'right'}[k];if(d){e.preventDefault();move(d)}if(k===' '){e.preventDefault();state==='playing'?dash():start()}if(k==='p')pause();if(k==='escape')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause()});board();hud();requestAnimationFrame(loop);


function dash(){
 if(state!=='playing'||orientationBlocked()||gameDialogOpen()||dashCooldown)return;
 const next=dirs[player.next];
 const dir=playerOpen(player.x+next[0],player.y+next[1])?player.next:player.dir;
 const v=dirs[dir];
 if(!playerOpen(player.x+v[0],player.y+v[1]))return;
 player.dir=dir;
 const originalLives=lives, path=[];
 const vesper=runBonus?.id==='vesper';
 if(vesper)runBonus.dashRecharge(true);
 Progression.event('dashes');
 for(let i=0;i<3;i++){
  if(!playerOpen(player.x+v[0],player.y+v[1]))break;
  path.push({x:player.x,y:player.y});
  player.x+=v[0];player.y+=v[1];
  const k=player.x+','+player.y,p=pellets.get(k);
  if(p){
   pellets.delete(k);collectReward(p);score+=p===3?50:10;
   if(p===3)power=runBonus?.flowerDuration()??60;
   if(!pellets.size){finishClearing();return}
  }
  if(collision())break;
 }
 record();
 if(state!=='playing'||lives!==originalLives)return;
 dashTrail=path;dashFlash=6;
 sceneFX?.dash([...path,player],LumiCompanionBonus.descriptions[runBonus?.id]?.color||currentWorld?.accent||'#8ff1d5');
 dashCooldown=vesper?28:(runBonus?.dashRecharge(true,[...pellets.values()].filter(v=>v===1).length)??28);
 runBonus?.updatePath(map,player,pellets);bonusHud();tone(740,.18,'triangle');
}
$('#dash').onclick=dash;
function forest(seed){let s=seed*7919+43;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};const g=Array.from({length:23},()=>Array(21).fill('#')),stack=[[1,1]];g[1][1]='.';while(stack.length){const [x,y]=stack[stack.length-1],opts=[[2,0],[-2,0],[0,2],[0,-2]].filter(([dx,dy])=>x+dx>0&&x+dx<20&&y+dy>0&&y+dy<22&&g[y+dy][x+dx]==='#');if(!opts.length){stack.pop();continue}const [dx,dy]=opts[Math.floor(rnd()*opts.length)];g[y+dy/2][x+dx/2]='.';g[y+dy][x+dx]='.';stack.push([x+dx,y+dy])}for(let y=1;y<22;y++)for(let x=1;x<20;x++){if(g[y][x]==='#'&&rnd()<.18&&((g[y][x-1]==='.'&&g[y][x+1]==='.')||(g[y-1][x]==='.'&&g[y+1][x]==='.')))g[y][x]='.'}for(let y=9;y<=11;y++)for(let x=9;x<=11;x++)g[y][x]='.';g[17][10]='.';for(const [x,y] of [[1,1],[19,1],[1,21],[19,21]])g[y][x]='o';return g.map(r=>r.join(''))}

if(typeof window!=='undefined')window.addEventListener('lumi-orientation-gate',()=>{last=0;acc=0});

function drawLastLights(){
 if(!pellets.size||pellets.size>3||lastLightsMs<8000)return;
 ctx.save();ctx.lineWidth=1.6;
 for(const [key,p] of pellets){
  const [x,y]=key.split(',').map(Number);
  ctx.strokeStyle=p===3?'#ffd3eaaa':'#f3ffb0aa';
  ctx.beginPath();ctx.arc(x*T+15,y*T+15,10,0,Math.PI*2);ctx.stroke();
 }
 ctx.restore();
}
function collectReward(p){lastLightsMs=0;sceneFX?.burst(player.x*T+15,player.y*T+15,p===3?'#ffc1e2':currentWorld?.accent||'#dcfa8e',p===3?12:4);if(p===3){Progression.event('flowers');openMoonGate()}else{runCoins+=Progression.event('fireflies');gatherConstellation()}renderWallet()}

function bonusHud(){
 const worldLabel=$('#world-hud');if(worldLabel)worldLabel.textContent=currentWorld?['ÉMERAUDE','LUNAIRE','VIOLET','DORÉE'][currentWorld.index]:'LA FORÊT';
 const status=runBonus?.status()||'Sans pouvoir',label=$('#bonus-status'),wallet=$('#run-wallet');if(label)label.textContent=status;
 if(wallet){if(wallet.dataset)wallet.dataset.bonus=(currentWorld?currentWorld.name+' · ':'')+status;wallet.title=(runMode==='adventure'?'Aventure':'Classique')+' · '+(runCompanion?.name||'Lumi')+' · '+status}
}
function drawBonusPath(){if(!runBonus?.path.length)return;ctx.save();ctx.strokeStyle='#dcff9bbf';ctx.shadowColor='#d7ff91';ctx.shadowBlur=6;ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();runBonus.path.forEach(([x,y],i)=>{if(i)ctx.lineTo(x*T+15,y*T+15);else ctx.moveTo(x*T+15,y*T+15)});ctx.stroke();ctx.restore()}
function drawBonusAura(){
 if(!runBonus?.id)return;const shield=runBonus.id==='astre'&&!runBonus.shieldUsed;if(!shield&&!runBonus.effect&&!runBonus.invulnerable)return;
 ctx.save();ctx.strokeStyle=runBonus.id==='astre'?'#ffe4a0bb':(LumiCompanionBonus.descriptions[runBonus.id]?.color||'#a9ffe1')+'bb';ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=runBonus.effect?10:3;ctx.lineWidth=runBonus.effect?2:1;
 ctx.beginPath();ctx.arc(player.x*T+15,player.y*T+15,runBonus.effect?19+(14-runBonus.effect)*1.2:18,0,Math.PI*2);ctx.stroke();ctx.restore();
}

function finishClearing(){
 if(state!=='playing'||pellets.size!==0)return;
 const completed=level,zone=currentWorld,firstBonus=LumiBalance.clearingBonus(completed),clearingBonus=runMode==='adventure'?Progression.completeAdventure(completed,firstBonus):Progression.bonus(firstBonus);runCoins+=clearingBonus;score+=500;const oldLives=lives;if(runMode==='adventure')lives=Math.min(LumiBalance.maxLives(runMode,runDifficulty),lives+1);const lifeGained=lives-oldLives;
 const gained=runCoins-levelStartCoins,points=score-levelStartScore;globalThis.LumiJourney?.complete(runMode,completed);record();
 level++;board();freeze=10;state='cleared';last=0;acc=0;globalThis.CJGameIntegration?.suspend();globalThis.LumiTouchControls?.reset();renderWallet();bonusHud();
 overlay('CLAIRIÈRE '+completed+'<br>ILLUMINÉE.',(currentWorld?.name||'La forêt')+' · Prochaine clairière : '+level,'CONTINUER');
 if($('#overlay').dataset)$('#overlay').dataset.kind='cleared';$('.mini').textContent=zone?.name||'UNE FORÊT PLUS LUMINEUSE';
 $('#clearing-results').innerHTML='<div><small>SCORE GAGNÉ</small><strong>+'+points+'</strong></div><div><small>ÉCLATS GAGNÉS</small><strong>✦ '+gained+'</strong></div><div><small>VIES RESTANTES</small><strong>'+lives+'</strong></div><p>Bonus de fin inclus : +'+clearingBonus+' Éclats</p>';
 if(runMode==='adventure')$('#clearing-results').innerHTML+='<p>'+(lifeGained?'+1 vie · ':'Vies au maximum · ')+lives+'/'+LumiBalance.maxLives(runMode,runDifficulty)+' · '+(clearingBonus?'Bonus de première réussite':'Bonus déjà obtenu pour ce niveau')+'</p>';
 const wish=globalThis.LumiCollection?.view(Progression.view());if(wish)$('#clearing-results').innerHTML+='<p class="clearing-wish">Objectif '+wish.target.name+' · '+(wish.missing?'encore '+wish.missing.toLocaleString('fr-FR')+' Éclats':'prêt à rejoindre le refuge !')+'</p>';
 $('#clearing-results').hidden=false;sceneFX?.burst(canvas.width/2,canvas.height/2,currentWorld?.accent||'#dcfa8e',32);tone(1000,.4);$('#pause').textContent='▶';
}
