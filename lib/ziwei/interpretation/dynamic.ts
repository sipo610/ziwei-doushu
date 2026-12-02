import { Lunar } from 'lunar-javascript';
import { BRANCHES, STEMS } from '../constants';
import { getSiHuaByStem, getYearBranchIndex, getYearStemIndex } from '../sihua';
import type { Palace, SiHua, ZiweiChart } from '../types';
import { calendarBirthYear, getDaXianIndexForYear, isChildhoodYear } from '../yunxian-context';
import { isValidGregorianDate } from '../true-solar-time';
import type { Layer, TransformPath } from './engine';

export type TimingProfile = 'fixed-natal' | 'display-time-stem-overlays' | 'stem-overlays-v2';
export const DEFAULT_TIMING_PROFILE: TimingProfile = 'stem-overlays-v2';
export const TIMING_PROFILES = {
  'fixed-natal': { timedTransforms: false, movingStars: false },
  'display-time-stem-overlays': { timedTransforms: true, movingStars: false },
  'stem-overlays-v2': { timedTransforms: true, movingStars: true },
} as const;
const PALACES = ['命宫','兄弟','夫妻','子女','财帛','疾厄','迁移','仆役','官禄','田宅','福德','父母'];
const HUA: SiHua[] = ['禄','权','科','忌'];
const LU = [2,3,5,6,5,6,8,9,11,0];
const mod = (n: number) => ((n%12)+12)%12;
export type SpatialRelation = 'same' | 'opposite' | 'trine' | 'adjacent' | 'none';

export function spatialRelation(a: number, b: number): SpatialRelation {
  const delta=mod(a-b);
  return delta===0?'same':delta===6?'opposite':delta===4||delta===8?'trine':delta===1||delta===11?'adjacent':'none';
}
export const geometry = (branch:number) => ({branch,opposite:mod(branch+6),trines:[mod(branch+4),mod(branch+8)]});
export const civilIso = (y:number,m:number,d:number) => [String(y).padStart(4,'0'),m,d].map(v=>String(v).padStart(2,'0')).join('-');
export function lunarNewYear(year:number):string {
  const s=Lunar.fromYmd(year,1,1).getSolar();
  return civilIso(s.getYear(),s.getMonth(),s.getDay());
}
export function isCivilIso(date:string):boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y,m,d]=date.split('-').map(Number);
  return isValidGregorianDate(y,m,d);
}
const previousDay = (day:string) => new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
function ageOn(date:string,birth:string) {
  return Number(date.slice(0,4))-Number(birth.slice(0,4))-Number(date.slice(5)<birth.slice(5));
}

export function transformPaths(chart:ZiweiChart,layer:Layer,stem:number,sourceBranch:number|null):TransformPath[] {
  const transforms=getSiHuaByStem(stem);
  return HUA.map(type=>{
    const star=transforms[type];
    const locations=chart.palaces.flatMap(p=>p.stars.filter(s=>s.name===star
      &&(layer!=='natal'||s.siHua===type)).map(()=>p.branch));
    return {layer,type,star,sourceStem:stem,sourceBranch,targetBranch:locations.length===1?locations[0]:null};
  });
}
export interface MovingStar {
  layer:'decade'|'annual';
  name:'禄存'|'擎羊'|'陀罗';
  stem:number;
  branch:number;
  source:'lu-yang-tuo-by-stem';
}
function movingStars(layer:MovingStar['layer'],stem:number):MovingStar[] {
  if(!Number.isInteger(stem)||stem<0||stem>=LU.length) return [];
  return (['禄存','擎羊','陀罗'] as const).map((name,i)=>({
    layer,name,stem,branch:mod(LU[stem]+[0,1,-1][i]),source:'lu-yang-tuo-by-stem',
  }));
}
export function borrowReference(chart:ZiweiChart, palace:Palace) {
  if(palace.stars.some(s=>s.type==='major')) return null;
  const opposite=chart.palaces.find(p=>p.branch===geometry(palace.branch).opposite);
  if(!opposite) return null;
  return {branch:opposite.branch,stars:opposite.stars.filter(s=>s.type==='major')
    .map(s=>({name:s.name,brightness:s.brightnessRaw??null,sourceLayer:'natal' as const}))};
}

