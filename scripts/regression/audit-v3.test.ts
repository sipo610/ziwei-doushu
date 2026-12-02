import assert from 'node:assert/strict';
import { astro } from 'iztro';
import { generateChart,getLunarInfo } from '../../lib/ziwei/algorithm';
import { BRANCHES,STEMS } from '../../lib/ziwei/constants';
import { v3Catalog } from '../../lib/ziwei/interpretation/v3/catalog';
import { compareInterpretations } from '../../lib/ziwei/interpretation/v3/comparison';
import { DOMAIN_PROFILES, V3_TEXT_RULES } from '../../lib/ziwei/interpretation/v3/domains';
import { composeAt,domainOf,interpretYear,natalInterpretation } from '../../lib/ziwei/interpretation/v3/inference';
import { scoreFrozen,type BlindCase,type BlindProtocol,type Observation } from '../../lib/ziwei/interpretation/v3/blind';
import { renderCandidate } from '../../lib/ziwei/interpretation/v3/render';
import { smallLimitBranch } from '../../lib/ziwei/yunxian-context';
import { isChinaDST } from '../../lib/ziwei/dst-cn';
import { timeBoundary } from '../audit/v3-time';

const config={brightnessSchool:'QS',leapMonth:'split',asOfLunarYear:2026} as const;
const birth={year:1999,month:1,day:18,gender:'male'} as const;
const coverage={natal:0,years:0,mapped:0,transforms:0,tracks:0};
const charts=[8,9].map(hour=>generateChart({...birth,hour},config));
const asOf='2026-12-02';
const [shen,you]=charts;
assert.equal(isChinaDST(1999,1,18),false);
// Hong Kong Observatory civil calendars (1999 and July/August 2017).
for(const [year,month,day,y,m,d,leap] of [
  [1999,1,17,1998,12,1,false],[1999,1,18,1998,12,2,false],
  [1999,2,15,1998,12,30,false],[1999,2,16,1999,1,1,false],
  [2017,7,22,2017,6,29,false],[2017,7,23,2017,6,1,true],
  [2017,8,21,2017,6,30,true],[2017,8,22,2017,7,1,false],
] as const){
  const x=getLunarInfo(year,month,day,8).rawCalendarDate!;
  assert.deepEqual([x.lunarYear,x.lunarMonth,x.lunarDay,x.isLeapMonth],[y,m,d,leap]);
}
const divided=getLunarInfo(2017,8,21,8,'split');
assert.deepEqual([divided.lunarMonth,divided.isLeapMonth,divided.rawCalendarDate?.lunarDay,divided.rawCalendarDate?.isLeapMonth],[7,false,30,true]);
const time=timeBoundary({civilDate:'1999-01-18',location:'test',latitude:23.00891,longitude:113.11918,
  pointSource:'https://mapcarta.com/W195927555',timezone:'Asia/Shanghai',utcOffsetMinutes:480,ttMinusUtc:64.184});
assert.ok(time.data.estimatedIndependentBoundary>1057.75&&time.data.estimatedIndependentBoundary<1057.9);
assert.ok(time.data.modelSpreadMinutes<0.65);
assert.deepEqual(time.data.modes.map(m=>m.probes.find(p=>p.clockMinutes===1050)?.branch),['酉','酉','申']);
assert.deepEqual(time.data.modes[2].probes.filter(p=>[1057,1058].includes(p.clockMinutes)).map(p=>p.branch),['申','酉']);
// 命、身按寅起月、逆安命顺安身；日=二、土五补三得亥紫微。
assert.deepEqual(charts.map(c=>[c.mingGongBranch,c.shenGongBranch,c.wuxingJu,c.ziweiPos,c.mingZhu,c.shenZhu]),
  [[5,9,5,11,'武曲','天梁'],[4,10,5,11,'廉贞','天梁']]);
