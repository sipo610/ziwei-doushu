import { BRANCHES, STEMS } from '../constants';
import type { Palace, Star, ZiweiChart } from '../types';
import { infer, type Layer, type TransformPath } from './engine';
import { RULEBOOK_VERSION, RULE_SCHOOL, RULES } from './rules';

import { buildDynamicFrame, DEFAULT_TIMING_PROFILE, transformPaths, type TimingProfile } from './dynamic';
import { evaluateTiming, EVENT_DOMAINS } from './temporal';
export type { TimingProfile } from './dynamic';

export function palaceFacts(chart: ZiweiChart, palace: Palace) {
  const actual = palace.stars.filter(s => s.type === 'major');
  const source = actual.length === 0 ? chart.palaces.find(p => p.branch === (palace.branch + 6) % 12) : undefined;
  return { actual, borrowed: source
    ? { branch: source.branch, name: source.name, stars: source.stars.filter(s => s.type === 'major') }
    : null };
}

export function starLabel(star: Star): string {
  return `${star.name}${star.siHua ? '化' + star.siHua : ''}${star.brightnessRaw ? '（' + star.brightnessRaw + '）' : ''}`;
}

export function palaceReadingLine(chart: ZiweiChart, palace: Palace): string {
  const { actual, borrowed } = palaceFacts(chart, palace);
  if (actual.length) return `坐守：${actual.map(starLabel).join('、')}`;
  if (borrowed?.stars.length) return `空宫。借对宫${borrowed.name}：${borrowed.stars.map(starLabel).join('、')}`;
  return '空宫。无借星资料。';
}

export function natalReading(chart: ZiweiChart) {
  const natal = transformPaths(chart, 'natal', chart.lunarInfo.yearStem, null);
  return {
    rulebookVersion: RULEBOOK_VERSION,
    natal,
    inference: infer(chart, RULES, RULE_SCHOOL, 'natal', natal),
    eventDomains: EVENT_DOMAINS.map(domain => ({ domain, status: 'UNKNOWN' as const })),
  };
}

export function annualReading(chart:ZiweiChart,year:number,timingProfile:TimingProfile=DEFAULT_TIMING_PROFILE,asOfDate?:string) {
  const frame=buildDynamicFrame(chart,year,timingProfile,asOfDate);
  const natal=natalReading(chart);
  const linked=natal.inference.conclusions.filter(c=>c.status==='MATCH'&&c.branch===frame.roots.annual)
    .map(c=>({topic:c.topic,branch:c.branch,ruleIds:c.alternatives.flatMap(a=>a.ruleIds),status:'PALACE_INTERSECTION_ONLY' as const}));
  const evaluated=evaluateTiming(chart,frame,natal.inference);
  return {...frame,natalIntersections:linked,ruleMatches:evaluated.traces.filter(t=>t.status==='MATCH'),
    ruleTraces:evaluated.traces,counterEvidence:evaluated.traces.filter(t=>
      t.status==='CONFLICT'||t.counters.some(c=>c.state==='PASS')||t.excluded.some(c=>c.state==='PASS')),
    domains:evaluated.domains,events:[],untestedDomains:natal.eventDomains,
    uncertainty:'UNKNOWN_NO_VALIDATED_EVENT_PREDICTION'};
}
const branchLabel = (branch: number | null) => branch === null ? 'UNKNOWN' : BRANCHES[branch];
const pathLabel = (p:TransformPath) => p.star+'化'+p.type+'→'+branchLabel(p.targetBranch);

