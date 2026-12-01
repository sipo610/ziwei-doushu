import type { ZiweiChart } from '../types';
import { natalReading,type annualReading } from './report';

export type AnnualRecord=ReturnType<typeof annualReading>;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const split=<T extends string>(a:readonly T[],b:readonly T[])=>({
  common:[...new Set(a.filter(x=>b.includes(x)))].sort(),
  onlyA:[...new Set(a.filter(x=>!b.includes(x)))].sort(),
  onlyB:[...new Set(b.filter(x=>!a.includes(x)))].sort(),
});
function annualSignature(row:AnnualRecord) {
  return row.ruleMatches
    .filter(t=>t.evidenceLevel==='TEXT_CLAUSE'&&t.signal!=='context'&&t.domains.length)
    .flatMap(t=>t.domains.map(domain=>`${domain}:${t.signal}:${t.ruleId}`));
}

export function compareCandidates(a:ZiweiChart,b:ZiweiChart,left:AnnualRecord[],right:AnnualRecord[]) {
  if(left.length!==right.length||left.some((row,i)=>row.year!==right[i].year
    ||row.timingProfile!==right[i].timingProfile||!same(row.period,right[i].period))) throw new Error('candidate runs are not comparable');
  const fields = ['lunarInfo','wuxingJu','wuxingJuName','mingGongBranch','shenGongBranch','ziweiPos','yinYangGender','mingZhu','shenZhu','daXians'] as const;
  const natal = fields.map(key=>({key,identical:same(a[key],b[key]),a:a[key],b:b[key]}));
  const hits=(chart:ZiweiChart)=>natalReading(chart).inference.conclusions.filter(c=>c.status==='MATCH')
    .flatMap(c=>c.alternatives.flatMap(a=>a.ruleIds));
  const natalMatches=split(hits(a),hits(b));
  const byBranch=a.palaces.map(p=>{
    const q=b.palaces.find(other=>other.branch===p.branch)!;
    return {branch:p.branch,
      palaceAssignment:{a:p.name,b:q.name,identical:p.name===q.name},
      physicalStars:split(p.stars.map(s=>s.name),q.stars.map(s=>s.name)),
      detailsIdentical:same(p.stars,q.stars)};
  }).sort((a,b)=>a.branch-b.branch);
  const annual=left.map((row,i)=>{
    const other=right[i];
    const rules=split(row.ruleMatches.map(t=>t.ruleId),other.ruleMatches.map(t=>t.ruleId));
    const evidence=split(annualSignature(row),annualSignature(other));
    const opposed=row.domains.flatMap(domain=>{
      const peer=other.domains.find(d=>d.domain===domain.domain)!;
      const signals=(x:AnnualRecord)=>x.ruleMatches.filter(t=>t.domains.includes(domain.domain)&&t.signal!=='context');
      const aSignals=signals(row),bSignals=signals(other);
      const pairs=aSignals.flatMap(left=>bSignals.filter(right=>left.signal!==right.signal).map(right=>({
        a:left.ruleId,b:right.ruleId,domain:peer.domain,
        evidence:left.evidenceLevel==='TEXT_CLAUSE'&&right.evidenceLevel==='TEXT_CLAUSE'
          ?'TRADITIONAL_ONLY':'INCLUDES_EDITORIAL',
      })));
      return pairs;
    });
    return {year:row.year,period:row.period,roots:{a:row.roots,b:other.roots},
      structureDiffers:!same(row.placements,other.placements)||!same(row.paths,other.paths)||!same(row.starTracks,other.starTracks),
      rules,evidence,opposed,distinguishesTradition:evidence.onlyA.length+evidence.onlyB.length>0,
      distinguishesEmpirically:false};
  });
  return {natal,natalMatches,byBranch,annual,
    traditionalDifferentiatingYears:annual.filter(y=>y.distinguishesTradition).map(y=>y.year),
    nonDifferentiatingYears:annual.filter(y=>!y.distinguishesTradition).map(y=>y.year),
    empiricalRanking:'NOT_ESTIMABLE_FROM_TRADITIONAL_ASSOCIATIONS'};
}

export function blindYears(rows: AnnualRecord[], throughYear:number) {
  return rows.filter(y=>y.year<=throughYear).map(y=>({
    year:y.year, start:y.period.start, endExclusive:y.period.endExclusive,windowStatus:y.period.status,
    traditionalChannels:y.domains.map(d=>({domain:d.domain,
      ruleIds:y.ruleMatches.filter(t=>t.evidenceLevel==='TEXT_CLAUSE'&&t.signal!=='context'&&t.domains.includes(d.domain)).map(t=>t.ruleId),
      conflict:y.ruleTraces.some(t=>t.evidenceLevel==='TEXT_CLAUSE'&&t.status==='CONFLICT'&&t.domains.includes(d.domain)),
      prediction:'UNKNOWN',
    })),
  }));
}