const key=V3_TEXT_RULES.map(r=>r.id);
const catalog=v3Catalog();
assert.equal(new Set(catalog.map(r=>r.id)).size,catalog.length);
assert.ok(catalog.filter(r=>key.includes(r.id)).every(r=>r.source_url?.includes('oldid=')&&r.original_text&&r.source_location));
assert.equal(catalog.find(r=>r.id==='V2-HOME-NATAL-ANNUAL')?.evidence_type,'EDITORIAL_INFERENCE');
assert.equal(catalog.find(r=>r.id==='V3-COINCIDENT-HUA')?.original_text,null);
// Isolate every new rule, test positive actual seating and explicit exclusions.
for(const rule of V3_TEXT_RULES) {
  const fixture=structuredClone(you);
  const anchor=fixture.palaces.find(p=>p.name===rule.palaces[0])!;
  for(const p of fixture.palaces) p.stars=p.stars.filter(s=>!rule.required.some(r=>r.star===s.name)
    &&!(p===anchor&&rule.excluded.some(r=>r.star===s.name)));
  for(const p of rule.required) anchor.stars.push({name:p.star,type:'major'});
  assert.equal(natalInterpretation(fixture).traces.find(t=>t.ruleId===rule.id)?.status,'MATCH');
  anchor.stars.push({name:'擎羊',type:'sha'});
  assert.equal(natalInterpretation(fixture).traces.find(t=>t.ruleId===rule.id)?.status,'REJECTED');
}
astro.config({yearDivide:'normal',horoscopeDivide:'normal',ageDivide:'normal'});
const years=Array.from({length:34},(_,i)=>2002+i);
const natal=charts.map(c=>natalInterpretation(c));
const output=charts.map((chart,i)=>{
  const independent=astro.bySolar('1999-01-18',chart.birthInfo.hour,'男',true,'zh-CN');
  for(const p of chart.palaces) {
    const expected=independent.palaces.find(x=>x.earthlyBranch===BRANCHES[p.branch])!;
    assert.equal(p.name,expected.name);
    assert.deepEqual(p.stars.filter(s=>s.type==='major').map(s=>s.name).sort(),expected.majorStars.map(s=>s.name).sort());
    coverage.natal++;
  }
  return years.map(year=>{
    const row=interpretYear(chart,natal[i],year,'stem-overlays-v2',asOf);
    const old=independent.horoscope(year+'-07-01');
    assert.equal(row.domains.length,12);
    assert.equal(row.graph.layers.smallLimit.status,'UNIMPLEMENTED');
    assert.ok(row.domains.every(d=>d.concreteEvent.status==='UNKNOWN'&&d.boundary));
    assert.equal(row.frame.age,old.age.nominalAge);
    assert.equal(BRANCHES[smallLimitBranch(chart,row.frame.age)!],old.age.earthlyBranch);
    for(const [l, src,prefix] of [['decade',old.decadal,'运'],['annual',old.yearly,'流']] as const){
      assert.equal(BRANCHES[row.frame.layers[l].root!],src.earthlyBranch);
      assert.equal(STEMS[row.frame.layers[l].stem!],src.heavenlyStem);
      assert.deepEqual(row.frame.transforms[l].paths.map(p=>p.star),src.mutagen);
      for(const p of row.graph.palaces){
        assert.equal(p[l],src.palaceNames[(p.branch+10)%12]);
        if(p.borrowed) assert.ok(!p.actual.some(s=>s.type==='major')&&p.borrowed.branch===p.geometry.opposite);
        coverage.mapped++;
      }
      for(const t of row.frame.starTracks.filter(t=>t.layer===l)){
        assert.ok(src.stars?.[(t.branch+10)%12].some(s=>s.name===prefix+{禄存:'禄',擎羊:'羊',陀罗:'陀'}[t.name]));
        coverage.tracks++;
      }
    }
    for(const path of row.graph.transformations){
      assert.ok(row.graph.palaces.find(p=>p.branch===path.targetBranch)?.actual.some(s=>s.name===path.star));
      coverage.transforms++;
    }
    coverage.years++;
    return row;
  });
});
const [a,b]=output;
const row=(ys:typeof b,year:number)=>ys.find(x=>x.year===year)!;
const model=(y:number)=>domainOf(row(b,y),'property').composites[0];
assert.equal(model(2024).status,'MATCH');
assert.equal(model(2029).status,'CONFLICT');
assert.ok(model(2029).counterEvidenceIds.length>0);
assert.equal(model(2030).status,'MATCH');
assert.equal(domainOf(row(a,2024),'property').editorialStatus,'UNKNOWN');
assert.equal(domainOf(row(a,2024),'behavior').reasons.includes('NO_VERIFIED_DOMAIN_RULE'),true);
assert.equal(row(a,2026).frame.period.status,'IN_PROGRESS');
assert.equal(row(a,2027).frame.period.status,'FUTURE');
const sample=row(b,2024);
const target=7;
const duplicate=structuredClone(sample.graph);
const base=duplicate.transformations.find(p=>p.layer==='decade'&&p.targetBranch===target&&p.type!=='忌')!;
for(const path of duplicate.transformations.filter(p=>p.layer==='annual'&&p.type!=='忌'&&p.targetBranch===target)) {
  Object.assign(path,{...base,layer:'annual'});
}
assert.equal(composeAt(duplicate,target,['example']).status,'REJECTED');
const missing=structuredClone(sample.graph);
missing.transformations.find(x=>x.layer==='annual'&&x.type==='忌')!.targetBranch=null;
assert.equal(composeAt(missing,target,['example']).status,'PARTIAL');
const fixed=interpretYear(you,natal[1],2024,'fixed-natal',asOf);
assert.equal(domainOf(fixed,'property').editorialStatus,'UNKNOWN');
assert.ok(domainOf(fixed,'property').reasons.includes('REQUIRED_EVIDENCE_MISSING'));
assert.deepEqual(interpretYear(you,natal[1],2024,'stem-overlays-v2',asOf),sample);
assert.throws(()=>interpretYear(you,{...natal[1],school:'other'},2024,'stem-overlays-v2',asOf));
assert.throws(()=>interpretYear(you,natal[0],2024,'stem-overlays-v2',asOf));
assert.throws(()=>natalInterpretation(generateChart({...birth,hour:8},{...config,brightnessSchool:'XD2'})));
assert.equal(natalInterpretation(you).chartIdentity,natal[1].chartIdentity);
const compare=compareInterpretations(shen,you,natal[0],natal[1],a,b);
assert.deepEqual(compare.years.filter(y=>y.distinguishesText).map(y=>y.year),[2006,2007,2018,2019,2030,2031]);
assert.deepEqual(compare.years.filter(y=>y.distinguishesEditorial).map(y=>y.year),[2024,2030]);
assert.ok(compareInterpretations(you,you,natal[1],natal[1],b,b).years.every(x=>!x.distinguishesText&&!x.distinguishesEditorial));
assert.ok(renderCandidate(you,natal[1],b,'example',time.notes).includes('2026 · 农历年度进行中'));
assert.equal(DOMAIN_PROFILES.length,12);
const p09 = generateChart({year:1961,month:8,day:10,hour:6,gender:'female'},config);
// Independent fixed example: 丑年女，虚岁一未，34、35、36、40岁戌、酉、申、辰. Birth month/hour are fixture only.
assert.deepEqual([1,34,35,36,40].map(age=>BRANCHES[smallLimitBranch(p09,age)!]),['未','戌','酉','申','辰']);
assert.equal(smallLimitBranch(p09,0),null);


