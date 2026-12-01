import type { SiHua, StarBrightness, ZiweiChart } from '../types';
import type { Interpretation, Layer, Source } from './engine';
import { geometry, spatialRelation, type DynamicFrame, type MovingStar, type SpatialRelation } from './dynamic';
import { classic, RULE_SCHOOL } from './rules';

export const EVENT_DOMAINS = ['education','career','wealth','debt-loss','family','property','relationships','health-injury','social','wellbeing'] as const;
export type EventDomain = typeof EVENT_DOMAINS[number];
type Anchor = { root:Layer } | { natalPalace:string };
type Relation = Exclude<SpatialRelation,'none'>;
type Condition =
  | { kind:'roots'; a:Layer; b:Layer; allowed:Relation[] }
  | { kind:'natal-stem'; stem:number }
  | { kind:'branch'; anchor:Anchor; branch:number }
  | { kind:'star'; anchor:Anchor; star:string; relations:Relation[]; brightness?:StarBrightness[] }
  | { kind:'moving'; layer:MovingStar['layer']; anchor:Anchor; star:MovingStar['name']; relations:Relation[] }
  | { kind:'transform'; layer:Layer; hua:SiHua; anchor:Anchor; relations:Relation[] }
  | { kind:'natal-match'; ruleId:string; anchor:Anchor }
  | { kind:'flanked'; anchor:Anchor; pair:[string,string] }
  | { kind:'all'; conditions:Condition[] };
export interface TemporalRule {
  id:string;
  school:typeof RULE_SCHOOL;
  layer:'annual'|'decade';
  source:Source;
  evidenceLevel:'TEXT_CLAUSE'|'EDITORIAL_LINK';
  interpretation:string;
  limitations:string[];
  prerequisites:readonly Condition[];
  required:readonly Condition[];
  excluded:readonly Condition[];
  counters:readonly Condition[];
  domains:EventDomain[];
  signal:'context'|'support'|'pressure';
}
const vol3='https://zh.wikisource.org/wiki/紫微斗數全書/卷三';
const natal={root:'natal'} as const;
const decade={root:'decade'} as const;
const annual={root:'annual'} as const;
const natalPalace=(name:string):Anchor=>({natalPalace:name});
const star=(anchor:Anchor,name:string,relations:Relation[]=['same']):Condition=>({kind:'star',anchor,star:name,relations});
const moving=(anchor:Anchor,name:MovingStar['name'],relations:Relation[]):Condition=>({kind:'moving',layer:'annual',anchor,star:name,relations});
const roots=(a:Layer,b:Layer,allowed:Relation[]):Condition=>({kind:'roots',a,b,allowed});
const base={school:RULE_SCHOOL,layer:'annual',prerequisites:[],excluded:[],counters:[],evidenceLevel:'TEXT_CLAUSE'} as const;
const ALLIED:Relation[]=['same','trine'];
const caution=['只登记可操作化的文献分句','小限、诸吉曜众及后续加减条件未穷尽','不产生现实事件预测'];
const linkSource:Source={kind:'engineering',title:'V2 年度关联约定',version:'1',locator:'DYNAMIC_LIMITS_SPEC.md · 年度关联',
  url:null,original:null,verification:'DOCUMENTED_METHOD'};
