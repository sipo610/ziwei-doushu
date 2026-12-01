import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync,readFileSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AnnualRecord } from '../../lib/ziwei/interpretation/compare';

const workspace=mkdtempSync(join(tmpdir(),'ziwei-v2-'));
try {
  const source=join(workspace,'fixture.json');
  writeFileSync(source,JSON.stringify({civilDate:'2000-01-20',gender:'male',location:'Synthetic',
    latitude:23,longitude:113,utcOffsetMinutes:480,timezone:'Asia/Shanghai',branches:[8,9],
    candidateBasis:'clock',asOfDate:'2026-12-01',from:2006,through:2035,historicalThrough:2026}));
  const roots=['first','second'].map(name=>join(workspace,name));
  roots.forEach((dest,i)=>execFileSync(process.execPath,['--import','tsx','scripts/audit/run-phase2.ts',source,dest],
    {env:{...process.env,ZIWEI_BLIND_SEED:'regression-only-seed',TZ:i?'America/Los_Angeles':'Asia/Shanghai'}}));
  const parse=(name:string)=>JSON.parse(readFileSync(join(roots[0],name),'utf8'));
  const freeze:{artifactHashes:{file:string;sha256:string}[];timelineUsed:boolean}=parse('FREEZE.json');
  assert.equal(freeze.timelineUsed,false);
  for(const {file,sha256} of freeze.artifactHashes) {
    const local=readFileSync(join(roots[0],file));
    assert.equal(createHash('sha256').update(local).digest('hex'),sha256);
    assert.deepEqual(local,readFileSync(join(roots[1],file)));
  }
  for(const label of ['A','B']) {
    const {annual,metadata}:{annual:AnnualRecord[];metadata:{exactBirthMinute:null}}=parse(label+'.json');
    assert.equal(metadata.exactBirthMinute,null);
    assert.equal(annual.length,30);
    for(const [i,row] of annual.entries()) {
      assert.equal(row.year,2006+i);
      if(i) assert.equal(annual[i-1].period.endExclusive,row.period.start);
      assert.equal(row.placements.length,12);
      assert.equal(row.paths.length,12);
      assert.equal(row.domains.length,10);
      assert.ok(row.domains.every(d=>d.concretePrediction==='UNKNOWN'));
      assert.ok(row.ruleTraces.every(t=>t.required.length&&t.limitations.length));
    }
  }
  const blind=parse('BLIND_HISTORY.json');
  assert.equal(blind.cases.length,2);
  assert.equal(blind.cases[0].rows.length,21);
  assert.equal(blind.cases[0].rows.at(-1).year,2026);
  assert.ok(!('input' in blind)&&!('chart' in blind.cases[0])&&!('branch' in blind.cases[0]));
  assert.equal(blind.concreteEventClaims,0);
  const coverage=parse('RULE_COVERAGE.json');
  assert.ok(coverage.ruleCounts.textual>3);
  assert.ok(coverage.coverage.every((c:{years:number})=>c.years===30));
} finally {
  rmSync(workspace,{recursive:true,force:true});
}
console.log('V2 CLI output completeness, hashes, no personal/temporal leakage in blind export, and timezone reproducibility passed');