const windows=[
  ['2024-01-01','2024-01-02'],['2024-01-02','2024-01-03'],['2024-01-03','2024-01-04'],['2024-01-04','2024-01-06'],
];
const blind:BlindProtocol={mode:'RETROSPECTIVE',frozenAt:'2026-01-01T12:00:00Z',observationCutoff:'2025-01-01',
  exposeOutcomesToModelDuringDevelopment:false,specs:[{id:'specific',definition:'Recorded independent event X',maximumDays:1}],
  windows:windows.map(([start,endExclusive])=>({start,endExclusive,event:'specific',permutationBlock:'2024-A'})),
  permutations:99,randomSeed:137};
const cases:BlindCase[]=[
  {id:'a',assertions:[{window:0,state:'PRESENT',evidenceIds:['test']},{window:3,state:'PRESENT',evidenceIds:['broad']}]},
  {id:'b',assertions:[{window:0,state:'ABSENT',evidenceIds:['test']},{window:1,state:'PRESENT',evidenceIds:['test']}]},
];
const observed:Observation[]=[{window:0,state:'PRESENT'},{window:1,state:'ABSENT'},{window:2,state:'UNKNOWN'},{window:3,state:'PRESENT'}];
const revealed='2026-01-02T00:00:00Z';
const score=scoreFrozen(blind,cases,observed,revealed);
assert.equal(score.status,'RETROSPECTIVE');
assert.equal(score.broadExcluded,1);
assert.equal(score.eventDiscrimination,2);
assert.equal(score.metrics?.[0].hit,1);
assert.equal(score.metrics?.[1].falsePositive,1);
assert.equal(score.metrics?.[1].miss,1);
assert.equal(score.metrics?.[1].unknownObserved,1);
assert.ok(score.metrics?.every(m=>m.familywisePermutationTail!==null));
assert.deepEqual(score,scoreFrozen(blind,cases,observed,revealed));
assert.throws(()=>scoreFrozen(blind,cases,observed,'2025-01-01T00:00:00Z'));
assert.equal(scoreFrozen(blind,cases.map(c=>({...c,assertions:[]})),observed,revealed).status,'NO_ELIGIBLE_NON_ABSTAINING_PREDICTIONS');
console.log('V3 source, 12 domains, counterevidence, deduplication, paired comparison and blind scoring passed',coverage);