export function buildDynamicFrame(chart:ZiweiChart,year:number,profile:TimingProfile,asOfDate?:string) {
  if(!Number.isInteger(year)||year<calendarBirthYear(chart)||year>2099) throw new RangeError('invalid lunar flow year (up to 2099)');
  if(!Object.hasOwn(TIMING_PROFILES,profile)) throw new RangeError('invalid timing profile');
  if(asOfDate!==undefined&&!isCivilIso(asOfDate)) throw new RangeError('invalid as-of civil date');
  if(chart.birthInfo.timeUnknown||chart.palaces.length!==12||
    new Set(chart.palaces.map(p=>p.branch)).size!==12||
    chart.palaces.some(p=>!Number.isInteger(p.branch)||p.branch<0||p.branch>11||!Number.isInteger(p.stem)||p.stem<0||p.stem>9)) {
    throw new RangeError('invalid chart topology for dynamic frame');
  }
  const {timedTransforms,movingStars:withMoving}=TIMING_PROFILES[profile];
  const birth=chart.birthInfo.origInput??chart.birthInfo;
  const birthDate=civilIso(birth.year,birth.month,birth.day);
  const yearStart=lunarNewYear(year);
  const endExclusive=lunarNewYear(year+1);
  if(birthDate>=endExclusive) throw new RangeError('lunar period ends before civil birth');
  const start=birthDate>yearStart?birthDate:yearStart;
  const last=previousDay(endExclusive);
  const periodStatus=!asOfDate?'UNSPECIFIED':endExclusive<=asOfDate?'HISTORICAL'
    :start>asOfDate?'FUTURE':'IN_PROGRESS';
  const annualBranch=getYearBranchIndex(year);
  const annualStem=getYearStemIndex(year);
  const span=chart.daXians[getDaXianIndexForYear(chart,year)];
  const decade=chart.palaces.find(p=>p.branch===span?.palaceBranch);
  const annual=chart.palaces.find(p=>p.branch===annualBranch)!;
  const roots={natal:chart.mingGongBranch,decade:decade?.branch??null,annual:annualBranch};
  const paths=[
    ...transformPaths(chart,'natal',chart.lunarInfo.yearStem,null),
    ...(timedTransforms&&decade?transformPaths(chart,'decade',decade.stem,decade.branch):[]),
    ...(timedTransforms?transformPaths(chart,'annual',annualStem,annualBranch):[]),
  ];
  const starTracks=[...(withMoving&&decade?movingStars('decade',decade.stem):[]),
    ...(withMoving?movingStars('annual',annualStem):[])];
  const placements=[...chart.palaces].sort((a,b)=>a.branch-b.branch).map(p=>({
    branch:p.branch,branchName:BRANCHES[p.branch],natalStem:p.stem,natal:p.name,
    decade:decade?PALACES[mod(decade.branch-p.branch)]:null,
    annual:PALACES[mod(annualBranch-p.branch)],
    majorEmpty:!p.stars.some(s=>s.type==='major'),
    borrowed:borrowReference(chart,p),
    geometry:geometry(p.branch),
  }));
  const relations=paths.flatMap((a,i)=>paths.slice(i+1)
    .filter(b=>a.targetBranch!==null&&b.targetBranch!==null)
    .map(b=>({a:{layer:a.layer,type:a.type,star:a.star,branch:a.targetBranch},
      b:{layer:b.layer,type:b.type,star:b.star,branch:b.targetBranch},
      relation:spatialRelation(a.targetBranch!,b.targetBranch!),scope:a.layer===b.layer?'within-layer':'cross-layer'}))
    .filter(x=>['same','opposite','trine'].includes(x.relation)));
  const decadeStatus=decade?'COMPUTED':isChildhoodYear(chart,year)?'CHILDHOOD_UNVERIFIED':'OUTSIDE_LIMIT_TABLE';
  const layers={
    natal:{status:'COMPUTED',stem:chart.lunarInfo.yearStem,root:roots.natal,geometry:geometry(roots.natal)},
    decade:{status:decadeStatus,stem:decade?.stem??null,root:roots.decade,
      geometry:decade?geometry(decade.branch):null},
    annual:{status:'COMPUTED',stem:annualStem,stemName:STEMS[annualStem],root:annualBranch,geometry:geometry(annualBranch)},
  };
  const transforms={
    natal:{status:'COMPUTED',paths:paths.filter(p=>p.layer==='natal')},
    decade:{status:!timedTransforms?'DISABLED_BY_PROFILE':decade?'COMPUTED':decadeStatus,paths:paths.filter(p=>p.layer==='decade')},
    annual:{status:timedTransforms?'COMPUTED':'DISABLED_BY_PROFILE',paths:paths.filter(p=>p.layer==='annual')},
  };
  return {
    year,civilYears:[Number(start.slice(0,4)),Number(last.slice(0,4))],age:year-calendarBirthYear(chart)+1,
    solarAge:{start:ageOn(start,birthDate),endInclusive:ageOn(last,birthDate),leapBirthday:'march-1-in-common-years'},
    timingProfile:profile,period:{start,endExclusive,calendarStart:yearStart,asOfDate:asOfDate??null,status:periodStatus},
    decade:span&&decade?{status:'DECADE' as const,palace:span.palaceName,branch:span.palaceBranch,stem:decade.stem,
      direction:chart.daXians[1]&&mod(chart.daXians[1].palaceBranch-chart.daXians[0].palaceBranch)===1?'forward' as const:'reverse' as const,
      ageRange:[span.startAge,span.endAge]}:{status:isChildhoodYear(chart,year)?'CHILDHOOD_UNVERIFIED' as const:'UNKNOWN' as const},
    annualPalace:{name:annual.name,branch:annualBranch},
    roots,layers,placements,paths,transforms,starTracks,relations,
    crossLayer:{natalAnnual:spatialRelation(roots.natal,annualBranch),
      natalDecade:decade?spatialRelation(roots.natal,decade.branch):null,
      decadeAnnual:decade?spatialRelation(decade.branch,annualBranch):null},
    monthly:{status:'UNIMPLEMENTED' as const,reason:'流月起宫与闰月口径未完成来源及独立样例验证'},
  };
}

export type DynamicFrame = ReturnType<typeof buildDynamicFrame>;
