import { infer, type Interpretation, type Layer } from '../engine';
import { evaluateTiming, type EventDomain } from '../temporal';
import { buildDynamicFrame, spatialRelation, transformPaths, type TimingProfile } from '../dynamic';
import { RULE_SCHOOL } from '../rules';
import type { ZiweiChart } from '../../types';
import { DOMAIN_PROFILES, V3_NATAL_RULES, type DomainId, type DomainProfile } from './domains';
import { relationshipGraph, type RelationshipGraph } from './graph';

export const INTERPRETATION_VERSION='quanshu-composite-v3';
export const COMPOSITE_MODEL={
  id:'V3-COINCIDENT-HUA', version:'1', school:RULE_SCHOOL, evidenceType:'EDITORIAL_INFERENCE',
  requiredConditions:['本命已核验条目完整命中且无同题冲突','条目落在该领域允许综合的宫位','大限及流年各有不同起干所化的禄、权或科，皆落本命前提同支'],
  supportingConditions:['三合的禄、权或科保留供审查，不能代替同支的必要条件'],
  weakeningConditions:['大小层羊陀或本命煞曜入同支、三合、对宫可供审查，不足以单独逆转'],
  exclusionConditions:['两层引用同一底层起干、化象、星及落点事实时不能充当跨层双证据'],
  exceptions:['任一本命、大限或流年忌同支或对冲时，登记相反证据和冲突，暂停综合解释',
    '要求的四化或反证落点未知时，已有支持仅为部分证据'],
  limitations:['工程组合假设，不属于古籍触发规则','没有现实事件时间、诊断、概率或吉凶总分'],
} as const;

const malefic=new Set(['擎羊','陀罗','火星','铃星','天空','地空','地劫']);
const relevant=(branch:number,target:number,wide=false)=>{
  const r=spatialRelation(branch,target);
  return r==='same'||r==='opposite'||(wide&&r==='trine');
};
type Path=RelationshipGraph['transformations'][number];
const uniqPaths=(paths:Path[])=>[...new Set(paths.map(p=>p.evidenceId))].sort();

function natalIdentity(chart:ZiweiChart) {
  return JSON.stringify([chart.mingGongBranch,chart.shenGongBranch,chart.lunarInfo.yearStem,
    chart.calculationProfile,chart.palaces.map(p=>[p.branch,p.name,p.stars])]);
}
export function natalInterpretation(chart:ZiweiChart) {
  if(chart.calculationProfile?.brightnessSchool!=='QS') throw new Error('UNKNOWN: incompatible V3 school profile');
  return {...infer(chart,V3_NATAL_RULES,RULE_SCHOOL,'natal',transformPaths(chart,'natal',chart.lunarInfo.yearStem,null)),
    chartIdentity:natalIdentity(chart)};
}

function natalForDomain(natal:Interpretation,domain:DomainProfile) {
  const topics:readonly string[]=domain.topics;
  return natal.conclusions.filter(c=>topics.includes(c.topic)).map(c=>({
    ...c,traceIds:natal.traces.filter(t=>t.targetBranch===c.branch&&
      V3_NATAL_RULES.some(r=>r.id===t.ruleId&&r.result.topic===c.topic)).map(t=>t.ruleId),
  }));
}

