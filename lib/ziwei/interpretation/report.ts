import { Lunar } from 'lunar-javascript';
import { BRANCHES, STEMS } from '../constants';
import { getSiHuaByStem, getYearBranchIndex, getYearStemIndex } from '../sihua';
import type { Palace, SiHua, Star, ZiweiChart } from '../types';
import { getDaXianIndexForYear, isChildhoodYear } from '../yunxian-context';
import { infer, type Layer, type TransformPath } from './engine';
import { RULEBOOK_VERSION, RULE_SCHOOL, RULES } from './rules';

export type TimingProfile = 'fixed-natal' | 'display-time-stem-overlays';
const HUA: SiHua[] = ['禄', '权', '科', '忌'];
const DOMAINS = ['personality', 'relationships', 'career', 'wealth', 'health',
  'family', 'children', 'relocation', 'friends', 'property', 'wellbeing', 'parents'] as const;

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

function paths(chart: ZiweiChart, layer: Layer, stem: number, sourceBranch: number | null): TransformPath[] {
  const byStem = getSiHuaByStem(stem);
  return HUA.map(type => {
    const star = byStem[type];
    const locations = chart.palaces.filter(p => p.stars.some(s => s.name === star
      && (layer !== 'natal' || s.siHua === type)));
    return { layer, type, star, sourceStem: stem, sourceBranch,
      targetBranch: locations.length === 1 ? locations[0].branch : null };
  });
}

export function natalReading(chart: ZiweiChart) {
  const natal = paths(chart, 'natal', chart.lunarInfo.yearStem, null);
  return {
    rulebookVersion: RULEBOOK_VERSION,
    natal,
    inference: infer(chart, RULES, RULE_SCHOOL, 'natal', natal),
    eventDomains: DOMAINS.map(domain => ({ domain, status: 'UNKNOWN' as const })),
  };
}

const asIso = (y: number, m: number, d: number) => [y,m,d].map(v => String(v).padStart(2,'0')).join('-');
function isoNewYear(year: number) {
  const solar = Lunar.fromYmd(year, 1, 1).getSolar();
  return asIso(solar.getYear(), solar.getMonth(), solar.getDay());
}

export function annualReading(chart: ZiweiChart, year: number, timingProfile: TimingProfile) {
  if (!Number.isInteger(year) || year < chart.lunarInfo.lunarYear) throw new RangeError('invalid lunar flow year');
  if (!['fixed-natal','display-time-stem-overlays'].includes(timingProfile)) throw new RangeError('invalid timing profile');
  const age = year - chart.lunarInfo.lunarYear + 1;
  const annualBranch = getYearBranchIndex(year);
  const flowing = chart.palaces.find(p => p.branch === annualBranch);
  const natal = natalReading(chart);
  const span = chart.daXians[getDaXianIndexForYear(chart,year)];
  const decadePalace = chart.palaces.find(p => p.branch === span?.palaceBranch);
  const overlay = timingProfile === 'display-time-stem-overlays';
  const decadePaths = overlay && decadePalace ? paths(chart, 'decade', decadePalace.stem, decadePalace.branch) : [];
  const annualPaths = overlay ? paths(chart,'annual',getYearStemIndex(year),annualBranch) : [];
  const birth = chart.birthInfo.origInput ?? chart.birthInfo;
  const birthDate = asIso(birth.year,birth.month,birth.day);
  const yearStart = isoNewYear(year);
  const allPaths = [...natal.natal,...decadePaths,...annualPaths];
  const linked = natal.inference.conclusions.filter(c => c.status === 'MATCH' && c.branch === annualBranch)
    .map(c => ({ topic:c.topic, branch:c.branch, ruleIds:c.alternatives.flatMap(a=>a.ruleIds),
      status:'PALACE_INTERSECTION_ONLY' as const }));
  const opposing = natal.inference.traces.filter(t => t.targetBranch === annualBranch && t.status !== 'MATCH');
  const evaluated = infer(chart,RULES,RULE_SCHOOL,'annual',allPaths,annualBranch);
  return {
    year, age, timingProfile,
    period: { start: birthDate > yearStart ? birthDate : yearStart, endExclusive: isoNewYear(year+1) },
    decade: span ? { status:'DECADE' as const, palace:span.palaceName, branch:span.palaceBranch,
      ageRange:[span.startAge,span.endAge] }
      : { status:isChildhoodYear(chart,year) ? 'CHILDHOOD_UNVERIFIED' as const : 'UNKNOWN' as const },
    annualPalace: flowing ? { name:flowing.name, branch:annualBranch } : null,
    paths:allPaths, natalIntersections:linked, ruleMatches:evaluated.conclusions, ruleTraces:evaluated.traces,
    counterEvidence:opposing, events:[], untestedDomains:natal.eventDomains,
    uncertainty:'UNKNOWN_NO_VERIFIED_EVENT_RULE',
  };
}

const branchLabel = (branch: number | null) => branch === null ? 'UNKNOWN' : BRANCHES[branch];
const pathLabel = (p:TransformPath) => p.star+'化'+p.type+'→'+branchLabel(p.targetBranch);

export function renderReport(chart: ZiweiChart,title: string,years: readonly number[],timingProfile:TimingProfile) {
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
  lines.push('','现实事件领域均为 UNKNOWN。','',
    '## 农历逐年记录','',
    '| 农历年 | 虚岁 | 公历范围（末日不含） | 大限 | 流年宫 | 大限四化 | 流年四化 | 交会 / 反证 | 事件 |',
    '|---|---:|---|---|---|---|---|---|---|');
  for (const year of years) {
    const row = annualReading(chart,year,timingProfile);
    const layer = (name:Layer) => row.paths.filter(p=>p.layer===name).map(pathLabel).join('、') || '—';
    const signals = [
      ...row.natalIntersections.flatMap(c=>c.ruleIds.map(id=>id+'（仅宫位交会）')),
      ...row.counterEvidence.map(t=>t.ruleId+' '+t.status),
    ];
    const decade = row.decade.status==='DECADE' ? row.decade.palace+'·'+branchLabel(row.decade.branch) : row.decade.status;
    const annual = row.annualPalace ? row.annualPalace.name+'·'+branchLabel(row.annualPalace.branch) : 'UNKNOWN';
    lines.push(`| ${year} | ${row.age} | ${row.period.start} 至 ${row.period.endExclusive} | ${decade} | ${annual} | ${layer('decade')} | ${layer('annual')} | ${signals.join('；')||'—'} | UNKNOWN |`);
  }
  return lines.join('\n')+'\n';
}