export const TEMPORAL_RULES:readonly TemporalRule[]=[
  {...base,id:'QS3-YEAR-DECADE-MEET',source:classic('卷三·論二限太歲吉凶','大限逢太歲吉凶何如',vol3),
    required:[roots('decade','annual',['same'])],domains:[],signal:'context',
    interpretation:'大限命与太岁同支，进入经典要求进一步参看之情形。',limitations:caution},
  {...base,id:'QS3-YEAR-DECADE-OPPOSE',source:classic('卷三·論二限太歲吉凶','又看太歲沖大限小限',vol3),
    required:[roots('decade','annual',['opposite'])],domains:[],signal:'context',
    interpretation:'太岁冲大限命支。',limitations:caution},
  {...base,id:'QS3-TAISUI-BIRTH-MING',source:classic('卷三·論流年太歲吉凶星殺','太歲在命宮行者禍福尤緊',vol3),
    required:[roots('natal','annual',['same'])],domains:[],signal:'context',
    interpretation:'太岁与本命命宫同支。三方与对照需单独参看。',limitations:caution},
  {...base,id:'QS3-ANNUAL-QISHA',source:classic('卷三·論七殺重逢','命中三合原有七殺守照，而流年又遇流羊流陀沖照',vol3),
    required:[star(natal,'七杀',ALLIED),moving(natal,'擎羊',['opposite','trine']),moving(natal,'陀罗',['opposite','trine'])],
    counters:[{kind:'all',conditions:['紫微','天相','禄存'].map(n=>star(natal,n,ALLIED))}],
    domains:['health-injury'],signal:'pressure',interpretation:'记录七杀和流羊陀的冲照组合，不指向具体损伤。',
    limitations:[...caution,'以两颗均入冲照为窄口径，三曜齐会只作明确反证，不推断其余吉凶条件。']},
  {...base,id:'QS3-ANNUAL-GENG-EXAMPLE',source:classic('卷三·論羊陀迭並','流羊在酉，流陀在未',vol3),
    prerequisites:[{kind:'natal-stem',stem:6},{kind:'branch',anchor:natal,branch:3}],
    required:[star(natal,'擎羊',['opposite']),moving(natal,'擎羊',['opposite']),moving(natal,'陀罗',['trine'])],
    domains:['health-injury'],signal:'pressure',interpretation:'命卯的庚生年原例，逐一复核羊陀位置。',
    limitations:[...caution,'仅实现原文有明示干支的例子；不推广为所有羊陀迭并。']},
  {...base,id:'QS3-ANNUAL-SHANGSHI',source:classic('卷三·論大限十年禍福何如','怕行天傷天使夾地',vol3),
    required:[{kind:'flanked',anchor:annual,pair:['天伤','天使']}],domains:['health-injury'],signal:'pressure',
    interpretation:'太岁所在支被天伤、天使分夹。记录传统警示关联。',
    limitations:[...caution,'左右各须一曜；不会推导事故、伤亡、疾病或医学结论。']},
  {...base,id:'QS3-DECADE-KONGJIE',layer:'decade',source:classic('卷三·論大限十年禍福何如','怕行天空地劫之地',vol3),
    required:[star(decade,'天空'),star(decade,'地劫')],domains:['wealth','debt-loss'],signal:'pressure',
    interpretation:'大限命宫同见天空、地劫；全章将煞曜作为风险参项。',
    limitations:[...caution,'两曜同宫是本实现保守子集；债务为现代领域标签，原句没有债务断言。']},
  {...base,id:'V2-HOME-NATAL-ANNUAL',source:linkSource,evidenceLevel:'EDITORIAL_LINK',
    required:[{kind:'natal-match',ruleId:'QS-V3-WUTAN-WEALTH',anchor:natalPalace('田宅')},
      roots('annual','decade',['same','trine','opposite']),
      {kind:'transform',layer:'annual',hua:'禄',anchor:natalPalace('田宅'),relations:['same']}],
    counters:[{kind:'transform',layer:'decade',hua:'忌',anchor:natalPalace('田宅'),relations:['same','opposite']}],
    domains:['property','wealth'],signal:'support',
    interpretation:'将已核验的本命田宅条目与流年化禄及岁限交会关联，供差异筛查。',
    limitations:['这条联结是工程筛查约定，原文没有年度触发公式','不得作为盲测中现实预测或传统验证条目。']},
];

const STATIC_DOMAINS:Record<string,EventDomain[]>={
  'QS-V3-WUTAN-WEALTH':['wealth','property'],
  'QS-V2-TONG-WEALTH':['wealth'],
  'QS-V2-TONG-HEALTH':['health-injury'],
  'QS-V2-HOME-TIANFU':['property'],
  'QS-V2-CAREER-SUN':['career'],
  'QS-V2-COUPLE-TONGLIANG':['relationships'],
  'QS-V2-SPIRIT-WUPO':['wellbeing'],
  'QS-V3-CAREER-SUNCHANG':['career','education'],
};
type Verdict='PASS'|'FAIL'|'UNKNOWN';
interface Check { condition:Condition;state:Verdict; detail:unknown }
const equality=(value:boolean):Verdict=>value?'PASS':'FAIL';
function anchorBranch(chart:ZiweiChart,frame:DynamicFrame,anchor:Anchor):number|null {
  return 'root' in anchor?frame.roots[anchor.root]:chart.palaces.find(p=>p.name===anchor.natalPalace)?.branch??null;
}
function evaluate(chart:ZiweiChart,frame:DynamicFrame,natal:Interpretation,c:Condition):Check {
  const out=(state:Verdict,detail:unknown):Check=>({condition:c,state,detail});
  if(c.kind==='roots') {
    const a=frame.roots[c.a],b=frame.roots[c.b];
    if(a===null||b===null) return out('UNKNOWN',{a,b});
    const relation=spatialRelation(a,b);
    return out(equality(c.allowed.includes(relation as Relation)),{a,b,relation});
  }
  if(c.kind==='natal-stem') return out(equality(chart.lunarInfo.yearStem===c.stem),chart.lunarInfo.yearStem);
  if(c.kind==='all') {
    const children=c.conditions.map(n=>evaluate(chart,frame,natal,n));
    return out(children.some(n=>n.state==='FAIL')?'FAIL':children.some(n=>n.state==='UNKNOWN')?'UNKNOWN':'PASS',children);
  }
  const anchor=anchorBranch(chart,frame,c.anchor);
  if(anchor===null) return out('UNKNOWN',null);
  if(c.kind==='branch') return out(equality(anchor===c.branch),anchor);
  if(c.kind==='natal-match') {
    const trace=natal.traces.find(t=>t.ruleId===c.ruleId&&t.targetBranch===anchor);
    const conclusion=natal.conclusions.find(t=>t.branch===anchor&&t.alternatives.some(a=>a.ruleIds.includes(c.ruleId)));
    return out(!trace||trace.status==='UNKNOWN'||trace.status==='PARTIAL'||trace.status==='UNVERIFIED'||conclusion?.status==='CONFLICT'?'UNKNOWN':
      equality(trace.status==='MATCH'&&conclusion?.status==='MATCH'),{anchor,traceStatus:trace?.status,conclusionStatus:conclusion?.status});
  }
  if(c.kind==='flanked') {
    const before=(anchor+11)%12,after=(anchor+1)%12;
    const contains=(branch:number,star:string)=>chart.palaces.find(p=>p.branch===branch)?.stars.some(s=>s.name===star);
    const [a,b]=c.pair;
    const first=[contains(before,a),contains(after,b)], second=[contains(before,b),contains(after,a)];
    return out(equality(first.every(Boolean)||second.every(Boolean)),{anchor,before,after,first,second});
  }
  if(c.kind==='transform') {
    const path=frame.transforms[c.layer].paths.find(p=>p.type===c.hua);
    if(!path||path.targetBranch===null) return out('UNKNOWN',{anchor,path,status:frame.transforms[c.layer].status});
    const relation=spatialRelation(anchor,path.targetBranch);
    return out(equality(c.relations.includes(relation as Relation)),{anchor,path,relation});
  }
  if(c.kind==='moving') {
    const track=frame.starTracks.find(t=>t.name===c.star&&t.layer===c.layer);
    if(!track) return out('UNKNOWN',{anchor,profile:frame.timingProfile});
    const relation=spatialRelation(anchor,track.branch);
    return out(equality(c.relations.includes(relation as Relation)),{anchor,track,relation});
  }
  const found=chart.palaces.flatMap(p=>p.stars.filter(s=>s.name===c.star).map(s=>({
    branch:p.branch,brightness:s.brightnessRaw??null,relation:spatialRelation(anchor,p.branch),
  }))).filter(p=>c.relations.includes(p.relation as Relation));
  if(found.length!==1) return out(found.length?'UNKNOWN':'FAIL',{anchor,found});
  if(c.brightness&&!found[0].brightness) return out('UNKNOWN',{anchor,found});
  return out(equality(!c.brightness||c.brightness.includes(found[0].brightness!)),{anchor,found});
}

