import assert from 'node:assert/strict';
import { generateChart, setBrightnessSchool } from '../../lib/ziwei/algorithm';
import { getYearStemIndex } from '../../lib/ziwei/sihua';

const input = { year:2008,month:12,day:28,hour:8,gender:'male' } as const;
const options = { brightnessSchool:'QS',leapMonth:'split',asOfLunarYear:2026 } as const;
const chart = generateChart(input,options);
assert.equal(chart.currentAge,19);
assert.equal(chart.lunarInfo.lunarYear,2008);
assert.equal(chart.lunarInfo.lunarDay,2);
const store = chart.palaces.find(p=>p.isMingGong)?.stars.find(s=>s.name==='天府');
assert.equal(store?.brightnessRaw,'得');
assert.equal(store?.siHua,undefined);
assert.equal(generateChart({...input,year:2009,month:1,day:25},options).lunarInfo.yearStem,getYearStemIndex(2008));
assert.equal(generateChart({...input,year:2009,month:1,day:26},options).lunarInfo.yearStem,getYearStemIndex(2009));
setBrightnessSchool('XD2');
assert.deepEqual(generateChart(input,options),chart);
setBrightnessSchool('default');
assert.throws(()=>generateChart(input,{...options,asOfLunarYear:2025.5}),RangeError);

const mod = (n:number)=>(n%12+12)%12;
const ziGroup = [['紫微',0],['天机',-1],['太阳',-3],['武曲',-4],['天同',-5],['廉贞',-8]] as const;
const fuGroup = [['天府',0],['太阴',1],['贪狼',2],['巨门',3],['天相',4],['天梁',5],['七杀',6],['破军',10]] as const;
const luBranch = [2,3,5,6,5,6,8,9,11,0];
const names = ['命宫','兄弟','夫妻','子女','财帛','疾厄','迁移','仆役','官禄','田宅','福德','父母'];
const bureauTable = [4,6,3,5,4,6,2,5,4,3,2,5,6,3,2,4,6,3,5,4,6,2,5,4,3,2,5,6,3,2];
const bureaus=new Set<number>();
for(const year of [1984,1985,2008,2006,2026]) for(let hour=0;hour<12;hour++) for(const gender of ['male','female'] as const) {
  const c=generateChart({year,month:3,day:25,hour,gender},options);
  const {lunarMonth,lunarDay,yearStem,isLeapMonth}=c.lunarInfo;
  if(isLeapMonth) continue;
  const soul=mod(1+lunarMonth-hour);
  assert.equal(c.mingGongBranch,soul);
  assert.equal(c.shenGongBranch,mod(1+lunarMonth+hour));
  const soulStem=((yearStem%5)*2+2+mod(soul-2))%10;
  const gz=Array.from({length:60},(_,i)=>i).find(i=>i%10===soulStem&&i%12===soul)!;
  const bureau=bureauTable[Math.floor(gz/2)];
  assert.equal(c.wuxingJu,bureau);
  bureaus.add(bureau);
  assert.equal(c.palaces.flatMap(p=>p.stars).filter(s=>s.type==='major').length,14);
  const q=Math.ceil(lunarDay/bureau);
  const pad=bureau*q-lunarDay;
  const ziwei=mod(1+q+(pad%2?-pad:pad));
  const at=(star:string)=>c.palaces.find(p=>p.stars.some(s=>s.name===star))?.branch;
  for(const [group,root] of [[ziGroup,ziwei],[fuGroup,mod(4-ziwei)]] as const) {
    for(const [star,offset] of group) assert.equal(at(star),mod(root+offset));
  }
  for(const [star,b] of [['文昌',10-hour],['文曲',4+hour],['左辅',3+lunarMonth],['右弼',11-lunarMonth],
    ['陀罗',luBranch[yearStem]-1],['擎羊',luBranch[yearStem]+1]] as const) assert.equal(at(star),mod(b));
  for(const [i,name] of names.entries()) assert.equal(c.palaces.find(p=>p.name===name)?.branch,mod(soul-i));
  const direction=(yearStem%2===0)===(gender==='male')?1:-1;
  assert.equal(c.daXians.length,12);
  for(const [i,dx] of c.daXians.entries()) assert.deepEqual(
    [dx.startAge,dx.endAge,dx.palaceBranch],[bureau+10*i,bureau+10*i+9,mod(soul+direction*i)]);
}
assert.equal(bureaus.size,5);
console.log('Explicit profiles, lunar boundary, and two independent star groups across all five bureaus passed');
