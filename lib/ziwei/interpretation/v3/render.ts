import { BRANCHES, STEMS } from '../../constants';
import type { ZiweiChart } from '../../types';
import type { Interpretation, TransformPath } from '../engine';
import { palaceReadingLine, starLabel } from '../report';
import type { V3Comparison } from './comparison';
import { INTERPRETATION_VERSION, type V3Year } from './inference';
import { geometry, spatialRelation, transformPaths, type TimingProfile } from '../dynamic';
import { smallLimitBranch } from '../../yunxian-context';

const branch=(n:number|null)=>n===null?'未知':BRANCHES[n];
const path=(t:TransformPath)=>`${STEMS[t.sourceStem]}干${t.star}化${t.type}→${branch(t.targetBranch)}`;
const statuses:Record<string,string>={HISTORICAL:'历史窗口，未做现实匹配',IN_PROGRESS:'农历年度进行中',FUTURE:'传统前瞻，未经现实验证'};
const reasons:Record<string,string>={
  NO_VERIFIED_DOMAIN_RULE:'缺少已核验的领域规则',TEMPORAL_CONDITIONS_NOT_MET:'现有运限规则条件未满足',
  NATAL_CONDITIONS_NOT_MET:'现有本命规则条件未满足',REQUIRED_EVIDENCE_MISSING:'规则所需数据或来源未确立',
  TRADITIONAL_COUNTER_OR_CONFLICT:'传统条目有反证冲突',EDITORIAL_COUNTER_OR_CONFLICT:'工程合成出现反向证据',
  NATAL_CONFLICT:'同一主题的本命规则冲突',
  NATAL_CONTEXT_WITHOUT_CONFIRMED_COMPOSITE:'仅有本命背景，跨层条件不足或受到反证',
  NO_IMPLEMENTED_DOMAIN_SYNTHESIS:'未实现该领域的跨层合成规则',
};
const evidenceLabels=(row:V3Year,ids:readonly string[])=>ids.map(id=>{
  const variants=row.graph.transformations.filter(t=>t.evidenceId===id);
  return variants.map(t=>({natal:'生年',decade:'大限',annual:'流年'}[t.layer]+' '+path(t))).join(' / ')+' ['+id+']';
}).join('、');

// 卷三〈談星要論〉及〈論流年太歲吉凶星殺〉。显示各宫实坐，
// 空宫仅指向对宫。三方与对宫仍分别可见，不能用作坐守判断。
export function readFourPalaces(chart:ZiweiChart,anchor:number) {
  const g=geometry(anchor);
  const relations=['本宫','对宫','三合','三合'];
  return [g.branch,g.opposite,...g.trines].map((b,i)=>{
    const palace=chart.palaces.find(p=>p.branch===b)!;
    const modifiers=palace.stars.filter(s=>s.type==='lucky'||s.type==='sha').map(starLabel);
    return `${relations[i]}${BRANCHES[b]}${palace.name} ${palaceReadingLine(chart,palace)}${modifiers.length?'，同宫辅煞 '+modifiers.join('、'):''}`;
  });
}

