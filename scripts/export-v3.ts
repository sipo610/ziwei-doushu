import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateChart, type ChartOptions } from '../lib/ziwei/algorithm';
import { BRANCHES } from '../lib/ziwei/constants';
import { DEFAULT_TIMING_PROFILE, isCivilIso, lunarNewYear } from '../lib/ziwei/interpretation/dynamic';
import { compareInterpretations } from '../lib/ziwei/interpretation/v3/comparison';
import { INTERPRETATION_VERSION, interpretYear, natalInterpretation } from '../lib/ziwei/interpretation/v3/inference';
import { renderChart, renderComparison, renderNatalReport, renderPeriodReport } from '../lib/ziwei/interpretation/v3/render';
import { calendarBirthYear } from '../lib/ziwei/yunxian-context';
import type { BirthInfo } from '../lib/ziwei/types';

const [inputPath, outputDir] = process.argv.slice(2);
if (!inputPath || !outputDir) throw new Error('usage: npm run export:v3 -- INPUT.json NEW_DIRECTORY');

const { chartDate, gender, hours, years, asOfDate, leapMonth = 'split' }: {
  chartDate: string;
  gender: BirthInfo['gender'];
  hours: number[];
  years: number[];
  asOfDate: string;
  leapMonth?: ChartOptions['leapMonth'];
} = JSON.parse(readFileSync(inputPath, 'utf8'));

if (!isCivilIso(chartDate) || !isCivilIso(asOfDate) || asOfDate < chartDate
  || (gender !== 'male' && gender !== 'female')
  || !Array.isArray(hours) || hours.length < 1 || hours.length > 2
  || hours.some(hour => !Number.isInteger(hour) || hour < 0 || hour >= BRANCHES.length)
  || new Set(hours).size !== hours.length
  || !Array.isArray(years) || years.length < 1 || years.length > 150
  || years.some((y, i) => !Number.isInteger(y) || y > 2099 || (i > 0 && y <= years[i - 1]))) {
  throw new Error('invalid V3 input: check dates, gender, one or two distinct branch indices, and ascending years');
}

const [year, month, day] = chartDate.split('-').map(Number);
const referenceYear = Number(asOfDate.slice(0, 4));
const config = {
  brightnessSchool: 'QS',
  leapMonth,
  asOfLunarYear: asOfDate < lunarNewYear(referenceYear) ? referenceYear - 1 : referenceYear,
} as const;
const profile = DEFAULT_TIMING_PROFILE;
const candidates = hours.map(hour => {
  const chart = generateChart({ year, month, day, hour, gender }, config);
  if (years[0] < calendarBirthYear(chart)) throw new RangeError('report years may not precede the lunar birth year');
  const natal = natalInterpretation(chart);
  const annual = years.map(y => interpretYear(chart, natal, y, profile, asOfDate));
  return { name: BRANCHES[hour] + '时', chart, natal, annual };
});

mkdirSync(outputDir);
const write = (file: string, body: string) => writeFileSync(join(outputDir, file), body, { flag: 'wx' });
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
for (const { name, chart, natal, annual } of candidates) {
  write(name + '-命盘.md', renderChart(chart, profile, chartDate + ' · ' + (gender === 'male' ? '男' : '女'),
    ['排盘日和时辰支由使用者提供。此入口不重新校正钟表时间。']) + '\n');
  write(name + '-本命解读.md', renderNatalReport(chart, natal));
  write(name + '-大限解读.md', renderPeriodReport(chart, annual, 'decade'));
  write(name + '-年度解读.md', renderPeriodReport(chart, annual, 'annual'));
  write(name + '-V3.json', json({
    metadata: { version: INTERPRETATION_VERSION, chartDate, asOfDate, config, profile, years },
    chart, natal, annual,
  }));
}

const [left, right] = candidates;
if (right) {
  const labels = [left.name, right.name] as const;
  const diff = compareInterpretations(left.chart, right.chart, left.natal, right.natal, left.annual, right.annual);
  write('时辰对照-V3.md', renderComparison(diff, labels));
  write('时辰对照-V3.json', json({ candidates: labels, ...diff }));
}
