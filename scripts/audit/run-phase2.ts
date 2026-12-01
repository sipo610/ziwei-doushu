import { createHash,createHmac } from 'node:crypto';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateChart } from '../../lib/ziwei/algorithm';
import { BRANCHES } from '../../lib/ziwei/constants';
import { isCivilIso, DEFAULT_TIMING_PROFILE } from '../../lib/ziwei/interpretation/dynamic';
import { annualReading,natalReading,renderReport } from '../../lib/ziwei/interpretation/report';
import { RULEBOOK_VERSION,RULES } from '../../lib/ziwei/interpretation/rules';
import { TEMPORAL_RULES } from '../../lib/ziwei/interpretation/temporal';
import { ruleCatalog } from '../../lib/ziwei/interpretation/catalog';
import { blindYears,compareCandidates } from '../../lib/ziwei/interpretation/compare';
import { calculateTrueSolarTime,formatTrueSolarClock,type TimeBasis } from '../../lib/ziwei/true-solar-time';

const [inputPath,out]=process.argv.slice(2);
if(!inputPath||!out) throw new Error('usage: run-phase2.ts INPUT.json NEW_DIRECTORY (set ZIWEI_BLIND_SEED)');
const seed=process.env.ZIWEI_BLIND_SEED;
if(!seed||seed.length<16) throw new Error('set an independently chosen blind seed with at least 16 characters');
const input:{civilDate:string;[key:string]:unknown;gender:'male'|'female';location:string;latitude:number;longitude:number;
  utcOffsetMinutes:number;timezone:string;branches:[number,number];candidateBasis:TimeBasis;asOfDate:string;
  from:number;through:number;historicalThrough:number}=JSON.parse(readFileSync(inputPath,'utf8'));
const {civilDate,gender,location,latitude,longitude,utcOffsetMinutes,timezone,branches,candidateBasis,asOfDate,from,through,historicalThrough}=input;
if(!isCivilIso(civilDate)||!isCivilIso(asOfDate)||!Number.isFinite(latitude)||Math.abs(latitude)>90
  ||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isInteger(utcOffsetMinutes)||Math.abs(utcOffsetMinutes)>840
  ||!['clock','mean-solar','apparent-solar'].includes(candidateBasis)||!Array.isArray(branches)||branches.length!==2
  ||branches[0]===branches[1]||branches.some(b=>!Number.isInteger(b)||b<0||b>11)
  ||!Number.isInteger(from)||!Number.isInteger(through)||!Number.isInteger(historicalThrough)
  ||historicalThrough<from||historicalThrough>through||through<from||through-from>150||through>2099) {
  throw new RangeError('invalid report inputs');
}
const [year,month,day]=civilDate.split('-').map(Number);
const years=Array.from({length:through-from+1},(_,i)=>from+i);
const config={brightnessSchool:'QS',leapMonth:'split',asOfLunarYear:historicalThrough} as const;
const profile=DEFAULT_TIMING_PROFILE;
const charts=branches.map(hour=>generateChart({year,month,day,gender,hour},config));
const states=charts.map(chart=>years.map(y=>annualReading(chart,y,profile,asOfDate)));
const diff=compareCandidates(charts[0],charts[1],states[0],states[1]);
const hashes:{file:string;sha256:string}[]=[];
const json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
mkdirSync(out);
function write(name:string,body:string) {
  writeFileSync(join(out,name),body,{flag:'wx'});
  hashes.push({file:name,sha256:createHash('sha256').update(body).digest('hex')});
}

for(const [i,label] of ['A','B'].entries()) {
  const chart=charts[i];
  const name=BRANCHES[chart.birthInfo.hour]+'时候选盘';
  const metadata={civilDate,gender,location,latitude,longitude,utcOffsetMinutes,timezone,candidateBasis,
    exactBirthMinute:null,branch:chart.birthInfo.hour,profile,asOfDate,
    historicalYears:[from,historicalThrough],prospectiveYears:historicalThrough<through?[historicalThrough+1,through]:[]};
  write(label+'.json',json({metadata,chart,rules:{natal:RULES,temporal:TEMPORAL_RULES},
    natal:natalReading(chart),annual:states[i]}));
  write(label+'.md',renderReport(chart,name,years,profile,asOfDate).replace(
    '## 农历逐年记录',`出生基准：${civilDate} · ${location} · ${timezone} · ${candidateBasis}；实际分钟未知。\n\n`
    +`回测窗口 ${from}–${historicalThrough}，其中尚未结束的农历年标 IN_PROGRESS。前瞻 ${historicalThrough+1}–${through} 未经验证。\n\n## 农历逐年记录`));
}
const statusCounts=(traces:{status:string}[])=>traces.reduce<Record<string,number>>((counts,trace)=>{
  counts[trace.status]=(counts[trace.status]??0)+1;
  return counts;
},{});
const catalog=ruleCatalog();
write('RULE_CATALOG.json',json(catalog));
const coverage=states.map((rows,i)=>({
  candidate:i?'B':'A',years:rows.length,
  natal:statusCounts(natalReading(charts[i]).inference.traces),
  timed:statusCounts(rows.flatMap(y=>y.ruleTraces)),
  byRule:TEMPORAL_RULES.map(rule=>({id:rule.id,evidenceLevel:rule.evidenceLevel,
    statuses:statusCounts(rows.flatMap(y=>y.ruleTraces.filter(t=>t.ruleId===rule.id)))})),
  domains:rows[0].domains.map(({domain})=>({domain,
    yearStatuses:statusCounts(rows.flatMap(y=>y.domains.filter(d=>d.domain===domain))),
    concreteClaims:rows.filter(y=>y.domains.some(x=>x.domain===domain&&x.concretePrediction!=='UNKNOWN')).length,
  })),
}));
write('RULE_COVERAGE.json',json({ruleCounts:{natal:RULES.length,temporal:TEMPORAL_RULES.length,
  textual:catalog.filter(r=>r.evidence_level==='TEXT_CLAUSE').length,
  editorial:catalog.filter(r=>r.evidence_level==='EDITORIAL_LINK').length},coverage}));
