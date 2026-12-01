import assert from 'node:assert/strict';
import { astro } from 'iztro';
import { generateChart } from '../../lib/ziwei/algorithm';
import { annualReading,natalReading } from '../../lib/ziwei/interpretation/report';
import { blindYears,compareCandidates } from '../../lib/ziwei/interpretation/compare';
import { lunarNewYear } from '../../lib/ziwei/interpretation/dynamic';
import { termPillarsAt } from '../../lib/ziwei/interpretation/term-context';
import { ruleCatalog } from '../../lib/ziwei/interpretation/catalog';
import { BRANCHES,STEMS } from '../../lib/ziwei/constants';

const birth={year:2008,month:12,day:28,hour:8,gender:'male'} as const;
const config={brightnessSchool:'QS',leapMonth:'split',asOfLunarYear:2026} as const;
const a=generateChart(birth,config);
const b=generateChart({...birth,hour:9},config);
// Comparison with iztro's independent decade/yearly horoscope implementation (not V2's helper).
astro.config({yearDivide:'normal',horoscopeDivide:'normal',ageDivide:'normal'});
for(const [chart,sex,hour] of [[a,'男',8],[b,'男',9],[generateChart({...birth,gender:'female'},config),'女',8]] as const) {
  const raw=astro.bySolar('2008-12-28',hour,sex,true,'zh-CN');
  for(let year=2012;year<=2035;year++) {
    const h=raw.horoscope(year+'-07-01');
    const v=annualReading(chart,year,'stem-overlays-v2','2026-12-01');
    assert.equal(v.placements.length,12);
    assert.equal(new Set(v.placements.map(p=>p.annual)).size,12);
    assert.equal(new Set(v.placements.map(p=>p.decade)).size,12);
    assert.equal(v.paths.length,12);
    assert.ok(v.paths.every(p=>p.targetBranch!==null));
    assert.equal(v.starTracks.length,6);
    assert.equal(v.monthly.status,'UNIMPLEMENTED');
    assert.equal(h.age.nominalAge,v.age);
    for(const [layer,independent,prefix] of [['decade',h.decadal,'运'],['annual',h.yearly,'流']] as const) {
      assert.equal(BRANCHES[v.layers[layer].root!],independent.earthlyBranch,year+' '+layer+' root');
      assert.equal(STEMS[v.layers[layer].stem!],independent.heavenlyStem,year+' '+layer+' stem');
      assert.deepEqual(v.transforms[layer].paths.map(p=>p.star),independent.mutagen);
      for(const p of v.placements) {
        const slot=(p.branch+10)%12; // dependency indexes from 寅, app indexes from 子
        assert.equal(p[layer],independent.palaceNames[slot]);
      }
      const independentNames={禄存:'禄',擎羊:'羊',陀罗:'陀'};
      for(const star of v.starTracks.filter(s=>s.layer===layer)) {
        assert.ok(independent.stars?.[(star.branch+10)%12]?.some(s=>s.name===prefix+independentNames[star.name]),
          year+' '+layer+' '+star.name);
      }
    }
    for(const p of v.placements) if(p.borrowed) {
      assert.equal(p.borrowed.branch,(p.branch+6)%12);
      assert.ok(p.borrowed.stars.every(s=>s.sourceLayer==='natal'));
    }
  }
}
const active=annualReading(a,2026,'stem-overlays-v2','2026-12-01');
assert.equal(active.period.status,'IN_PROGRESS');
assert.deepEqual(active.civilYears,[2026,2027]);
assert.equal(annualReading(a,2027,'stem-overlays-v2','2026-12-01').period.status,'FUTURE');
assert.equal(annualReading(a,2008).layers.decade.status,'CHILDHOOD_UNVERIFIED');
assert.equal(annualReading(a,2026,'fixed-natal').transforms.annual.status,'DISABLED_BY_PROFILE');
assert.equal(annualReading(a,2026,'fixed-natal').starTracks.length,0);
assert.equal(annualReading(a,2026,'display-time-stem-overlays').starTracks.length,0);
assert.equal(annualReading(a,2026,'display-time-stem-overlays').paths.length,12);
assert.deepEqual(annualReading(a,2026,'stem-overlays-v2','2026-12-01'),active);
assert.equal(active.decade.status,'DECADE');
if(active.decade.status==='DECADE') assert.equal(active.decade.direction,'forward');
const reversed=annualReading(generateChart({...birth,gender:'female'},config),2026);
assert.equal(reversed.decade.status==='DECADE'&&reversed.decade.direction,'reverse');
assert.deepEqual([2002,2026,2027].map(lunarNewYear),['2002-02-12','2026-02-17','2027-02-06']);
assert.equal(active.domains.find(d=>d.domain==='family')?.concretePrediction,'UNKNOWN');
assert.deepEqual(active.events,[]);
assert.throws(()=>annualReading(a,2026,'constructor' as never),RangeError);

