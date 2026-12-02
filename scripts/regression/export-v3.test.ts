import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'ziwei-export-v3-'));
const input = join(root, 'input.json');
const base = { chartDate: '2003-04-22', gender: 'female', years: [2025, 2027], asOfDate: '2026-12-02' };
const run = (name: string, values: Record<string, unknown>) => {
  writeFileSync(input, JSON.stringify({ ...base, ...values }));
  return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/export-v3.ts', input, join(root, name)],
    { encoding: 'utf8', env: { ...process.env, ZIWEI_BLIND_SEED: '' } });
};
const read = (name: string, file: string) => readFileSync(join(root, name, file), 'utf8');
try {
  const single = run('single', { hours: [3] });
  assert.equal(single.status, 0, single.stderr);
  assert.match(read('single', '卯时-命盘.md'), /生年四化/);
  assert.doesNotMatch(read('single', '卯时-命盘.md'), /本命条文核验|17:30/);
  assert.match(read('single', '卯时-本命解读.md'), /## 财帛/);
  assert.match(read('single', '卯时-大限解读.md'), /整限对应农历/);
  assert.match(read('single', '卯时-年度解读.md'), /2027 · 传统前瞻/);
  assert.ok(!existsSync(join(root, 'single', '时辰对照-V3.md')));
  const structured = JSON.parse(read('single', '卯时-V3.json'));
  assert.equal(structured.chart.birthInfo.hour, 3);
  assert.deepEqual(structured.annual.map((row: { year: number }) => row.year), [2025, 2027]);
  assert.ok(structured.annual.every((row: { frame: { starTracks: unknown[] } }) => row.frame.starTracks.length === 6));

  const pair = run('pair', { hours: [4, 3] });
  assert.equal(pair.status, 0, pair.stderr);
  const comparison = read('pair', '时辰对照-V3.md');
  assert.match(comparison, /^# 辰时／卯时 · 时辰对照 V3/);
  assert.match(comparison, /本命宫 辰时／卯时 . 仅辰时实际星曜 . 仅卯时实际星曜/);
  assert.doesNotMatch(comparison, /申酉|仅申|仅酉/);
  assert.deepEqual(JSON.parse(read('pair', '时辰对照-V3.json')).candidates, ['辰时', '卯时']);
  assert.equal(read('pair', '卯时-V3.json'), read('single', '卯时-V3.json'));
  assert.notEqual(run('pair', { hours: [4, 3] }).status, 0, 'an existing output directory cannot be overwritten');
  for (const [name, values] of [
    ['duplicate', { hours: [3, 3] }], ['invalidHour', { hours: [12] }],
    ['invalidDate', { hours: [3], chartDate: '2025-02-30' }],
    ['invalidYears', { hours: [3], years: [2027, 2025] }],
    ['beforeBirth', { hours: [3], years: [2001] }],
  ] as const) {
    assert.notEqual(run(name, values).status, 0, name);
    assert.ok(!existsSync(join(root, name)), name);
  }
  console.log('Generic V3 single export, ordered non-Shen/You comparison, identical candidate data, and invalid input checks passed');
} finally {
  rmSync(root, { recursive: true, force: true });
}
