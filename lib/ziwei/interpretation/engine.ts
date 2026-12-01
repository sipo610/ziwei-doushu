import type { Palace, SiHua, StarBrightness, ZiweiChart } from '../types';

export type Relation = 'occupies' | 'opposite' | 'trine' | 'borrowed';
export type Layer = 'natal' | 'decade' | 'annual';
export interface Source {
  kind: 'classic' | 'lecture' | 'modern' | 'engineering';
  title: string;
  version: string;
  locator: string;
  original: string | null;
  url: string | null;
  verification: 'VERIFIED_TEXT' | 'DOCUMENTED_METHOD' | 'UNVERIFIED';
}
export interface Predicate {
  star: string;
  relation: Relation;
  brightness?: readonly StarBrightness[];
  transformation?: { layer: Layer; type: SiHua };
}
export interface TransformPath {
  layer: Layer;
  type: SiHua;
  star: string;
  sourceStem: number;
  sourceBranch: number | null;
  targetBranch: number | null;
}
export interface Rule {
  id: string;
  school: string;
  source: Source;
  layer: Layer;
  palaces: readonly string[];
  required: readonly Predicate[];
  excluded: readonly Predicate[];
  priority: number;
  overrides: readonly string[];
  conflicts: readonly string[];
  result: { topic: string; value: string; text: string };
}
export interface Evidence {
  predicate: Predicate;
  targetBranch: number;
  physicalBranch: number | null;
  brightness: StarBrightness | null;
  state: 'PASS' | 'FAIL' | 'UNKNOWN';
  transform?: TransformPath;
}
export interface Trace {
  ruleId: string;
  targetBranch: number;
  source: Source;
  status: 'MATCH' | 'PARTIAL' | 'REJECTED' | 'UNKNOWN' | 'UNVERIFIED' | 'OVERRIDDEN';
  required: Evidence[];
  excluded: Evidence[];
  overriddenBy?: string;
}
type Conclusion = {
  topic: string;
  branch: number;
  status: 'MATCH' | 'CONFLICT' | 'UNKNOWN';
  alternatives: { value: string; text: string; ruleIds: string[] }[];
};
export interface Interpretation {
  school: string;
  layer: Layer;
  conclusions: Conclusion[];
  traces: Trace[];
}
function branches(target: Palace, relation: Relation): number[] {
  switch (relation) {
    case 'occupies': return [target.branch];
    case 'opposite': return [(target.branch + 6) % 12];
    case 'trine': return [(target.branch + 4) % 12, (target.branch + 8) % 12];
    case 'borrowed':
      return target.stars.some(star => star.type === 'major') ? [] : [(target.branch + 6) % 12];
  }
}
function evaluate(chart: ZiweiChart, target: Palace, predicate: Predicate, paths: readonly TransformPath[]): Evidence {
  const { star, relation, brightness, transformation } = predicate;
  const locations = branches(target, relation);
  const source = chart.palaces.find(p => locations.includes(p.branch)
    && p.stars.some(s => s.name === star && (relation !== 'borrowed' || s.type === 'major')));
  const slot = source?.stars.find(s => s.name === star && (relation !== 'borrowed' || s.type === 'major'));
  const result: Evidence = {
    predicate, targetBranch: target.branch, physicalBranch: source?.branch ?? null,
    brightness: slot?.brightnessRaw ?? null, state: 'FAIL',
  };
  if (!source || !slot) return result;
  if (brightness && !slot.brightnessRaw) return { ...result, state: 'UNKNOWN' };
  if (brightness && !brightness.includes(slot.brightnessRaw!)) return result;
  if (!transformation) return { ...result, state: 'PASS' };
  const transform = paths.find(p => p.layer === transformation.layer && p.type === transformation.type);
  if (!transform || transform.targetBranch === null) return { ...result, state: 'UNKNOWN', transform };
  return { ...result, transform, state: transform.star === star && transform.targetBranch === source.branch ? 'PASS' : 'FAIL' };
}