export function composeAt(graph:RelationshipGraph,branch:number,citations:readonly string[]) {
  const paths=graph.transformations;
  const typed=paths.filter(p=>p.type!=='忌');
  const direct=(layer:Layer)=>typed.filter(p=>p.layer===layer&&p.targetBranch===branch);
  const decade=direct('decade'), annual=direct('annual');
  const combinations=decade.flatMap(d=>annual.filter(a=>a.evidenceId!==d.evidenceId)
    .map(a=>({decade:d.evidenceId,annual:a.evidenceId})));
  const counter=paths.filter(p=>p.type==='忌'&&p.targetBranch!==null&&relevant(branch,p.targetBranch));
  const unknownPaths=paths.filter(p=>p.targetBranch===null&&
    (p.type==='忌'||p.layer==='decade'||p.layer==='annual'));
  const missing=[
    ...(['decade','annual'] as const).filter(layer=>!paths.some(p=>p.layer===layer)).map(layer=>'MISSING_'+layer),
    ...unknownPaths.map(p=>'UNRESOLVED_'+p.layer+'_'+p.type),
  ];
  const nearby=typed.filter(p=>p.targetBranch!==null&&spatialRelation(branch,p.targetBranch)==='trine');
  const status=combinations.length
    ?counter.length?'CONFLICT':missing.length?'PARTIAL':'MATCH'
    :missing.length?'UNKNOWN':'REJECTED';
  const weakening=graph.palaces.filter(p=>relevant(branch,p.branch,true)).flatMap(p=>[
    ...p.actual.filter(s=>malefic.has(s.name)).map(s=>({layer:'natal',star:s.name,branch:p.branch})),
    ...p.moving.filter(s=>malefic.has(s.name)).map(s=>({layer:s.layer,star:s.name,branch:p.branch})),
  ]);
  return {ruleId:COMPOSITE_MODEL.id,evidenceType:COMPOSITE_MODEL.evidenceType,branch,
    natalRuleIds:citations,status,combinations,supportEvidenceIds:uniqPaths([...decade,...annual]),
    enhancingEvidenceIds:uniqPaths(nearby),counterEvidenceIds:uniqPaths(counter),weakening,missing,
    conditions:[{condition:'DECADE_SAME_BRANCH',passed:decade.length>0},
      {condition:'ANNUAL_SAME_BRANCH',passed:annual.length>0},
      {condition:'DISTINCT_EVIDENCE',passed:combinations.length>0}],
  };
}

