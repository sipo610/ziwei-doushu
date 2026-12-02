import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'ziwei-v3-test-'));
try {
  const input=join(dir,'input.json');
  writeFileSync(input,JSON.stringify({
    civilDate:'2008-12-28',gender:'male',location:'测试点',latitude:23,longitude:113,
    pointSource:'测试输入',timezone:'Asia/Shanghai',utcOffsetMinutes:480,ttMinusUtc:65.184,
    asOfDate:'2026-12-02',from:2013,through:2035,historicalThrough:2026,
  }));
  const run=(suffix:string,TZ:string)=>execFileSync(process.execPath,
    ['--import','tsx','scripts/audit/run-v3.ts',input,join(dir,suffix)],{
      env:{...process.env,ZIWEI_BLIND_SEED:'seed-for-v3-output-regression',TZ},stdio:'pipe',
    });
  run('a','UTC');
  run('b','America/New_York');
  const read=(file:string,dirName='a')=>readFileSync(join(dir,dirName,file),'utf8');
  const freeze=read('FREEZE.json');
  assert.equal(freeze,read('FREEZE.json','b'));
  const sha=(body:string)=>createHash('sha256').update(body).digest('hex');
  for(const [file,expected] of Object.entries(JSON.parse(freeze).sha256)) assert.equal(sha(read(file)),expected);
  for(const candidate of ['申时','酉时']) {
    const prefix=candidate+'-V3';
    const d=JSON.parse(read(prefix+'.json'));
    const md=read(prefix+'.md');
    assert.equal(d.metadata.exactBirthMinute,null);
    assert.equal(d.annual.length,23);
    const annual=read(candidate+'-年度解读.md');
    assert.equal((annual.match(/^## \d{4} ·/gm)??[]).length,23);
    assert.equal((annual.match(/小限在/g)??[]).length,23);
    assert.match(annual,/2026 · 农历年度进行中/);
    assert.match(annual,/2027 · 传统前瞻，未经现实验证/);
    assert.doesNotMatch(read(candidate+'-大限解读.md'),/小限在|岁干.{0,15}化/);
    assert.match(read(candidate+'-本命解读.md'),/对宫.*坐守/);
    assert.ok(md.includes('2026 · 农历年度进行中')&&md.includes('2027 · 传统前瞻，未经现实验证'));
    assert.ok(d.annual.every((y:{domains:unknown[];temporalRules:unknown[]})=>y.domains.length===12&&y.temporalRules.length>0));
  }
  const locked=read('LOCKED_PREDICTIONS.json');
  assert.ok(!/申时|酉时|longitude|birth/i.test(locked));
  const reveal=join(dir,'reveal.json');
  writeFileSync(reveal,JSON.stringify({revealedAt:'2027-01-01T00:00:00Z',custodian:'synthetic test',observations:[]}));
  const args=['--import','tsx','scripts/audit/score-v3-blind.ts',join(dir,'a','LOCKED_PREDICTIONS.json')];
  const result=execFileSync(process.execPath,[...args,sha(locked),reveal],{encoding:'utf8'});
  assert.equal(JSON.parse(result).status,'NO_ELIGIBLE_NON_ABSTAINING_PREDICTIONS');
  assert.throws(()=>execFileSync(process.execPath,[...args,'0'.repeat(64),reveal],{stdio:'pipe'}));
  console.log('V3 CLI output, candidate metadata, freezing, tamper rejection and cross-time-zone reproducibility passed');
} finally {
  rmSync(dir,{recursive:true,force:true});
}
