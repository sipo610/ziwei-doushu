import assert from 'node:assert/strict';
import { generateChart } from '../../lib/ziwei/algorithm';
import { dimensionKeys, readingText, renderUpstreamReading, upstreamSource, type UpstreamRow } from '../../lib/ziwei/interpretation/upstream-v4/model';
import { findCorrections } from '../../lib/ziwei/interpretation/upstream-v4/corrections';
import { readUpstream, validInput } from '../../lib/ziwei/interpretation/upstream-v4/read';

const chart = generateChart({ year: 2001, month: 3, day: 18, hour: 4, gender: 'female' });
const wealth = chart.palaces.find(p => p.name === '财帛')!;
const opposite = chart.palaces.find(p => p.branch === (wealth.branch + 6) % 12)!;
wealth.stars = [];
opposite.stars = [{name: '武曲', type: 'major'}, {name: '贪狼', type: 'major'}];
const text = '武曲贪狼坐财帛宫，合成样本。\n\n若武曲贪狼坐财帛宫，条件句。\n\n「武曲贪狼坐财帛宫，引用」\n\n武曲（庙旺）。';
const row: UpstreamRow = {
  k: '2001-03-18-4-female', y: 2001, m: 3, d: 18, h: 4, g: 'female', ms: null,
  t: Object.fromEntries(dimensionKeys.map(d => [d, 1])) as UpstreamRow['t'],
  c: Object.fromEntries(dimensionKeys.map(d => [d, d === 'wealth' ? text : '合成样本'])) as UpstreamRow['c'],
};
const corrections = findCorrections(row, chart);
assert.equal(corrections.length, 1);
const result = { status: 'available', source: upstreamSource, sha256: 'synthetic', original: row, corrections } as const;
assert.equal(readingText(result, 'wealth', true), text);
assert.match(readingText(result, 'wealth', false), /为空宫，借对宫.+武曲、贪狼/);
assert.equal(readingText(result, 'wealth', false).split('\n\n').slice(1).join('\n\n'), text.split('\n\n').slice(1).join('\n\n'));
assert.equal((renderUpstreamReading(result, true).match(/^## /gm) ?? []).length, 13);
wealth.stars.push({name: '武曲', type: 'major'});
assert.equal(findCorrections(row, chart).length, 0);
assert.equal(validInput({chartDate: '2000-02-30', hours: [1], gender:'male', leapMonth:'split'}), false);
assert.equal(validInput({chartDate: '2000-02-29', hours: [1, 1], gender:'male', leapMonth:'split'}), false);

async function statusChecks() {
  const options = { hours: [1], gender: 'male' as const };
  assert.equal((await readUpstream({...options, chartDate: '1949-12-31', leapMonth: 'split'}))[0].status, 'out-of-range');
  assert.equal((await readUpstream({...options, chartDate: '2020-06-01', leapMonth: 'next-month'}))[0].status, 'unsupported-profile');
  console.log('V4 baseline: source and edited view, seat correction boundaries, thirteen dimensions and unsupported inputs passed');
}
void statusChecks().catch(error => { console.error(error); process.exitCode = 1; });
