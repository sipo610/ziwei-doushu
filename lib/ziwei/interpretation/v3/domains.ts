import { classic, RULE_SCHOOL, RULES } from '../rules';
import type { Rule } from '../engine';

const vol2='https://zh.wikisource.org/w/index.php?title=紫微斗數全書/卷二&oldid=1963110';
const vol3='https://zh.wikisource.org/w/index.php?title=紫微斗數全書/卷三&oldid=2268626';
const base={school:RULE_SCHOOL,layer:'natal',priority:10,overrides:[],conflicts:[]} as const;
const predicate=(star:string)=>({star,relation:'occupies'} as const);
const malefics=['擎羊','陀罗','火星','铃星','地空','地劫'].map(predicate);
export const V3_TEXT_RULES:readonly Rule[]=[
  {...base,id:'QS3-NATAL-MOBILITY-JILIANG',palaces:['迁移'],
    source:classic('卷二·七遷移·天機','天梁同出外稱意',vol2),
    required:['天机','天梁'].map(predicate),excluded:malefics,
    result:{topic:'mobility-text',value:'ji-liang',text:'文献将迁移同机梁关联于在外活动顺遂。'}},
  {...base,id:'QS3-NATAL-MOBILITY-ZIFU',palaces:['迁移'],
    source:classic('卷二·七遷移·紫微','天府同出入通達',vol2),
    required:['紫微','天府'].map(predicate),excluded:malefics,
    result:{topic:'mobility-text',value:'zi-fu',text:'文献将迁移同紫府关联于在外活动通达。'}},
  {...base,id:'QS3-NATAL-SOCIAL-WUXIANG',palaces:['仆役'],
    source:classic('卷二·八奴僕·武曲','天相同得力',vol2),
    required:['武曲','天相'].map(predicate),excluded:malefics,
    result:{topic:'cooperation-text',value:'wu-xiang',text:'文献以主从关系描述同武相的助力。现代领域仅关联合作。'}},
  {...base,id:'QS3-NATAL-FAMILY-TONGLIANG',palaces:['父母'],
    source:classic('卷二·十二父母·天梁','天同同加四殺有刑，無殺無刑',vol2),
    required:['天同','天梁'].map(predicate),excluded:malefics,
    result:{topic:'family-text',value:'tong-liang',text:'父母宫同梁坐守且通过同宫煞曜筛查，符合该分句缓和侧的结构。'}},
  {...base,id:'QS3-NATAL-LEARNING-KUIYUE',palaces:['命宫'],
    source:classic('卷三·論諸星同垣·魁鉞','魁鉞命身多折桂',vol3),
    required:['天魁','天钺'].map(predicate),excluded:malefics,
    result:{topic:'recognition-text',value:'kui-yue',text:'文献将命身魁钺与折桂关联。本实现只收两曜实际同守命宫的子集。'}},
];

export const V3_NATAL_RULES = [...RULES,...V3_TEXT_RULES];
export const DOMAIN_PROFILES = [
  {id:'behavior',label:'性格与行为倾向',anchors:['命宫','福德'],synthesisAt:['命宫'],topics:[],
    boundary:'宫位组合无法独立观测行为或人格量表。'},
  {id:'family',label:'原生家庭与父母关系',anchors:['父母','命宫','田宅'],synthesisAt:['父母'],topics:['family-text'],
    boundary:'古籍亲缘措辞不能确定现实的照顾、争执或家庭成员遭遇。'},
  {id:'education',label:'教育与学习经历',anchors:['命宫','官禄','福德'],synthesisAt:['命宫','官禄'],topics:['recognition-text','literary-career-text'],
    boundary:'折桂、文职和实际入学、休学、证书是不同命题。'},
  {id:'career',label:'职业与事业发展',anchors:['官禄','命宫','迁移'],synthesisAt:['官禄'],topics:['career-text','literary-career-text'],
    boundary:'传统角色主题无法确定行业、就业状态或创业。'},
  {id:'wealth',label:'财务、收入与资源获取',anchors:['财帛','官禄','田宅'],synthesisAt:['财帛','田宅'],topics:['wealth-text'],
    boundary:'财帛或田宅的传统资源主题无法确定收入、金额和资产变化。'},
  {id:'debt-loss',label:'债务、支出与财务损失',anchors:['财帛','田宅','福德'],synthesisAt:[],topics:[],
    boundary:'耗散的传统提示无法区分借款、开支、投资损失与还本。'},
  {id:'property',label:'房产与家庭资产',anchors:['田宅','财帛','父母'],synthesisAt:['田宅'],topics:['property-text','wealth-text'],
    boundary:'田宅的传统主题无法确定买卖、租住、所有权和产权人。'},
  {id:'relationships',label:'亲密关系与感情',anchors:['夫妻','命宫','福德'],synthesisAt:['夫妻'],topics:['relationship-text'],
    boundary:'夫妻宫条文不能确定性取向、关系状态或婚恋节点。'},
  {id:'social',label:'社交与人际关系',anchors:['仆役','迁移','兄弟'],synthesisAt:['仆役'],topics:['cooperation-text'],
    boundary:'奴仆语境仅映射为合作主题，缺乏现实关系类别。'},
  {id:'health-injury',label:'健康与传统伤病关联',anchors:['疾厄','命宫','福德'],synthesisAt:[],topics:['health-text'],
    boundary:'只记录传统结构关联。没有诊断、伤亡、治疗或临床风险推导。'},
  {id:'wellbeing',label:'心理及精神生活',anchors:['福德','命宫','疾厄'],synthesisAt:['福德'],topics:['wellbeing-text'],
    boundary:'古籍劳心措辞无法确定临床健康、压力强度或真实情绪。'},
  {id:'mobility',label:'迁移、居住环境与生活变动',anchors:['迁移','命宫','田宅'],synthesisAt:['迁移'],topics:['mobility-text'],
    boundary:'在外活动的主题无法区分出差、求学、旅行或搬家。'},
] as const;
export type DomainProfile=typeof DOMAIN_PROFILES[number];
export type DomainId=DomainProfile['id'];
