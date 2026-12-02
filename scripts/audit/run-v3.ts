import { createHash,createHmac } from 'node:crypto';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateChart } from '../../lib/ziwei/algorithm';
import { BRANCHES } from '../../lib/ziwei/constants';
import { isCivilIso, DEFAULT_TIMING_PROFILE } from '../../lib/ziwei/interpretation/dynamic';
import { renderCatalog,v3Catalog } from '../../lib/ziwei/interpretation/v3/catalog';
import { compareInterpretations } from '../../lib/ziwei/interpretation/v3/comparison';
import { INTERPRETATION_VERSION,interpretYear,natalInterpretation } from '../../lib/ziwei/interpretation/v3/inference';
import { renderCandidate,renderComparison,renderNatalReport,renderPeriodReport } from '../../lib/ziwei/interpretation/v3/render';
import { timeBoundary,type LocationInput } from './v3-time';

// Historical dual-candidate fixture fixed to the 17:00 solar boundary.
// General report export: npm run export:v3 -- INPUT.json NEW_DIR.
const [inputPath,out]=process.argv.slice(2);
if(!inputPath||!out) throw new Error('usage: run-v3.ts INPUT.json NEW_DIR (set ZIWEI_BLIND_SEED)');
const seed=process.env.ZIWEI_BLIND_SEED;
if(!seed||seed.length<16) throw new Error('independently chosen blind seed required');
const input:LocationInput & {gender:'male'|'female';from:number;through:number;historicalThrough:number;asOfDate:string}=
  JSON.parse(readFileSync(inputPath,'utf8'));
const {civilDate,gender,location,latitude,longitude,pointSource,timezone,utcOffsetMinutes,from,through,historicalThrough,asOfDate,ttMinusUtc}=input;
if(!isCivilIso(civilDate)||!isCivilIso(asOfDate)||!['male','female'].includes(gender)||!location||!pointSource
  ||!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180
  ||![from,through,historicalThrough,utcOffsetMinutes].every(Number.isInteger)
  ||through>2099||from>historicalThrough||historicalThrough>through||through-from>150
  ||!Number.isFinite(ttMinusUtc)||Math.abs(ttMinusUtc)>500) throw new Error('invalid V3 report input');

const [year,month,day]=civilDate.split('-').map(Number);
const config={brightnessSchool:'QS',leapMonth:'split',asOfLunarYear:historicalThrough} as const;
const profile=DEFAULT_TIMING_PROFILE;
const years=Array.from({length:through-from+1},(_,i)=>from+i);
const timing=timeBoundary(input);
const candidates=[8,9].map(hour=>{
  const chart=generateChart({year,month,day,gender,hour},config);
  const natal=natalInterpretation(chart);
  return {name:BRANCHES[hour]+'时',chart,natal,annual:years.map(y=>interpretYear(chart,natal,y,profile,asOfDate))};
});
const json=(o:unknown)=>JSON.stringify(o,null,2)+'\n';
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const hashes:Record<string,string>={};
function emit(name:string,value:unknown){
  const data=typeof value==='string'?value:json(value);
  writeFileSync(join(out,name),data,{flag:'wx'});
  hashes[name]=digest(data);
}
const [a,b]=candidates;
const diff=compareInterpretations(a.chart,b.chart,a.natal,b.natal,a.annual,b.annual);
mkdirSync(out);
for(const c of candidates){
  const {name,chart,natal,annual}=c;
  emit(name+'-V3.md',renderCandidate(chart,natal,annual,civilDate+' · '+location+' · '+(gender==='male'?'男':'女'),timing.notes));
  emit(name+'-本命解读.md',renderNatalReport(chart,natal));
  emit(name+'-大限解读.md',renderPeriodReport(chart,annual,'decade'));
  emit(name+'-年度解读.md',renderPeriodReport(chart,annual,'annual'));
  emit(name+'-V3.json',{metadata:{location,pointSource,civilDate,timezone,exactBirthMinute:null,
    asOfDate,years:[from,through],historicalWindow:[from,historicalThrough],
    prospectiveWindow:historicalThrough===through?null:[historicalThrough+1,through],version:INTERPRETATION_VERSION,
    calculation:{config,profile,clockVariants:'TIME_BOUNDARY.json'}},chart,natal,annual});
}
emit('TIME_BOUNDARY.json',timing.data);
emit('申酉时辰对照-V3.md',renderComparison(diff,[a.name,b.name]));
emit('申酉时辰对照-V3.json',diff);
const catalog=v3Catalog();
emit('RULE_CATALOG.md',renderCatalog());
emit('RULE_CATALOG.json',catalog);
const counts=(values:string[])=>Object.fromEntries([...new Set(values)].sort()
  .map(v=>[v,values.filter(x=>x===v).length]));
