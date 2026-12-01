import type { Rule, Source } from './engine';

export const RULEBOOK_VERSION = 'quanshu-text-1';
export const RULE_SCHOOL = 'quanshu';
const base = { school: RULE_SCHOOL, layer: 'natal', priority: 10, overrides: [], conflicts: [] } as const;
const vol2 = 'https://zh.wikisource.org/wiki/紫微斗數全書/卷二';
const vol3 = 'https://zh.wikisource.org/wiki/紫微斗數全書/卷三';
function classic(locator: string, original: string, url: string): Source {
  return { kind: 'classic', title: '紫微斗數全書', version: '维基文库转录，核对于 2026-12-01',
    locator, original, url, verification: 'VERIFIED_TEXT' };
}
const occupies = (star: string) => ({ star, relation: 'occupies' as const });
export const RULES = [
  {
    ...base, id: 'QS-V3-WUTAN-WEALTH', priority: 20,
    palaces: ['财帛', '田宅'],
    source: classic('卷三·論諸星同垣·財宅', '武曲貪狼財宅橫發資財 忌空亡。', vol3),
    required: ['武曲', '贪狼'].map(occupies),
    excluded: ['地空', '地劫', '旬空', '截空'].map(occupies),
    result: { topic: 'wealth-text', value: 'wutan', text: '命盘符合该条的同宫条件，并通过本规则的空曜筛查。古文描述财宅横发。' },
  },
  {
    ...base, id: 'QS-V2-TONG-WEALTH', palaces: ['财帛'],
    source: classic('卷二·五財帛·天同', '天同白手生財晚發', vol2),
    required: [occupies('天同')],
    excluded: ['太阴', '巨门', '天梁'].map(occupies),
    result: { topic: 'wealth-text', value: 'tong', text: '命盘符合本规则采用的天同坐守条件。古文描述白手生财、晚发。' },
  },
  {
    ...base, id: 'QS-V2-TONG-HEALTH', palaces: ['疾厄'],
    source: classic('卷二·六疾厄·天同', '天同入廟災少', vol2),
    required: [{ ...occupies('天同'), brightness: ['庙'] }],
    excluded: ['太阴', '巨门', '天梁', '擎羊', '陀罗', '火星', '铃星', '地空', '地劫'].map(occupies),
    result: { topic: 'health-text', value: 'tong-miao', text: '命盘符合本规则采用的天同入庙坐守条件。记录古籍条目命中。' },
  },
  {
    ...base, id: 'QS-LOCAL-TIANFU-PARAPHRASE', palaces: ['命宫'],
    source: { kind: 'modern', title: '上游精选知识库', version: 'a857a4f',
      locator: 'lib/classics/data/quanshu.ts::qs-1-2', original: null, url: null, verification: 'UNVERIFIED' },
    required: [occupies('天府')], excluded: [],
    result: { topic: 'life-text', value: 'unverified-heavenly-store', text: '未核验。' },
  },
] as const satisfies readonly Rule[];