export function validateRulebook(rules: readonly Rule[]): void {
  const all = new Map(rules.map(r => [r.id, r]));
  if (all.size !== rules.length) throw new Error('duplicate rule id');
  for (const rule of rules) {
    if (!rule.id || !rule.school || !rule.palaces.length || !rule.required.length
      || !Number.isInteger(rule.priority) || !rule.result.topic || !rule.result.value) {
      throw new Error(`incomplete rule ${rule.id}`);
    }
    if (rule.source.verification === 'VERIFIED_TEXT'
      && (!rule.source.original || !rule.source.locator || !rule.source.url)) {
      throw new Error(`missing verified text for ${rule.id}`);
    }
    if (rule.layer === 'natal' && [...rule.required, ...rule.excluded]
      .some(p => p.transformation && p.transformation.layer !== 'natal')) {
      throw new Error(`natal rule uses timing overlay: ${rule.id}`);
    }
    for (const id of [...rule.overrides, ...rule.conflicts]) {
      const other = all.get(id);
      if (!other || other === rule || other.school !== rule.school || other.layer !== rule.layer
        || other.result.topic !== rule.result.topic
        || (rule.overrides.includes(id) && rule.priority <= other.priority)) {
        throw new Error(`invalid rule dependency ${rule.id} → ${id}`);
      }
    }
  }
}

export function infer(
  chart: ZiweiChart, rules: readonly Rule[], school: string, layer: Layer,
  paths: readonly TransformPath[] = [], targetBranch?: number,
): Interpretation {
  validateRulebook(rules);
  if (!rules.some(r => r.school === school)) throw new RangeError(`unknown rule school: ${school}`);
  const complete = !chart.birthInfo.timeUnknown && chart.palaces.length === 12
    && new Set(chart.palaces.map(p => p.branch)).size === 12
    && new Set(chart.palaces.map(p => p.name)).size === 12
    && chart.palaces.every(p => Number.isInteger(p.branch) && p.branch >= 0 && p.branch <= 11);
  if (!complete) {
    return { school, layer, traces: [], conclusions: [
      { topic: 'chart-integrity', branch: chart.mingGongBranch, status: 'UNKNOWN', alternatives: [] },
    ] };
  }
  const traces: Trace[] = [];
  const conclusions: Conclusion[] = [];
  const targets = chart.palaces.filter(p => targetBranch === undefined || targetBranch === p.branch);
  for (const target of targets.sort((a, b) => a.branch - b.branch)) {
    const local = rules.filter(r => r.school === school && r.layer === layer && r.palaces.includes(target.name))
      .sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));
    const matches: Rule[] = [];
    for (const rule of local) {
      const required = rule.required.map(p => evaluate(chart, target, p, paths));
      const excluded = rule.excluded.map(p => evaluate(chart, target, p, paths));
      const trace: Trace = { ruleId: rule.id, targetBranch: target.branch, source: rule.source, required, excluded, status: 'MATCH' };
      if (rule.source.verification === 'UNVERIFIED') trace.status = 'UNVERIFIED';
      else if (required.some(e => e.state === 'FAIL') || excluded.some(e => e.state === 'PASS')) trace.status = 'REJECTED';
      else if ([...required, ...excluded].some(e => e.state === 'UNKNOWN')) {
        trace.status = required.some(e => e.state === 'PASS') ? 'PARTIAL' : 'UNKNOWN';
      }
      else {
        const winner = matches.find(r => r.overrides.includes(rule.id));
        if (winner) {
          trace.status = 'OVERRIDDEN';
          trace.overriddenBy = winner.id;
        } else matches.push(rule);
      }
      traces.push(trace);
    }
    for (const topic of new Set(local.map(r => r.result.topic))) {
      const applicable = matches.filter(r => r.result.topic === topic);
      const distinct = new Map<string, Conclusion['alternatives'][number]>();
      for (const rule of applicable) {
        const { value, text } = rule.result;
        const prior = distinct.get(value);
        if (prior) prior.ruleIds.push(rule.id);
        else distinct.set(value, { value, text, ruleIds: [rule.id] });
      }
      const explicitConflict = applicable.some(r => applicable.some(other => r.conflicts.includes(other.id)));
      conclusions.push({
        topic, branch: target.branch, alternatives: [...distinct.values()],
        status: explicitConflict || distinct.size > 1 ? 'CONFLICT' : distinct.size ? 'MATCH' : 'UNKNOWN',
      });
    }
  }
  return { school, layer, conclusions, traces };
}
