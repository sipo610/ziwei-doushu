import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateChart } from '../../lib/ziwei/algorithm';
import { resolveAuditedClock } from '../../lib/ziwei/chart-entry';
import { branchFromSolarMinutes } from '../../lib/ziwei/true-solar-time';
import { infer, validateRulebook, type Rule } from '../../lib/ziwei/interpretation/engine';
import { annualReading, natalReading, palaceReadingLine, renderReport } from '../../lib/ziwei/interpretation/report';
import { RULES } from '../../lib/ziwei/interpretation/rules';
import AuditedReading from '../../components/AuditedReading';

const birth = {year:2008,month:12,day:28,hour:8,gender:'male'} as const;
const chart = generateChart(birth,{brightnessSchool:'QS',asOfLunarYear:2026});
const palace = (name:string)=>chart.palaces.find(p=>p.name===name)!;
const record = natalReading(chart);
const status = (id:string,branch:number)=>record.inference.traces.find(t=>t.ruleId===id&&t.targetBranch===branch)?.status;
assert.equal(status('QS-V3-WUTAN-WEALTH',palace('财帛').branch),'REJECTED');
assert.equal(status('QS-V2-TONG-HEALTH',palace('疾厄').branch),'REJECTED');
assert.equal(status('QS-LOCAL-TIANFU-PARAPHRASE',palace('命宫').branch),'UNVERIFIED');
assert.match(palaceReadingLine(chart,palace('命宫')),/天府（得）/);
assert.match(palaceReadingLine(chart,palace('财帛')),/空宫。借对宫福德：武曲.*贪狼/);
assert.match(palaceReadingLine(chart,palace('疾厄')),/空宫。借对宫父母：天同.*太阴/);
const markup=renderToStaticMarkup(<AuditedReading chart={chart} selectedPalace={palace('财帛')}/>);
assert.match(markup,/QS-V3-WUTAN-WEALTH · REJECTED/);
assert.doesNotMatch(markup,/武曲贪狼坐财帛宫|财宅横发/);
const report = renderReport(chart,'fixture',[2008,2010,2026],'display-time-stem-overlays');
assert.match(report,/天府（得）/);
assert.doesNotMatch(report,/天府（庙旺）|武曲贪狼坐财帛宫|你的疾厄宫是天同|必定/);
const base:Rule={...RULES[0],id:'base',palaces:['财帛'],priority:1,
  required:[{star:'武曲',relation:'borrowed'}],excluded:[],overrides:[],conflicts:[],
  result:{topic:'test',value:'a',text:'test A'}};
const other:Rule={...base,id:'other',priority:2,result:{...base.result,value:'b',text:'test B'}};
const run = (rules:readonly Rule[])=>infer(chart,rules,'quanshu','natal');
assert.equal(run([base]).traces[0].required[0].physicalBranch,palace('福德').branch);
assert.equal(run([{...base,required:[{star:'武曲',relation:'trine'}]}]).traces[0].status,'REJECTED');
assert.equal(run([{...base,required:[{star:'武曲',relation:'opposite'}]}]).traces[0].status,'MATCH');
assert.equal(run([base,{...base,id:'dup'}]).conclusions[0].alternatives[0].ruleIds.length,2);
assert.equal(run([base,other]).conclusions[0].status,'CONFLICT');
assert.equal(run([base,{...other,overrides:['base']}]).traces.find(t=>t.ruleId==='base')?.status,'OVERRIDDEN');
assert.equal(run([base,{...other,school:'another'}]).conclusions[0].status,'MATCH');
assert.throws(()=>validateRulebook([base,{...other,school:'another',overrides:['base']}]));
assert.equal(run([{...base,excluded:base.required}]).traces[0].status,'REJECTED');
assert.equal(infer({...chart,palaces:[]},[base],'quanshu','natal').conclusions[0].status,'UNKNOWN');
const incomplete=structuredClone(chart);
delete incomplete.palaces.find(p=>p.name==='福德')!.stars.find(s=>s.name==='武曲')!.brightnessRaw;
assert.equal(infer(incomplete,[{...base,required:[{star:'武曲',relation:'borrowed',brightness:['庙']}]}],
  'quanshu','natal').traces[0].status,'UNKNOWN');
assert.throws(()=>validateRulebook([{...base,required:[{star:'武曲',relation:'borrowed',transformation:{layer:'annual',type:'禄'}}]}]));

const flow = annualReading(chart,2026,'display-time-stem-overlays');
assert.equal(flow.annualPalace?.branch,6);
assert.equal(flow.age,19);
assert.equal(flow.paths.filter(p=>p.layer==='annual').length,4);
assert.equal(flow.paths.filter(p=>p.layer==='decade').length,4);
assert.equal(flow.paths.find(p=>p.layer==='annual'&&p.type==='禄')?.star,'天同');
assert.equal(flow.paths.find(p=>p.layer==='natal'&&p.type==='禄')?.star,'贪狼');
assert.equal(annualReading(chart,2026,'fixed-natal').paths.length,4);
assert.equal(annualReading(chart,2008,'fixed-natal').period.start,'2008-12-28');
assert.equal(annualReading(chart,2008,'fixed-natal').period.endExclusive,'2009-01-26');
assert.equal(annualReading(chart,2011,'fixed-natal').decade.status,'CHILDHOOD_UNVERIFIED');
assert.equal(annualReading(chart,2012,'fixed-natal').decade.status,'DECADE');
assert.deepEqual(flow.events,[]);
const clock={year:2000,month:1,day:20,clockHour:17,clockMinute:30,longitude:113,latitude:23,utcOffsetMinutes:480};
assert.deepEqual((['clock','mean-solar','apparent-solar'] as const)
  .map(mode=>resolveAuditedClock(clock,mode,'next-day').branch),[9,9,8]);
assert.throws(()=>resolveAuditedClock({...clock,longitude:181},'apparent-solar','next-day'),RangeError);
for(let branch=0;branch<12;branch++) {
  const boundary=((2*branch+23)%24)*60;
  assert.equal(branchFromSolarMinutes(boundary),branch);
  assert.equal(branchFromSolarMinutes(boundary-1/60),(branch+11)%12);
}
console.log('Rules, timing, abstention, and rendering passed');