export function periodReading(chart:ZiweiChart,row:V3Year,mode:'decade'|'annual',focus?:number) {
  const {frame}=row;
  const root=frame.roots[mode];
  if(root===null) return ['当年没有可核的大限宫。'];
  const target=focus??root;
  const graph=row.graph;
  const relationNames={same:'同宫',opposite:'对照',trine:'三合',adjacent:'邻宫',none:'未会照'};
  const paths=graph.transformations.filter(p=>(mode==='annual'||p.layer!=='annual')&&p.targetBranch!==null)
    .map(p=>({p,r:spatialRelation(target,p.targetBranch!)}))
    .filter(({r})=>r==='same'||r==='opposite'||r==='trine');
  const axis=paths.map(({p,r})=>({natal:'生年',decade:'大限',annual:'岁干'}[p.layer]+' '+path(p)+'（'+relationNames[r]+'）'));
  const center=(b:number)=>BRANCHES[b]+chart.palaces.find(p=>p.branch===b)!.name;
  const lines=[
    `${mode==='annual'?'太岁':'大限'}在${center(root)}，${focus===undefined?'以其为起点':'当前查看本命'+center(target)}，连同对宫及两处三合参读。`,
    ...readFourPalaces(chart,target),
    '四化会照 '+(axis.join('；')||'本轴没有本口径可列的四化会照')+'。',
  ];
  const d=frame.roots.decade;
  if(mode==='annual') {
    const s=smallLimitBranch(chart,frame.age);
    if(s!==null) {
      lines.push('小限在'+center(s)+'，与太岁'+relationNames[spatialRelation(s,root)]
        +(d===null?'':'，与大限'+relationNames[spatialRelation(s,d)])+'。');
      const smallAxis=readFourPalaces(chart,s);
      if(s!==target) lines.push('小限三方四正 '+smallAxis.join('；')+'。');
    }
    if(d!==null) lines.push('太岁与大限'+relationNames[spatialRelation(root,d)]+'，与本命命宫'+relationNames[spatialRelation(root,frame.roots.natal)]+'。');
    const sameStar=paths.filter(({p})=>p.layer==='annual')
      .filter(({p})=>paths.some(v=>v.p.layer!=='annual'&&v.p.star===p.star));
    if(sameStar.length) lines.push('同星跨层复见 '+sameStar.map(({p})=>p.star+'（岁干化'+p.type+'）').join('、')+'。各层分别核对，不并作同一条断语。');
  }
  const hits=row.temporalRules.filter(t=>t.evidenceLevel==='TEXT_CLAUSE'&&t.status==='MATCH'&&(mode==='annual'||t.layer==='decade'));
  for(const t of hits) lines.push(t.interpretation+'〔'+t.source.locator+'〕');
  if(mode==='annual') for(const d of row.domains) if(d.traditionalWeakening.length) {
    lines.push('兼看原文另列的解救星。命宫有'+d.traditionalWeakening.map(s=>s.star).join('、')+'，作用条件不能仅凭星名定论。');
  }
  const conflicts=row.temporalRules.filter(t=>t.status==='CONFLICT'&&t.evidenceLevel==='TEXT_CLAUSE'
    &&(mode==='annual'||t.layer==='decade'));
  for(const t of conflicts) lines.push('保留相反条件 '+t.source.locator+'（'+t.ruleId+'）。');
  if(!hits.length) lines.push('上述为此期间在传统方法下的读盘重点；现有已核验分句不足以进一步定具体事件。');
  return lines;
}

const methods='方法依据为《紫微斗数全书》卷二〈安小限诀〉、卷三〈谈星要论〉〈论大限十年禍福何如〉〈论二限太岁〉及〈论流年太岁〉。庙旺采用本次 V3 明示表。';

export function renderPeriodReport(chart:ZiweiChart,rows:V3Year[],mode:'decade'|'annual') {
  const periodLabel=mode==='decade'?'大限解读':'年度解读';
  const lines=[`# ${branch(chart.birthInfo.hour)}时 · ${periodLabel}`,'',methods,'',
    '同宫和会照均用实际星位。太岁按公历所对应的农历年；小限按虚岁另列。工程组合只保留在旧 V3 证据报告。',''];
  const covered=new Set<number>();
  for(const row of rows) {
    const {period,decade}=row.frame;
    if(mode==='decade'){
      if(decade.status!=='DECADE'||covered.has(decade.branch)) continue;
      covered.add(decade.branch);
      const years=rows.filter(r=>r.frame.roots.decade===decade.branch).map(r=>r.year);
      const start=row.year-row.frame.age+decade.ageRange[0];
      const end=row.year-row.frame.age+decade.ageRange[1];
      lines.push(`## ${years[0]}–${years.at(-1)} · ${decade.ageRange.join('–')} 虚岁 · ${decade.palace}`,'',
        `整限对应农历 ${start}–${end}，本节覆盖 ${years[0]}–${years.at(-1)}。`,'');
    } else {
      lines.push(`## ${row.year} · ${statuses[period.status]??period.status}`,'',
        `农历年度 ${period.start} 至 ${period.endExclusive}（末日不含）。虚岁 ${row.frame.age}；大限 ${decade.status==='DECADE'?decade.palace+' '+decade.ageRange.join('–')+' 岁':decade.status}。`,'');
    }
    lines.push(...periodReading(chart,row,mode).flatMap((line,i)=>i===0?[line,'']:['- '+line]),'');
  }
  return lines.join('\n')+'\n';
}

