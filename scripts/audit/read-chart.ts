import { readFileSync } from 'node:fs';
import { generateChart, type ChartOptions } from '../../lib/ziwei/algorithm';
import { annualReading, natalReading, renderReport, type TimingProfile } from '../../lib/ziwei/interpretation/report';
import type { BirthInfo } from '../../lib/ziwei/types';

const [path,format='json']=process.argv.slice(2);
if(!path||!['json','markdown'].includes(format)) throw new Error('usage: read-chart.ts INPUT.json [json|markdown]');
const input:{birth:BirthInfo;config:ChartOptions;timingProfile:TimingProfile;years:number[]}=
  JSON.parse(readFileSync(path,'utf8'));
const {birth,config,timingProfile,years}=input;
if(config?.asOfLunarYear===undefined||config.brightnessSchool===undefined||config.leapMonth===undefined) {
  throw new Error('explicit reference year, brightness and leap-month policy required');
}
if(!['fixed-natal','display-time-stem-overlays'].includes(timingProfile)||!Array.isArray(years)) {
  throw new Error('explicit timing profile and lunar-year list required');
}
if(birth.timeUnknown) throw new Error('UNKNOWN: a known branch or explicit candidate is required');
const chart=generateChart(birth,config);
process.stdout.write(format==='markdown'?renderReport(chart,'紫微斗数排盘与规则记录',years,timingProfile)
  :JSON.stringify({chart,natal:natalReading(chart),annual:years.map(year=>annualReading(chart,year,timingProfile))},null,2)+'\n');
