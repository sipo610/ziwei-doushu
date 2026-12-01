import { RULES } from './rules';
import { TEMPORAL_RULES } from './temporal';
import type { Source } from './engine';

function sourceFields(source:Source) {
  return {source:source.title,source_version:source.version,source_location:source.locator,
    source_url:source.url,original_text:source.original,source_verification:source.verification,source_kind:source.kind};
}
export function ruleCatalog() {
  const natal=RULES.map(rule=>({
    rule_id:rule.id,...sourceFields(rule.source),interpretation:rule.result.text,applicable_school:rule.school,
    applicable_layer:rule.layer,prerequisites:[{type:'physical-chart-ready'}],
    required_stars:rule.required,palace_constraints:rule.palaces,
    transformation_constraints:rule.required.flatMap(x=>'transformation' in x?[x.transformation]:[]),
    exclusion_conditions:rule.excluded,counter_conditions:[],
    evidence_level:rule.source.verification==='UNVERIFIED'?'UNVERIFIED':'TEXT_CLAUSE',
    limitations:['命理文本分句与工程化最小条件','本命关联无事件时间窗','不构成现实预测'],
  }));
  const temporal=TEMPORAL_RULES.map(rule=>({
    rule_id:rule.id,...sourceFields(rule.source),interpretation:rule.interpretation,applicable_school:rule.school,
    applicable_layer:rule.layer,prerequisites:rule.prerequisites,required_stars:rule.required.filter(c=>
      c.kind==='star'||c.kind==='moving'||c.kind==='flanked'),
    palace_constraints:rule.required.filter(c=>c.kind==='roots'||c.kind==='branch'||c.kind==='flanked'||c.kind==='natal-match'),
    transformation_constraints:rule.required.filter(c=>c.kind==='transform'),
    full_conditions:rule.required,exclusion_conditions:rule.excluded,counter_conditions:rule.counters,
    evidence_level:rule.evidenceLevel,limitations:rule.limitations,domains:rule.domains,signal:rule.signal,
  }));
  return [...natal,...temporal];
}
