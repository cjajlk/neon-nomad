/* Bounded difficulty curve and public clearing rewards. No saved-state changes. */
class LumiBalance {
 static level(value){return Number.isSafeInteger(value)&&value>0?value:1}
 static difficulty(value){return ['easy','normal','hard'].includes(value)?value:'normal'}
 static label(value){return ({easy:'Facile',normal:'Normal',hard:'Difficile'})[this.difficulty(value)]}
 static stepMs(value,mode='classic',difficulty='normal'){
  const n=this.level(value);
  if(mode==='adventure'){
   if(difficulty==='easy'&&n>3)return Math.max(100,135-(n-3)*1.3);
   return n<=2?145-n*5:Math.max(80,135-(n-3)*2.5);
  }
  return n<=3?145-n*5:Math.max(80,130-(n-3)*2.5);
 }
 static enemyRatio(value,mode='classic',difficulty='normal'){
  const n=this.level(value);
  if(mode==='adventure'&&difficulty==='easy')return Math.min(.76,.5+Math.max(0,n-6)*.017);
  return Math.min(mode==='adventure'?.90:1,.5+Math.max(0,n-(mode==='adventure'?5:3))*.025);
 }
 static enemyInterval(value,protectedByFlower=false,mode='classic',difficulty='normal'){
  return protectedByFlower?3:1/this.enemyRatio(value,mode,difficulty);
 }
 static maxLives(mode,difficulty='normal'){return mode==='adventure'&&difficulty!=='hard'?5:3}
 static clearingBonus(value){return 25+Math.min(20,this.level(value)-1)*5}
}
if(typeof module!=='undefined')module.exports=LumiBalance;