export function renderNatalReport(chart:ZiweiChart,natal:Interpretation) {
  const lines=[`# ${branch(chart.birthInfo.hour)}时 · 本命解读`,'',methods,'',
    `先看命宫 ${branch(chart.mingGongBranch)}，参身宫 ${branch(chart.shenGongBranch)}。命身和宫位并参，格局需再核成立和破格条件。`,''];
  const order=['命宫','福德','迁移','财帛','官禄','田宅','父母','夫妻','疾厄','兄弟','子女','仆役'];
  for(const name of order){
    const p=chart.palaces.find(p=>p.name===name)!;
    lines.push(`## ${name}${p.branch===chart.shenGongBranch?' · 身宫':''}`,'',
      ...readFourPalaces(chart,p.branch).map(s=>'- '+s));
    for(const c of natal.conclusions.filter(c=>c.branch===p.branch&&c.status==='MATCH')){
      lines.push(...c.alternatives.map(a=>'- 文献分句 '+a.text+'〔'+a.ruleIds.join('、')+'〕'));
    }
    const rejected=natal.traces.filter(t=>t.targetBranch===p.branch&&t.status==='REJECTED');
    for(const t of rejected){
      const veto=t.excluded.filter(e=>e.state==='PASS').map(e=>e.predicate.star);
      if(t.required.every(e=>e.state==='PASS')&&veto.length) lines.push('- 组合成立于实坐层，条文取义仍被同宫'+veto.join('、')+'排除。〔'+t.source.locator+'〕');
    }
    lines.push('');
  }
  return lines.join('\n')+'\n';
}

export function renderChart(chart:ZiweiChart,profile:TimingProfile,identity:string,timeNotes:readonly string[] = []) {
  const effective=chart.lunarInfo;
  const lunar=effective.rawCalendarDate??effective;
  return [`# ${branch(chart.birthInfo.hour)}时 V3`,'',identity,'',
    `解读 ${INTERPRETATION_VERSION} · 运限 ${profile} · 农历正月初一换年。`,
    ...timeNotes,'',
    `农历 ${lunar.lunarYear} 年 ${lunar.isLeapMonth?'闰':''}${lunar.lunarMonth} 月 ${lunar.lunarDay} 日；${chart.yinYangGender} · ${chart.wuxingJuName}。`,
    ...(lunar.isLeapMonth?[`命盘采用 ${chart.calculationProfile?.leapMonth??'未知'} 归月，计算月 ${effective.lunarMonth}、计算日 ${effective.lunarDay}。`]:[]),
    `命宫 ${branch(chart.mingGongBranch)}，身宫 ${branch(chart.shenGongBranch)}，命主 ${chart.mingZhu}，身主 ${chart.shenZhu}，紫微 ${branch(chart.ziweiPos)}。`,
    `农历四柱 ${effective.fourPillarsLunar?.join(' ')??'未知'}。候选时辰中点的节气四柱 ${effective.fourPillars?.join(' ')??'未知'}，精确出生时刻的节气四柱仍未知。`,
    '生年四化 '+transformPaths(chart,'natal',effective.yearStem,null).map(path).join('；')+'。','',
    '| 干支 | 本命宫 | 主星 | 其他实坐星曜 | 大限虚岁 |','|---|---|---|---|---|',
    ...[...chart.palaces].sort((a,b)=>a.branch-b.branch).map(p=>
      `| ${STEMS[p.stem]}${branch(p.branch)} | ${p.name} | ${palaceReadingLine(chart,p)} | ${p.stars.filter(s=>s.type!=='major').map(starLabel).join('、')||'无'} | ${p.daXianAge?.join('–')??'未知'} |`),
  ].join('\n');
}