write('RULE_COVERAGE.md',[
  '# 规则覆盖率','',
  `本命 ${RULES.length} 条（含未核验条目）；运限 ${TEMPORAL_RULES.length} 条。数量与覆盖率不代表准确率。`,
  ...coverage.flatMap(x=>['',`## ${x.candidate} 盘 · ${x.years} 年`,'',
    '| 领域 | 逐年状态计数 | 具体预测条数 |','|---|---|---:|',
    ...x.domains.map(d=>`| ${d.domain} | ${Object.entries(d.yearStatuses).map(([k,v])=>k+' '+v).join('；')} | ${d.concreteClaims} |`),
    '', '| 运限条目 | 证据级别 | 逐年状态 |','|---|---|---|',
    ...x.byRule.map(r=>`| ${r.id} | ${r.evidenceLevel} | ${Object.entries(r.statuses).map(([k,v])=>k+' '+v).join('；')} |`),
  ]),'',
].join('\n'));
write('difference.json',json(diff));
write('difference.md',[
  '# 两盘差异 · V2','',
  '两盘使用同一日历、时层配置和规则。仅一盘命中的传统有向领域关联单列；共同条目、单纯宫位不同和工程联结都不当作现实定时证据。',
  '', '相同本命字段：'+diff.natal.filter(p=>p.identical).map(p=>p.key).join('、'),
  '', '不同本命字段：'+diff.natal.filter(p=>!p.identical).map(p=>p.key).join('、'),
  '', '本命条目：共同 '+(diff.natalMatches.common.join('、')||'无')
    +'；仅 A '+(diff.natalMatches.onlyA.join('、')||'无')+'；仅 B '+(diff.natalMatches.onlyB.join('、')||'无')+'。',
  '', '| 年 | 共同命中 | 仅 A | 仅 B | 传统领域信号有差异 | 方向相反 |',
  '|---:|---|---|---|---|---|',
  ...diff.annual.map(y=>`| ${y.year} | ${y.rules.common.join('、')||'无'} | ${y.rules.onlyA.join('、')||'无'} | ${y.rules.onlyB.join('、')||'无'} | ${y.distinguishesTradition?'是':'否'} | ${y.opposed.map(o=>o.domain+':'+o.evidence).join('、')||'无'} |`),
  '', '没有可定性的现实事件结果，也没有做得分、概率或出生时辰判定。','',
].join('\n'));
const hasher=(index:number)=>createHmac('sha256',seed).update('phase2:'+index).digest('hex').slice(0,12);
const cases=states.map((row,i)=>({caseId:hasher(i),rows:blindYears(row,historicalThrough)})).sort((a,b)=>a.caseId.localeCompare(b.caseId));
write('BLIND_HISTORY.json',json({status:'UNSCORED',historyCutoff:asOfDate,cases,
  scoring:'NO_VALIDATED_EVENT_HYPOTHESES',concreteEventClaims:0}));
write('BLIND_KEY_PRIVATE.json',json(cases.map(blind=>({caseId:blind.caseId,file:blind.caseId===hasher(0)?'A.json':'B.json'}))));
const probes=[16*60+55,17*60,17*60+15,17*60+27,17*60+28,17*60+37,17*60+38,17*60+45];
const bases=['clock','mean-solar','apparent-solar'] as const;
const time=bases.map(basis=>{
  const solve=(m:number)=>calculateTrueSolarTime({year,month,day,basis,longitude,utcOffsetMinutes,
    clockHour:Math.floor(m/60),clockMinute:m%60});
  let lo=0,hi=1440;
  const bracket=solve(lo).rawMinutes<=1020&&solve(hi).rawMinutes>=1020;
  for(let i=0;i<34;i++) {
    const mid=(lo+hi)/2;
    if(solve(mid).rawMinutes<1020) lo=mid; else hi=mid;
  }
  return {basis,clockMinutesAtLocal1700:bracket?(lo+hi)/2:null,
    probes:probes.map(clockMinutes=>({clockMinutes,
      corrected:formatTrueSolarClock(solve(clockMinutes),true),branch:BRANCHES[solve(clockMinutes).branch]}))};
});
write('TIME_BOUNDARY.json',json({civilDate,latitude,longitude,utcOffsetMinutes,timezone,
  calculation:'NOAA fractional year in the application; probes are hypothetical and not birth times',time}));
writeFileSync(join(out,'FREEZE.json'),json({version:RULEBOOK_VERSION,configuration:config,profile,
  timelineUsed:false,reportYears:[from,through],artifactHashes:hashes}),{flag:'wx'});
