import { readFileSync } from 'node:fs';
import { generateChart, type ChartOptions } from '../../lib/ziwei/algorithm';
import { annualReading, natalReading, renderReport, type TimingProfile } from '../../lib/ziwei/interpretation/report';
import { DEFAULT_TIMING_PROFILE, TIMING_PROFILES } from '../../lib/ziwei/interpretation/dynamic';
import type { BirthInfo } from '../../lib/ziwei/types';

const [path,format='json']=process.argv.slice(2);
if(!path||!['json','markdown'].includes(format)) throw new Error('usage: read-chart.ts INPUT.json [json|markdown]');
const input:{birth:BirthInfo;config:ChartOptions;timingProfile?:TimingProfile;years?:number[];asOfDate?:string}=
  JSON.parse(readFileSync(path,'utf8'));
const {birth,config,timingProfile=DEFAULT_TIMING_PROFILE,asOfDate}=input;
if(config?.asOfLunarYear===undefined||config.brightnessSchool===undefined||config.leapMonth===undefined) {
  throw new Error('explicit reference year, brightness and leap-month policy required');
}
if(!Object.hasOwn(TIMING_PROFILES,timingProfile)) throw new Error('unsupported timing profile');
if(birth.timeUnknown) throw new Error('UNKNOWN: a known branch or explicit candidate is required');
const chart=generateChart(birth,config);
const length=config.asOfLunarYear-chart.lunarInfo.lunarYear+1;
if(input.years===undefined&&(length<1||length>150)) throw new RangeError('invalid default year span');
const years=input.years??Array.from({length},(_,i)=>chart.lunarInfo.lunarYear+i);
if(!years.length||years.length>150||years.some((y,i)=>!Number.isInteger(y)||(i>0&&y<=years[i-1]))) throw new RangeError('invalid report years');
process.stdout.write(format==='markdown'?renderReport(chart,'紫微斗数排盘与规则记录',years,timingProfile,asOfDate)
  :JSON.stringify({chart,natal:natalReading(chart),annual:years.map(year=>annualReading(chart,year,timingProfile,asOfDate))},null,2)+'\n');
