import { TEMPORAL_RULES } from '../temporal';
import { COMPOSITE_MODEL, INTERPRETATION_VERSION } from './inference';
import { DOMAIN_PROFILES, V3_NATAL_RULES } from './domains';

export const EVIDENCE_TYPES={
  CALCULATED_FACT:'历法、坐标、安星、时层位置及关系',
  VERIFIED_TEXT_RULE:'已定位文字及其可核对条件，可能只覆盖分句子集',
  SCHOOL_SPECIFIC_RULE:'所选配置的算法或分歧口径',
  TRADITIONAL_INTERPRETATION:'条文条件命中后，限于术数语境的解释',
  EDITORIAL_INFERENCE:'明示的工程合成规则，未验证现实效度',
  EXPERIMENTAL_HYPOTHESIS:'可预注册、可证伪的假设，本版没有具体事件假设',
  UNVERIFIED:'出处或条件待核验，不参与结论',
  UNIMPLEMENTED:'明确标记尚未实现的计算或条件',
} as const;

export function v3Catalog(){
  const staticRules=V3_NATAL_RULES.map(r=>({
    id:r.id,version:INTERPRETATION_VERSION,school:r.school,source:r.source.title,source_version:r.source.version,
    source_location:r.source.locator,source_url:r.source.url,original_text:r.source.original,interpretation:r.result.text,
    evidence_type:r.source.verification==='VERIFIED_TEXT'?'VERIFIED_TEXT_RULE':'UNVERIFIED',
    applicable_domains:DOMAIN_PROFILES.filter(d=>(d.topics as readonly string[]).includes(r.result.topic)).map(d=>d.id),
    applicable_layers:[r.layer],required_conditions:[{palaces:r.palaces},...r.required],supporting_conditions:[],
    weakening_conditions:[],exclusion_conditions:r.excluded,exceptions:[],dependencies:[...r.overrides,...r.conflicts],
    known_limitations:['只登记可形式化的本命分句','本命分句不单独形成年度或现实预测'],
    verification_status:r.source.verification,test_cases:['audit-v3.test.ts 本命目录回归','audit-reasoning.test.tsx'],
  }));
  const dynamicRules=TEMPORAL_RULES.map(r=>({
    id:r.id,version:INTERPRETATION_VERSION,school:r.school,source:r.source.title,source_version:r.source.version,
    source_location:r.source.locator,source_url:r.source.url,original_text:r.source.original,interpretation:r.interpretation,
    evidence_type:r.evidenceLevel==='EDITORIAL_LINK'?'EDITORIAL_INFERENCE':'VERIFIED_TEXT_RULE',
    applicable_domains:r.domains,applicable_layers:[r.layer],required_conditions:[...r.prerequisites,...r.required],
    supporting_conditions:[],weakening_conditions:r.counters,exclusion_conditions:r.excluded,
    exceptions:r.id==='QS3-ANNUAL-SHANGSHI'?['卷三另列命宫解救星，以及月、日和小限条件；本实现保留可观测弱化条件。']:[],
    dependencies:[...r.prerequisites,...r.required].flatMap(c=>c.kind==='natal-match'?[c.ruleId]:[]),
    known_limitations:r.limitations,verification_status:r.source.verification,
    test_cases:['audit-phase2.test.ts 运限追踪及反证','audit-v3.test.ts 领域与来源隔离'],
  }));
  const c=COMPOSITE_MODEL;
  return [...staticRules,...dynamicRules,{
    id:c.id,version:c.version,school:c.school,source:'V3 组合模型',source_version:'1',
    source_location:'lib/ziwei/interpretation/v3/inference.ts · composeAt',source_url:null,original_text:null,
    interpretation:'同支跨层呼应及其反证供传统主题解释。',
    evidence_type:c.evidenceType,applicable_domains:DOMAIN_PROFILES.filter(d=>d.synthesisAt.length).map(d=>d.id),
    applicable_layers:['natal','decade','annual'],required_conditions:c.requiredConditions,
    supporting_conditions:c.supportingConditions,weakening_conditions:c.weakeningConditions,
    exclusion_conditions:c.exclusionConditions,exceptions:c.exceptions,dependencies:['该领域无冲突的已核验本命前提','四化路径表'],
    known_limitations:c.limitations,verification_status:'DOCUMENTED_METHOD',test_cases:['audit-v3.test.ts 阈值、去重、反证、缺失'],
  }];
}

export function renderCatalog(){
  return ['# V3 规则目录','',
    '精确谓词、来源原文、流派、例外、依赖与测试入口见 RULE_CATALOG.json。','',
    ...Object.entries(EVIDENCE_TYPES).map(([key,value])=>'- '+key+' · '+value),'',
    '| ID | 证据等级 | 定位 | 适用领域 | 局限 |','|---|---|---|---|---|',
    ...v3Catalog().map(r=>`| ${r.id} | ${r.evidence_type} | ${r.source_location} | ${r.applicable_domains.join('、')||'通用结构'} | ${r.known_limitations.join('；')} |`),'',
  ].join('\n');
}