export function evaluateTiming(chart:ZiweiChart,frame:DynamicFrame,natal:Interpretation) {
  const traces=TEMPORAL_RULES.map(rule=>{
    const checks=(conditions:readonly Condition[])=>conditions.map(c=>evaluate(chart,frame,natal,c));
    const prerequisites=checks(rule.prerequisites), required=checks(rule.required),
      excluded=checks(rule.excluded), counters=checks(rule.counters);
    const positives=[...prerequisites,...required];
    const status:'UNVERIFIED'|'REJECTED'|'CONFLICT'|'PARTIAL'|'UNKNOWN'|'MATCH'=rule.source.verification==='UNVERIFIED'?'UNVERIFIED':
      positives.some(c=>c.state==='FAIL')||excluded.some(c=>c.state==='PASS')?'REJECTED':
      counters.some(c=>c.state==='PASS')&&positives.every(c=>c.state==='PASS')?'CONFLICT':
      [...positives,...excluded,...counters].some(c=>c.state==='UNKNOWN')
        ? positives.some(c=>c.state==='PASS')?'PARTIAL':'UNKNOWN':'MATCH';
    return {ruleId:rule.id,layer:rule.layer,status,evidenceLevel:rule.evidenceLevel,
      signal:rule.signal,domains:rule.domains,source:rule.source,interpretation:rule.interpretation,limitations:rule.limitations,
      prerequisites,required,excluded,counters};
  });
  const domains=EVENT_DOMAINS.map(domain=>{
    const context=traces.filter(t=>t.domains.includes(domain));
    const traditional=context.filter(t=>t.evidenceLevel==='TEXT_CLAUSE'&&t.status==='MATCH');
    const editorial=context.filter(t=>t.evidenceLevel==='EDITORIAL_LINK'&&t.status==='MATCH');
    const conflict=context.some(t=>t.status==='CONFLICT')||new Set(traditional.map(t=>t.signal)).size>1;
    const natalContext=natal.conclusions.filter(c=>c.status==='MATCH').flatMap(c=>c.alternatives.flatMap(a=>a.ruleIds
      .filter(id=>STATIC_DOMAINS[id]?.includes(domain)).map(id=>({id,branch:c.branch,geometry:geometry(c.branch)}))));
    return {domain,status:conflict?'CONFLICT':traditional.length?'TRADITIONAL_ASSOCIATION':
      editorial.length?'EDITORIAL_ASSOCIATION':natalContext.length?'NATAL_CONTEXT_ONLY':'UNKNOWN',
      traditional:traditional.map(t=>t.ruleId),editorial:editorial.map(t=>t.ruleId),natalContext,
      concretePrediction:'UNKNOWN' as const};
  });
  return {traces,domains};
}