const known={year:2004,month:2,day:4,actualOffsetMinutes:480};
const beforeTerm=termPillarsAt({...known,hour:19,minute:0},'current-day');
const afterTerm=termPillarsAt({...known,hour:20,minute:0},'current-day');
assert.deepEqual([beforeTerm.year,beforeTerm.month,afterTerm.year,afterTerm.month],['癸未','乙丑','甲申','丙寅']);
assert.deepEqual(termPillarsAt({...known,actualOffsetMinutes:0,hour:12,minute:0},'current-day'),afterTerm);
assert.throws(()=>termPillarsAt({...known,hour:20,minute:60},'current-day'));
const catalog=ruleCatalog();
assert.equal(new Set(catalog.map(r=>r.rule_id)).size,catalog.length);
assert.ok(catalog.filter(r=>r.evidence_level==='TEXT_CLAUSE').every(r=>r.original_text&&r.source_location));
assert.ok(catalog.filter(r=>r.evidence_level==='EDITORIAL_LINK').every(r=>!r.original_text));

// Exact example reproduced from 《全书》卷三〈論羊陀迭並〉.
// Physical positions, not borrowed fields, are explicit fixture evidence.
const geng=structuredClone(a);
geng.mingGongBranch=3;
geng.lunarInfo.yearStem=6;
for(const p of geng.palaces) p.stars=p.stars.filter(s=>s.name!=='擎羊');
geng.palaces.find(p=>p.branch===9)!.stars.push({name:'擎羊',type:'sha'});
const check=(year:number,profile:'stem-overlays-v2'|'fixed-natal'='stem-overlays-v2')=>
  annualReading(geng,year,profile).ruleTraces.find(r=>r.ruleId==='QS3-ANNUAL-GENG-EXAMPLE')!;
assert.equal(check(2030).status,'MATCH'); // 庚戌，流祿申、羊酉、陀未
assert.equal(check(2031).status,'REJECTED');
assert.equal(check(2030,'fixed-natal').status,'PARTIAL'); // natal facts available, timed star unavailable
assert.equal(check(2030,'fixed-natal').required.at(-1)?.state,'UNKNOWN');

// In 巳, natal 七杀 at 酉 is in trine. 庚-year 羊酉 / 陀未 is not all in 冲照.
// For 壬 year, 羊子 / 陀戌 are both in triad/opposition to 午. Explicit 三曜 counter yields CONFLICT.
const guarded=structuredClone(a);
guarded.mingGongBranch=6;
for(const name of ['七杀','紫微','天相','禄存']) {
  for(const p of guarded.palaces) p.stars=p.stars.filter(s=>s.name!==name);
  guarded.palaces.find(p=>p.branch===10)!.stars.push({ name,type:name==='禄存'?'lucky':'major' });
}
const guardedRule=annualReading(guarded,2032).ruleTraces.find(t=>t.ruleId==='QS3-ANNUAL-QISHA')!;
assert.equal(guardedRule.status,'CONFLICT');
assert.equal(guardedRule.counters[0].state,'PASS');
assert.equal(natalReading(a).inference.traces.find(t=>t.ruleId==='QS-V3-WUTAN-WEALTH'
  &&a.palaces.find(p=>p.branch===t.targetBranch)?.name==='财帛')?.status,'REJECTED');
const years=Array.from({length:24},(_,i)=>2012+i);
const left=years.map(y=>annualReading(a,y)),right=years.map(y=>annualReading(b,y));
const diff=compareCandidates(a,b,left,right);
assert.equal(diff.annual.length,24);
assert.deepEqual(compareCandidates(a,a,left,left).traditionalDifferentiatingYears,[]);
assert.ok(diff.annual.every(y=>y.structureDiffers&&!y.distinguishesEmpirically));
assert.ok(!JSON.stringify(blindYears(left,2026)).includes('palaceBranch'));
assert.equal(blindYears(left,2026).length,15);
console.log('V2 independent horoscope parity, chronology, scope, counterevidence, difference and blind export passed');