const coverage=candidates.map(c=>({candidate:c.name,natalTrace:counts(c.natal.traces.map(t=>t.status)),
  temporalRules:catalog.flatMap(r=>{
    const statuses=c.annual.flatMap(y=>y.temporalRules.filter(t=>t.ruleId===r.id).map(t=>t.status));
    return statuses.length?[{id:r.id,statuses:counts(statuses)}]:[];
  }),
  domainByYear:c.annual[0].domains.map(d=>{
    const cases=c.annual.map(y=>y.domains.find(k=>k.id===d.id)!);
    return {domain:d.label,traditional:counts(cases.map(k=>k.traditionalStatus)),editorial:counts(cases.map(k=>k.editorialStatus)),
      absenceReasons:counts(cases.flatMap(k=>k.reasons)),
      assertions:cases.filter(k=>String(k.concreteEvent.status)!=='UNKNOWN').length};
  })}));
emit('COVERAGE_REPORT.json',coverage);
const describe=(x:Record<string,number>)=>Object.entries(x).map(([k,v])=>k+' '+v).join('；')||'无';
emit('COVERAGE_REPORT.md',['# 两盘的规则与领域覆盖','',
  '计数单位为年度×领域。多个领域共享同一事实时不增加实证强度。每盘有 12 个领域。','',
  ...coverage.flatMap(c=>[`## ${c.candidate}`,'',
    '| 领域 | 传统状态 | 工程合成状态 | 原因 | 具体断言 |','|---|---|---|---|---:|',
    ...c.domainByYear.map(x=>`| ${x.domain} | ${describe(x.traditional)} | ${describe(x.editorial)} | ${describe(x.absenceReasons)} | ${x.assertions} |`),
    '','| 运限规则 | 状态计数 |','|---|---|',
    ...c.temporalRules.map(x=>`| ${x.id} | ${describe(x.statuses)} |`),'',
  ]),''].join('\n'));
const ids=candidates.map(c=>({name:c.name,id:createHmac('sha256',seed).update(INTERPRETATION_VERSION+':'+c.name)
  .digest('hex').slice(0,16)})).sort((a,b)=>a.id.localeCompare(b.id));
emit('LOCKED_PREDICTIONS.json',{status:'NO_OBSERVABLE_PREDICATES',protocol:{
  mode:'RETROSPECTIVE',frozenAt:asOfDate+'T00:00:00+08:00',observationCutoff:asOfDate,
  exposeOutcomesToModelDuringDevelopment:false,permutations:1999,randomSeed:274402,specs:[],windows:[],
},cases:ids.map(({id})=>({id,assertions:[]})),sourceVersion:INTERPRETATION_VERSION,
  note:'没有可观察断言。此文件的日期是再现性锚，独立保管人须另行记录实际预注册时刻。'});
emit('BLIND_KEY_PRIVATE.json',ids);
writeFileSync(join(out,'FREEZE.json'),json({version:INTERPRETATION_VERSION,profile,config,asOfDate,reportYears:[from,through],
  realTimelineUsed:false,scored:false,sha256:hashes}),{flag:'wx'});
