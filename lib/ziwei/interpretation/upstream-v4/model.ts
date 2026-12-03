export const dimensions = {
  overview: '命格总览', personality: '性格', love: '感情', career: '事业', wealth: '财运',
  health: '健康', family: '兄弟', children: '子女', move: '迁移', friends: '人际',
  home: '田宅', spirit: '福德', parents: '父母',
} as const;

export type Dimension = keyof typeof dimensions;
export const dimensionKeys = Object.keys(dimensions) as Dimension[];
export const upstreamSource = {
  author: '王多鱼AI',
  release: 'v4.0-13d',
  contentVersion: 'ca268829f7a9',
  url: 'https://github.com/Renhuai123/ziwei-doushu/releases/tag/v4.0-13d',
  license: 'CC BY 4.0（《天纪》原话不在数据集授权范围内）',
  profile: '公历排盘日及已定时辰支 · 闰月分半 · 现代修正 v2 亮度',
} as const;
export const scopeNote = '历史本命数据。显示原版口径，当前排盘亮度和运限依 V3 配置。引述的健康内容属于传统说法，不构成诊断或医嘱。';

export type UpstreamRow = {
  k: string; y: number; m: number; d: number; h: number; g: 'male' | 'female';
  ms: string | null; t: Record<Dimension, number>; c: Record<Dimension, string>;
};

export type Correction = {
  dimension: Dimension;
  offset: number;
  before: string;
  after: string;
  reason: string;
};

export type UpstreamReading =
  | { status: 'out-of-range' | 'unsupported-profile' | 'no-record' | 'chart-mismatch'; detail: string }
  | { status: 'available'; source: typeof upstreamSource; sha256: string; original: UpstreamRow; corrections: Correction[] };

export function readingText(result: Extract<UpstreamReading, {status: 'available'}>, dimension: Dimension, original: boolean) {
  const body = result.original.c[dimension];
  if (original) return body;
  return result.corrections.filter(c => c.dimension === dimension).sort((a, b) => b.offset - a.offset)
    .reduce((text, c) => text.slice(0, c.offset) + c.after + text.slice(c.offset + c.before.length), body);
}

export function renderUpstreamReading(result: Extract<UpstreamReading, {status: 'available'}>, original: boolean) {
  const {source, sha256, corrections} = result;
  const parts = [
    '# 原版十三维本命 · ' + (original ? '原文' : '校读'),
    `来源 ${source.author} · [${source.release}](${source.url}) · 内容 ${source.contentVersion} · ${source.license}`,
    source.profile, scopeNote, `数据行 ${result.original.k} · 年份分片 SHA-256 ${sha256}`,
    ...dimensionKeys.map(dimension => '## ' + dimensions[dimension] + '\n\n' + readingText(result, dimension, original)),
  ];
  if (!original && corrections.length) {
    parts.push('## 校订记录', ...corrections.map(c =>
      `- ${dimensions[c.dimension]} · 原文 UTF-16 偏移 ${c.offset} · 「${c.before}」→「${c.after}」。${c.reason}`));
  }
  return parts.join('\n\n') + '\n';
}