export function renderReport(chart: ZiweiChart,title: string,years: readonly number[],timingProfile:TimingProfile=DEFAULT_TIMING_PROFILE,asOfDate?:string) {
  const natal = natalReading(chart);
  const date = chart.lunarInfo;
  const lines = [
    `# ${title}`,'',
    `农历：${date.lunarYear} 年 ${date.lunarMonth} 月 ${date.lunarDay} 日 · ${STEMS[date.yearStem]}${branchLabel(date.yearBranch)} · ${chart.yinYangGender} · ${chart.wuxingJuName}`,
    `命宫：${branchLabel(chart.mingGongBranch)} · 身宫：${branchLabel(chart.shenGongBranch)} · 紫微：${branchLabel(chart.ziweiPos)} · 命主：${chart.mingZhu} · 身主：${chart.shenZhu}`,
    `农历四柱：${date.fourPillarsLunar?.join(' ') ?? 'UNKNOWN'}；节气四柱（时辰中点近似）：${date.fourPillars?.join(' ') ?? 'UNKNOWN'}`,
    `生年四化：${natal.natal.map(pathLabel).join('；')}`,
    `规则版本：${natal.rulebookVersion}；运限显示：${timingProfile}。`,'',
    '| 地支 | 本命宫 | 主星关系 | 其他坐宫星曜 | 大限虚岁 |','|---|---|---|---|---|',
  ];
  for (const palace of [...chart.palaces].sort((a,b)=>a.branch-b.branch)) {
    lines.push(`| ${STEMS[palace.stem]}${branchLabel(palace.branch)} | ${palace.name} | ${palaceReadingLine(chart,palace)} | ${palace.stars.filter(s=>s.type!=='major').map(starLabel).join('、')} | ${palace.daXianAge?.join('–')??'UNKNOWN'} |`);
  }
  lines.push('','## 本命规则','');
  for (const hit of natal.inference.conclusions) {
    const evaluated = natal.inference.traces.filter(t=>t.targetBranch===hit.branch
      && RULES.some(rule=>rule.id===t.ruleId && rule.result.topic===hit.topic));
    const details = evaluated.map(t=>`${t.ruleId}=${t.status}`).join('；');
    const text = hit.status==='MATCH' ? hit.alternatives.map(a=>a.text).join(' ') : '';
    lines.push(`- ${branchLabel(hit.branch)} · ${hit.topic} · ${hit.status}。${text} ${details}`);
  }
  lines.push('','领域关联逐年列出；具体事件预测为 UNKNOWN。','',
    '## 农历逐年记录','',
    '| 农历年 | 虚岁 | 周岁范围 | 公历范围（末日不含） | 大限 | 流年宫 | 大限四化 | 流年四化 | 条目触发 / 反证 |',
    '|---|---:|---|---|---|---|---|---|---|');
  for (const year of years) {
    const row = annualReading(chart,year,timingProfile,asOfDate);
    const layer = (name:Layer) => row.paths.filter(p=>p.layer===name).map(pathLabel).join('、') || row.transforms[name].status;
    const signals = [
      ...row.natalIntersections.flatMap(c=>c.ruleIds.map(id=>id+'（仅宫位交会）')),
      ...row.ruleMatches.map(t=>t.ruleId),
      ...row.counterEvidence.map(t=>t.ruleId+' '+t.status),
    ];
    const decade = row.decade.status==='DECADE' ? row.decade.palace+'·'+branchLabel(row.decade.branch) : row.decade.status;
    const annual = row.annualPalace ? row.annualPalace.name+'·'+branchLabel(row.annualPalace.branch) : 'UNKNOWN';
    lines.push(`| ${year} | ${row.age} | ${row.solarAge.start}–${row.solarAge.endInclusive} | ${row.period.start} 至 ${row.period.endExclusive} | ${decade} | ${annual} | ${layer('decade')} | ${layer('annual')} | ${signals.join('；')||'无触发'} |`);
  }
  lines.push('','## 逐年叠宫、来源及反证','');
  for(const year of years) {
    const row=annualReading(chart,year,timingProfile,asOfDate);
    lines.push(`### ${year} · ${row.period.status}`,'',
      '三层十二宫（本命 / 大限 / 流年）：'+row.placements.map(p=>p.branchName+' '+p.natal+'/'+(p.decade??row.layers.decade.status)+'/'+p.annual).join('；'),
      '三方四正：'+Object.entries(row.layers).map(([key,p])=>p.geometry
        ?key+' '+[p.geometry.branch,...p.geometry.trines,p.geometry.opposite].map(branchLabel).join('、')
        :key+' '+p.status).join('；'),
      '流层星曜：'+(row.starTracks.map(s=>s.layer+':'+s.name+'→'+branchLabel(s.branch)).join('、')||'DISABLED_BY_PROFILE'),
      '四化起干：本命 '+STEMS[row.layers.natal.stem]+'；大限 '+(row.layers.decade.stem===null?row.layers.decade.status:STEMS[row.layers.decade.stem])
        +'；流年 '+row.layers.annual.stemName+'。每条四化位置与冲照见 JSON 中 paths / relations。',
      '领域：'+row.domains.map(d=>d.domain+'='+d.status).join('；'),
      '规则证据：'+row.ruleTraces.map(t=>t.ruleId+'='+t.status+
        ' ['+[...t.prerequisites,...t.required,...t.excluded,...t.counters].map(c=>c.condition.kind+':'+c.state).join(', ')+']').join('；'),
      ...row.ruleMatches.map(t=>'- '+t.ruleId+' · '+t.evidenceLevel+' · '+t.interpretation+' 局限：'+t.limitations.join('；')),
      '流月：'+row.monthly.status+' · '+row.monthly.reason,'');
  }
  return lines.join('\n')+'\n';
}