type TimingTrace=ReturnType<typeof evaluateTiming>['traces'][number];
function evaluateDomain(profile:DomainProfile,graph:RelationshipGraph,natal:Interpretation,temporal:TimingTrace[]) {
  const anchorNames:readonly string[]=profile.anchors;
  const synthesisNames:readonly string[]=profile.synthesisAt;
  const channels=graph.palaces.filter(p=>anchorNames.includes(p.natal)).map(p=>({
    branch:p.branch,palace:p.natal,labels:[p.natal,p.decade,p.annual],
    links:{natal:spatialRelation(p.branch,graph.roots.natal),
      decade:graph.roots.decade===null?null:spatialRelation(p.branch,graph.roots.decade),
      annual:spatialRelation(p.branch,graph.roots.annual)},
    geometry:p.geometry,flanks:p.flanks,actualStars:p.actual.map(s=>s.name),borrowed:p.borrowed,
    fourHua:[...new Set(graph.transformations.filter(t=>t.targetBranch!==null&&relevant(p.branch,t.targetBranch,true))
      .map(t=>t.evidenceId))],majorSha:p.actual.filter(s=>malefic.has(s.name)).map(s=>s.name),
    moving:p.moving,
  }));
  const staticContext=natalForDomain(natal,profile);
  const timing=temporal.filter(t=>t.domains.some(d=>d===profile.id));
  const traditional=timing.filter(t=>t.evidenceLevel==='TEXT_CLAUSE');
  const supported=traditional.filter(t=>t.status==='MATCH');
  const opposed=traditional.filter(t=>t.status==='CONFLICT');
  const flanking=supported.some(t=>t.ruleId==='QS3-ANNUAL-SHANGSHI')
    ?graph.palaces.find(p=>p.branch===graph.roots.natal)?.actual.filter(s=>['紫微','天同','天梁','贪狼'].includes(s.name))
      .map(s=>({layer:'natal',branch:graph.roots.natal,star:s.name,
        reason:'卷三列此星为可能解救条件。组合要求、月日和小限未核定。'}))??[]
    :[];
  const editorial=timing.filter(t=>t.evidenceLevel==='EDITORIAL_LINK');
  const composites=staticContext.filter(c=>c.status==='MATCH'&&channels.some(channel=>channel.branch===c.branch&&synthesisNames.includes(channel.palace)))
    .map(c=>composeAt(graph,c.branch,c.alternatives.flatMap(a=>a.ruleIds)));
  const reasons:string[]=[];
  if(!staticContext.length&&!traditional.length) reasons.push('NO_VERIFIED_DOMAIN_RULE');
  if(traditional.length&&!supported.length&&traditional.every(t=>t.status==='REJECTED')) reasons.push('TEMPORAL_CONDITIONS_NOT_MET');
  if(staticContext.length&&!staticContext.some(c=>c.status==='MATCH')&&staticContext.every(c=>c.status!=='CONFLICT')
    &&staticContext.every(c=>c.traceIds.every(id=>natal.traces.some(t=>t.ruleId===id&&t.targetBranch===c.branch&&t.status==='REJECTED')))) {
    reasons.push('NATAL_CONDITIONS_NOT_MET');
  }
  if(traditional.some(t=>t.status==='UNKNOWN'||t.status==='PARTIAL')
    ||composites.some(t=>t.status==='UNKNOWN'||t.status==='PARTIAL')
    ||staticContext.some(c=>natal.traces.some(t=>t.targetBranch===c.branch&&c.traceIds.includes(t.ruleId)&&
      (t.status==='UNKNOWN'||t.status==='PARTIAL'||t.status==='UNVERIFIED')))) reasons.push('REQUIRED_EVIDENCE_MISSING');
  const traditionalConflict=opposed.length>0||new Set(supported.map(t=>t.signal).filter(s=>s!=='context')).size>1;
  if(traditionalConflict) reasons.push('TRADITIONAL_COUNTER_OR_CONFLICT');
  if(composites.some(t=>t.status==='CONFLICT')) reasons.push('EDITORIAL_COUNTER_OR_CONFLICT');
  if(staticContext.some(c=>c.status==='CONFLICT')) reasons.push('NATAL_CONFLICT');
  if(staticContext.some(c=>c.status==='MATCH')&&!composites.some(t=>t.status==='MATCH')) reasons.push('NATAL_CONTEXT_WITHOUT_CONFIRMED_COMPOSITE');
  if(!synthesisNames.length) reasons.push('NO_IMPLEMENTED_DOMAIN_SYNTHESIS');
  const traditionalStatus=traditionalConflict?'CONFLICT':supported.length?'TRADITIONAL_CONTEXT'
    :staticContext.some(c=>c.status==='CONFLICT')?'CONFLICT':staticContext.some(c=>c.status==='MATCH')?'NATAL_CONTEXT':'UNKNOWN';
  const editorialStatus=composites.some(t=>t.status==='CONFLICT')?'CONFLICT'
    :composites.some(t=>t.status==='MATCH')?'COMPOSITE_MATCH':'UNKNOWN';
  return {id:profile.id,label:profile.label,anchors:channels,natal:staticContext,traditionalStatus,editorialStatus,
    traditionalSupport:supported.map(t=>t.ruleId),traditionalCounter:opposed.map(t=>t.ruleId),
    traditionalWeakening:flanking,
    legacyEditorial:editorial.map(t=>({ruleId:t.ruleId,status:t.status})),
    temporalConditions:timing.map(t=>({ruleId:t.ruleId,status:t.status})),
    composites,reasons,boundary:profile.boundary,
    unavailable:Object.entries(graph.layers).filter(([,l])=>l.status!=='COMPUTED')
      .map(([layer,l])=>({layer,...l})),
    concreteEvent:{status:'UNKNOWN',reason:'NO_VERIFIED_OBSERVABLE_EVENT_PREDICATE'} as const};
}

export function interpretYear(chart:ZiweiChart,natal:ReturnType<typeof natalInterpretation>,year:number,profile:TimingProfile,asOf:string) {
  if(natal.school!==RULE_SCHOOL || natal.layer!=='natal' || natal.chartIdentity!==natalIdentity(chart)) {
    throw new Error('incompatible natal rule profile or chart');
  }
  const frame=buildDynamicFrame(chart,year,profile,asOf);
  const graph=relationshipGraph(chart,frame);
  const {traces}=evaluateTiming(chart,frame,natal);
  const domains=DOMAIN_PROFILES.map(d=>evaluateDomain(d,graph,natal,traces));
  return {year,frame,graph,temporalRules:traces,domains};
}

export type V3Year=ReturnType<typeof interpretYear>;
export type DomainInterpretation=V3Year['domains'][number];
export const domainOf=(year:V3Year,id:DomainId|EventDomain)=>year.domains.find(d=>d.id===id)!;
