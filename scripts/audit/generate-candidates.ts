import { createHash } from 'node:crypto';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateChart,type ChartOptions } from '../../lib/ziwei/algorithm';
import { resolveAuditedClock,type AuditedClockInput } from '../../lib/ziwei/chart-entry';
import { BRANCHES } from '../../lib/ziwei/constants';
import { annualReading,natalReading,palaceReadingLine,renderReport,type TimingProfile } from '../../lib/ziwei/interpretation/report';
import { RULEBOOK_VERSION,RULES } from '../../lib/ziwei/interpretation/rules';
import { DEFAULT_TIMING_PROFILE, TIMING_PROFILES } from '../../lib/ziwei/interpretation/dynamic';
import type { BirthInfo } from '../../lib/ziwei/types';

const [inputPath,out]=process.argv.slice(2);
if(!inputPath||!out) throw new Error('usage: generate-candidates.ts INPUT.json NEW_DIRECTORY');
const input:{
  clock:AuditedClockInput;
  gender:BirthInfo['gender'];
  timezone:string;
  config:ChartOptions;
  timingProfile?:TimingProfile;
  lateZishi:'next-day'|'current-day';
  years:number[];
}=JSON.parse(readFileSync(inputPath,'utf8'));
const {clock,gender,timezone,config,timingProfile=DEFAULT_TIMING_PROFILE,lateZishi,years}=input;
if(!timezone||config?.asOfLunarYear===undefined||config.leapMonth===undefined||config.brightnessSchool===undefined
  ||!Array.isArray(years)||!Object.hasOwn(TIMING_PROFILES,timingProfile)) {
  throw new Error('explicit calendar profile, reference year, timing profile, timezone and report years required');
}
const bases=(['clock','mean-solar','apparent-solar'] as const).map(b=>resolveAuditedClock(clock,b,lateZishi));
const candidates=new Map<string,ReturnType<typeof generateChart>>();
const candidateKey=(row:typeof bases[number])=>`${row.chartDate.year}-${row.chartDate.month}-${row.chartDate.day}-${row.branch}`;
for(const row of bases) {
  const key=candidateKey(row);
  if(candidates.has(key)) continue;
  candidates.set(key,generateChart({...row.chartDate,hour:row.branch,gender,
    origInput:{year:clock.year,month:clock.month,day:clock.day,clockHour:clock.clockHour,clockMinute:clock.clockMinute}},config));
}
const files:{file:string;sha256:string}[]=[];
const deliver=new Map<string,string>();
const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
const prefix=(id:string)=>'candidate-'+id;
for(const [id,chart] of candidates) {
  const annual=years.map(year=>annualReading(chart,year,timingProfile));
  deliver.set(prefix(id)+'.json',json({chart,rules:RULES,natal:natalReading(chart),annual}));
  deliver.set(prefix(id)+'.md',renderReport(chart,BRANCHES[chart.birthInfo.hour]+'时候选盘',years,timingProfile));
}
const first=candidates.entries().next().value!;
deliver.set('candidate-diff.json',json([...candidates].slice(1).map(([key,chart])=>({
  anchor:first[0],candidate:key,bureau:[first[1].wuxingJu,chart.wuxingJu],
  palaces:first[1].palaces.map(p=>{
    const other=chart.palaces.find(q=>q.name===p.name)!;
    return {palace:p.name,before:{...p,reading:palaceReadingLine(first[1],p)},
      after:{...other,reading:palaceReadingLine(chart,other)}};
  }),
  annual:years.map(year=>({year,anchor:annualReading(first[1],year,timingProfile),candidate:annualReading(chart,year,timingProfile)})),
}))));
deliver.set('time-modes.json',json({clock,timezone,bases:bases.map(row=>({...row,candidate:candidateKey(row)}))}));
mkdirSync(out);
for(const [file,body] of deliver) {
  writeFileSync(join(out,file),body,{flag:'wx'});
  files.push({file,sha256:createHash('sha256').update(body).digest('hex')});
}
writeFileSync(join(out,'FREEZE.json'),json({rulebook:RULEBOOK_VERSION,config,timingProfile,years,
  timelineUsed:false,empiricalComparison:'NOT_PERFORMED',
  permittedOutcomes:['SHEN_CLOSER','YOU_CLOSER','INDISTINGUISHABLE','NEITHER_FITS'],files}),{flag:'wx'});
