import { execFileSync } from 'node:child_process';
import { BRANCHES } from '../../lib/ziwei/constants';
import { calculateTrueSolarTime,formatTrueSolarClock,type TimeBasis } from '../../lib/ziwei/true-solar-time';

export interface LocationInput {
  civilDate:string; location:string; latitude:number; longitude:number; pointSource:string;
  timezone:string; utcOffsetMinutes:number; ttMinusUtc:number;
}
const basisNames:Record<TimeBasis,string>={clock:'标准时间','mean-solar':'地方平太阳时','apparent-solar':'真太阳时'};
export function timeBoundary(input:LocationInput){
  const {civilDate,latitude,longitude,timezone,utcOffsetMinutes,ttMinusUtc,pointSource}=input;
  const [year,month,day]=civilDate.split('-').map(Number);
  const probe=1050;
  const modes=(['clock','mean-solar','apparent-solar'] as const).map(basis=>{
    const solve=(m:number)=>calculateTrueSolarTime({year,month,day,basis,longitude,utcOffsetMinutes,
      clockHour:Math.floor(m/60),clockMinute:m%60});
    const at=(local:number)=>{
      let lo=0,hi=1440;
      if(solve(lo).rawMinutes>local||solve(hi).rawMinutes<local) throw new Error('candidate runs outside the civil day');
      for(let i=0;i<36;i++){
        const mid=(lo+hi)/2;
        if(solve(mid).rawMinutes<local) lo=mid;else hi=mid;
      }
      return (lo+hi)/2;
    };
    const boundary=at(1020);
    return {basis,clockBoundary1700:boundary,candidateClockIntervals:[
      {candidate:'申时',start:at(900),endExclusive:boundary},{candidate:'酉时',start:boundary,endExclusive:at(1140)},
    ],probes:[1019,1020,1047,1048,probe,1057,1058,1059].map(m=>{
      const c=solve(m);
      return {clockMinutes:m,corrected:formatTrueSolarClock(c,true),branch:BRANCHES[c.branch],
        chartCandidate:c.branch===8||c.branch===9?BRANCHES[c.branch]+'时':null,
        longitudeCorrection:c.longitudeCorrectionMinutes,equationOfTime:c.equationOfTimeMinutes};
    })};
  });
  const reference:{case:{actualOffsetMinutes:number;apparent:string;equationOfTimeMinutes:number;longitudeCorrectionMinutes:number}}=
    JSON.parse(execFileSync('python3',['scripts/audit/solar-reference.py',civilDate+'T17:30',timezone,
      String(longitude),'--tt-minus-utc',String(ttMinusUtc)],{encoding:'utf8'}));
  if(reference.case.actualOffsetMinutes!==utcOffsetMinutes) throw new Error('offset disagrees with IANA zone');
  const independentCorrection=reference.case.equationOfTimeMinutes+reference.case.longitudeCorrectionMinutes;
  const estimatedIndependentBoundary=1020-independentCorrection;
  const modelSpreadMinutes=Math.abs(estimatedIndependentBoundary-modes[2].clockBoundary1700);
  if(modelSpreadMinutes>1) throw new Error('NOAA and USNO thresholds disagree by more than one minute; review inputs');
  const label=(minutes:number)=>{
    const s=Math.round(minutes*60);
    return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');
  };
  const sample=modes.map(m=>m.probes.find(p=>p.clockMinutes===probe)!);
  const notes=[`${timezone}，当日偏移 ${utcOffsetMinutes} 分钟，地点代表点 ${latitude}°N、${longitude}°E。实际出生分钟未知。`,
    ...modes.map(m=>`${basisNames[m.basis]}：钟表上约 ${label(m.clockBoundary1700)} 对应当地 17:00 申酉边界。`),
    '假设钟表读数为 17:30：'+modes.map((m,i)=>basisNames[m.basis]+' '+sample[i].corrected+' '+sample[i].branch).join('；')+'。该探针只用于检验边界。',
    `USNO 独立计算的 17:30 真太阳时为 ${reference.case.apparent.slice(11,19)}。边界估算相差约 ${Math.round(60*modelSpreadMinutes)} 秒。`,
    '精确阈值附近保留两个候选。完整换算见 TIME_BOUNDARY.json。相同时辰共用一个候选星盘。'];
  return {notes,data:{civilDate,timezone,latitude,longitude,pointSource,utcOffsetMinutes,ttMinusUtc,
    precision:'院区代表点；实际产房、出生钟表分钟和精确权威地心视太阳星历未提供',
    formula:{mean:'LMT = civil + 4 × longitude(deg east) − UTC offset(min)',
      apparent:'LAST = LMT + NOAA fractional-year EoT',independent:'USNO solar mean longitude minus apparent right ascension; UTC approximates UT1'},
    exactBirthMinute:null,modes,independentUSNO:reference,estimatedIndependentBoundary,modelSpreadMinutes}};
}