export function renderCandidate(chart:ZiweiChart,natal:Interpretation,rows:V3Year[],identity:string,timeNotes:readonly string[]) {
  const lines=[renderChart(chart,rows[0].frame.timingProfile,identity,timeNotes),
    '', '## 本命条文核验','',
    ...natal.conclusions.map(c=>`- ${branch(c.branch)} · ${c.topic} · ${c.status}${c.status==='MATCH'?'。'+c.alternatives.map(a=>a.text+' ['+a.ruleIds.join(',')+']').join(' '):''}`),
    ...natal.traces.filter(t=>t.status!=='MATCH').map(t=>{
      const unmet=t.required.filter(e=>e.state!=='PASS').map(e=>e.predicate.star+' '+e.state);
      const veto=t.excluded.filter(e=>e.state==='PASS').map(e=>e.predicate.star);
      return '- '+t.ruleId+' · '+branch(t.targetBranch)+' · '+t.status+
        (unmet.length?'。未证实 '+unmet.join('、'):'')+(veto.length?'。排除条件 '+veto.join('、'):'')+'。';
    }),
    '', '## 逐年综合','',
    '报告中的领域关联只表达传统条文或标明的工程组合。具体事件均为 UNKNOWN。规则全文及出处见 RULE_CATALOG。年度判定、全部反证和落点可在同年 JSON 记录的 frame、graph、temporalRules 和 domains 核对。','',
  ];
  for(const row of rows){
    const {frame,graph}=row;
    lines.push(`### ${row.year} · ${statuses[frame.period.status]??frame.period.status}`,'',
      `农历年度 ${frame.period.start} 至 ${frame.period.endExclusive}（末日不含）。虚岁 ${frame.age}；周岁 ${frame.solarAge.start}–${frame.solarAge.endInclusive}。大限 ${frame.decade.status==='DECADE'?frame.decade.palace+'·'+branch(frame.decade.branch)+'（'+frame.decade.ageRange.join('–')+' 虚岁）':frame.decade.status}。流年命在 ${branch(frame.roots.annual)}，叠本命 ${frame.annualPalace.name}。`,
      '十二宫叠层（本命／大限／流年） '+frame.placements.map(p=>p.branchName+' '+[p.natal,p.decade??'未知',p.annual].join('/')).join('；')+'。',
      '三方四正 '+Object.entries(frame.layers).map(([key,p])=>p.geometry
        ?key+' '+[p.geometry.branch,...p.geometry.trines,p.geometry.opposite].map(branch).join('、'):key+' '+p.status).join('；')+'。',
      '大限和流年四化 '+(['decade','annual'] as const).map(layer=>layer+' '+(frame.transforms[layer].paths.map(path).join('、')||frame.transforms[layer].status)).join('；')+'。',
      '动星 '+(frame.starTracks.map(t=>t.layer+' '+t.name+'→'+branch(t.branch)).join('、')||'无可用数据')+'。',
      '大限与流年命支关系 '+(frame.crossLayer.decadeAnnual??'未知')+'。'+
      '流月、小限和宫干飞化缺口见下方及同年 graph.layers。','',
      '| 领域 | 本命／传统 | 跨层综合 | 依据与限制 |','|---|---|---|---|');
    for(const d of row.domains){
      const support=row.temporalRules.filter(t=>d.traditionalSupport.includes(t.ruleId));
      const text=support.map(t=>t.interpretation+' ['+t.ruleId+']');
      if(d.traditionalWeakening.length) text.push('经典另有解救分句，命宫 '+d.traditionalWeakening.map(t=>t.star).join('、')+' 供复核。');
      if(d.traditionalCounter.length) text.push('传统反证 '+d.traditionalCounter.join('、')+'。');
      for(const c of d.composites) {
        if(c.status==='MATCH') text.push('工程关联 '+branch(c.branch)+' 的本命主题在大限与流年有不同四化同支呼应。'
          +evidenceLabels(row,c.supportEvidenceIds)+'。'+(c.weakening.length?'三方四正还有煞曜，需要限制解读。':''));
        if(c.status==='CONFLICT') text.push('工程冲突 '+branch(c.branch)+' 有同支支持 '+evidenceLabels(row,c.supportEvidenceIds)
          +'，另有开放的反证 '+evidenceLabels(row,c.counterEvidenceIds)+'，保留双方。');
      }
      const natalContext=d.natal.filter(t=>t.status==='MATCH').flatMap(t=>t.alternatives.map(a=>a.ruleIds.join('、')));
      if(natalContext.length&&!support.length) text.push('本命背景 '+natalContext.join('、')+'。');
      if(d.reasons.length) text.push(d.reasons.map(r=>reasons[r]??r).join('；')+'。');
      text.push(d.boundary);
      lines.push(`| ${d.label} | ${d.traditionalStatus} | ${d.editorialStatus} | ${text.join(' ')} |`);
    }
    lines.push('','可核对的规则状态 '+row.temporalRules.map(t=>t.ruleId+' '+t.status).join('；')+'。',
      '缺口 '+Object.entries(graph.layers).filter(([,v])=>v.status!=='COMPUTED')
        .map(([key,v])=>key+' '+v.status+('reason' in v?'（'+v.reason+'）':'')).join('；')+'。','');
  }
  return lines.join('\n')+'\n';
}

