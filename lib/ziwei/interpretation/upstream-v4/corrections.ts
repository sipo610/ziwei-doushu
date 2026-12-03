import type { ZiweiChart } from '../../types';
import { BRANCHES } from '../../constants';
import { dimensionKeys, type Correction, type UpstreamRow } from './model';

const majorNames = [
  '紫微','天机','太阳','武曲','天同','廉贞','天府','太阴','贪狼','巨门','天相','天梁','七杀','破军',
].join('|');
const palaceNames = '命宫|兄弟|夫妻|子女|财帛|疾厄|迁移|仆役|交友|官禄|田宅|福德|父母';
const subject = `(?<first>${majorNames})(?:(?<separator>[、与和及]?)(?<second>${majorNames}))?`;
const claims = [
  new RegExp(`(^|\\n\\n)${subject}坐(?<palace>${palaceNames})(?:宫)?(?=[，。！？])`, 'g'),
  new RegExp(`(^|\\n\\n)你的(?<palace>${palaceNames})(?:宫)?是${subject}(?=[，。！？])`, 'g'),
  new RegExp(`(^|\\n\\n)(?<first>${majorNames})化(?<hua>[禄权科忌])守(?<palace>命|身)(?=[，。！？])`, 'g'),
];

/** Limit corrections to direct, unquoted paragraph starts and check both physical seats. */
export function findCorrections(row: UpstreamRow, chart: ZiweiChart): Correction[] {
  const corrections: Correction[] = [];
  for (const dimension of dimensionKeys) {
    const body = row.c[dimension];
    for (const rule of claims) {
      for (const match of body.matchAll(rule)) {
        const groups = match.groups!;
        const target = chart.palaces.find(p => groups.palace === '身' ? p.isShenGong
          : p.name === (groups.palace === '命' ? '命宫' : groups.palace === '交友' ? '仆役' : groups.palace));
        if (!target || target.stars.some(star => star.type === 'major')) continue;
        const source = chart.palaces.find(p => p.branch === (target.branch + 6) % 12);
        const stars = [groups.first, groups.second].filter(Boolean);
        if (!source || !stars.every(name => source.stars.some(star =>
          star.type === 'major' && star.name === name && (!groups.hua || star.siHua === groups.hua)))) continue;
        const targetName = BRANCHES[target.branch] + target.name;
        const sourceName = BRANCHES[source.branch] + source.name;
        const before = match[0].slice(match[1].length);
        const after = `${targetName}为空宫，借对宫${sourceName}的${stars.join('、')}${groups.hua ? '（生年化'+groups.hua+'）' : ''}论事［校注：后接坐守专断只供比较，适用条件未满足］`;
        corrections.push({
          dimension, offset: match.index! + match[1].length, before, after,
          reason: `${targetName}无实坐主星，所指星曜实坐${sourceName}。引用、条件句与亮度原文保留。`,
        });
      }
    }
  }
  return corrections.sort((a, b) => dimensionKeys.indexOf(a.dimension) - dimensionKeys.indexOf(b.dimension) || a.offset - b.offset);
}
