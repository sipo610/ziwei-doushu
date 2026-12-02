import type { ZiweiChart } from '../../types';
import { type Interpretation } from '../engine';
import { type V3Year } from './inference';

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function split(a:readonly string[],b:readonly string[]) {
  const unique=(values:readonly string[])=>[...new Set(values)].sort();
  return {common:unique(a.filter(x=>b.includes(x))),onlyA:unique(a.filter(x=>!b.includes(x))),
    onlyB:unique(b.filter(x=>!a.includes(x)))};
}
export function compareInterpretations(a:ZiweiChart,b:ZiweiChart,na:Interpretation,nb:Interpretation,left:V3Year[],right:V3Year[]) {
  if(na.school!==nb.school||!same(a.calculationProfile,b.calculationProfile)||left.length!==right.length||left.some((row,i)=>row.year!==right[i].year
    ||row.frame.timingProfile!==right[i].frame.timingProfile||!same(row.frame.period,right[i].frame.period))) {
    throw new Error('incompatible candidate configurations');
  }
  const fields=['wuxingJu','mingGongBranch','shenGongBranch','mingZhu','shenZhu','ziweiPos','daXians'] as const;
  const natalHits=(x:Interpretation)=>x.conclusions.filter(c=>c.status==='MATCH')
    .flatMap(c=>c.alternatives.flatMap(h=>h.ruleIds));
  const byBranch=a.palaces.map(p=>{
    const q=b.palaces.find(k=>k.branch===p.branch)!;
    return {branch:p.branch,natalLabels:[p.name,q.name],actual:split(p.stars.map(s=>s.name),q.stars.map(s=>s.name)),
      identicalDetails:same(p.stars,q.stars)};
  }).sort((a,b)=>a.branch-b.branch);
  const years=left.map((row,i)=>{
    const peer=right[i];
    const domains=row.domains.map((domain,j)=>{
      const other=peer.domains[j];
      const classic=split(domain.traditionalSupport,other.traditionalSupport);
      const caveat=split(domain.traditionalCounter,other.traditionalCounter);
      const matched=(d:typeof domain)=>d.composites.filter(c=>c.status==='MATCH')
        .flatMap(c=>c.natalRuleIds.map(id=>c.ruleId+':'+id));
      const editorial=split(matched(domain),matched(other));
      const comparable=domain.traditionalStatus!=='CONFLICT'&&other.traditionalStatus!=='CONFLICT';
      const opposite=comparable?row.temporalRules.filter(t=>domain.traditionalSupport.includes(t.ruleId)&&t.signal!=='context')
        .flatMap(t=>peer.temporalRules.filter(u=>other.traditionalSupport.includes(u.ruleId)&&u.signal!=='context'&&u.signal!==t.signal)
          .map(u=>({a:t.ruleId,b:u.ruleId}))):[];
      return {id:domain.id,classic,caveat,editorial,opposite,
        traditionalStates:{a:domain.traditionalStatus,b:other.traditionalStatus},
        editorialStates:{a:domain.editorialStatus,b:other.editorialStatus},
        distinguishesText:comparable&&(classic.onlyA.length>0||classic.onlyB.length>0)};
    });
    const pathKey=(entry:V3Year)=>entry.graph.transformations.map(p=>p.layer+':'+p.type+':'+p.evidenceId);
    return {year:row.year,period:row.frame.period,roots:{a:row.frame.roots,b:peer.frame.roots},
      decades:{a:row.frame.decade,b:peer.frame.decade},
      transformations:split(pathKey(row),pathKey(peer)),
      placementsChanged:row.frame.placements.filter((p,n)=>!same(p,peer.frame.placements[n])).map(p=>p.branch),
      domains,distinguishesText:domains.some(d=>d.distinguishesText),
      distinguishesEditorial:domains.some(d=>d.editorial.onlyA.length||d.editorial.onlyB.length)};
  });
  return {natalFields:fields.map(key=>({key,a:a[key],b:b[key],identical:same(a[key],b[key])})),byBranch,
    natalRules:split(natalHits(na),natalHits(nb)),
    birthTransforms:years[0]?{
      common:years[0].transformations.common.filter(x=>x.startsWith('natal:')),
      onlyA:years[0].transformations.onlyA.filter(x=>x.startsWith('natal:')),
      onlyB:years[0].transformations.onlyB.filter(x=>x.startsWith('natal:')),
    }:null,years,empiricalConclusion:'NOT_TESTABLE_NO_OBSERVABLE_PREDICATES'};
}
export type V3Comparison=ReturnType<typeof compareInterpretations>;