export function renderComparison(diff:V3Comparison,[left,right]:readonly [string,string]) {
  const show=(x:readonly string[])=>x.join('、')||'无';
  return [`# ${left}／${right} · 时辰对照 V3`,'',
    '同一历法、流派、观察截止点和合成规则。用来比较传统结构与推理差异。现有规则没有冻结的可观察事件断言，无法进行现实排序。','',
    '相同本命字段 '+show(diff.natalFields.filter(f=>f.identical).map(f=>f.key))+'。',
    '不同本命字段 '+show(diff.natalFields.filter(f=>!f.identical).map(f=>f.key))+'。',
    `本命规则共同 ${show(diff.natalRules.common)}；仅${left} ${show(diff.natalRules.onlyA)}；仅${right} ${show(diff.natalRules.onlyB)}。`,'',
    `| 地支 | 本命宫 ${left}／${right} | 仅${left}实际星曜 | 仅${right}实际星曜 |`,'|---|---|---|---|',
    ...diff.byBranch.map(p=>`| ${branch(p.branch)} | ${p.natalLabels.join('／')} | ${show(p.actual.onlyA)} | ${show(p.actual.onlyB)} |`),'',
    '传统条目有领域区分的年份 '+show(diff.years.filter(y=>y.distinguishesText).map(y=>String(y.year)))+'。',
    '传统条目没有区分的年份 '+show(diff.years.filter(y=>!y.distinguishesText).map(y=>String(y.year)))+'。','',
    `| 年 | 大限命支 ${left}／${right} | 同有传统关联 | 仅${left}传统关联 | 仅${right}传统关联 | 工程组合仅一盘支持 | 传统方向相反 |`,
    '|---:|---|---|---|---|---|---|',
    ...diff.years.map(y=>`| ${y.year} | ${branch(y.roots.a.decade)}／${branch(y.roots.b.decade)} | ${show(y.domains.flatMap(d=>d.classic.common))} | ${show(y.domains.flatMap(d=>d.classic.onlyA))} | ${show(y.domains.flatMap(d=>d.classic.onlyB))} | ${show(y.domains.flatMap(d=>[...d.editorial.onlyA.map(()=>d.id+' '+left),...d.editorial.onlyB.map(()=>d.id+' '+right)]))} | ${show(y.domains.flatMap(d=>d.opposite.map(o=>o.a+' / '+o.b)))} |`),
    '', '两盘同一年命中相同方向的条目，不提供时辰区分依据。四化路径变化、冲突及各领域状态见对应 JSON。','',
  ].join('\n');
}
