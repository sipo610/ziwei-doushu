/** Optional browser regression against a running local project. Requires Playwright and Chromium. */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { chromium } = require('playwright');

const [url, destination] = process.argv.slice(2);
assert.ok(url && destination, 'usage: node scripts/regression/v3-browser-smoke.cjs BASE_URL NEW_DIRECTORY');
const output = resolve(destination);
const base = new URL(url);
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'use a local instance');
mkdirSync(output);

const samples = [
  { id: 'A', date: '1988-07-14', province: '广东省', city: '广州', clock: [10, 42], gender: 'female', year: 2025, palace: '财帛', hour: 5 },
  { id: 'B', date: '2001-11-08', province: '北京市', city: '北京', clock: [20, 18], gender: 'male', year: 2027, palace: '官禄', hour: 10 },
  { id: 'C', date: '1976-02-02', province: '陕西省', city: '西安', clock: [7, 8], gender: 'female', year: 2024, palace: '夫妻', hour: 3, candidate: 4, mobile: true },
];
const branches = '子丑寅卯辰巳午未申酉戌亥';
const stems = '甲乙丙丁戊己庚辛壬癸';
const asOfDate = '2026-12-02';

async function birthForm(page, sample) {
  const date = sample.date.split('-').map(Number);
  const fields = [...date, sample.province, sample.city, ...sample.clock];
  for (let i = 0; i < fields.length; i++) {
    await page.locator('form select').nth(i).selectOption(String(fields[i]));
  }
  await page.getByRole('button', { name: sample.gender === 'female' ? '♀ 女' : '♂ 男', exact: true }).click();
}

async function download(page, button, file) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  const item = await event;
  assert.equal(await item.failure(), null);
  await item.saveAs(file);
  return readFileSync(file, 'utf8');
}

function exported(sample, folder, hours) {
  const input = join(folder, 'input.json');
  const data = { chartDate: sample.date, gender: sample.gender, hours, years: [sample.year, 2026].sort(), asOfDate };
  const out = join(folder, 'cli');
  writeFileSync(input, JSON.stringify(data, null, 2) + '\n');
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/export-v3.ts', input, out], { stdio: 'pipe' });
  const name = branches[sample.hour] + '时';
  return {
    out,
    name,
    result: JSON.parse(readFileSync(join(out, name + '-V3.json'), 'utf8')),
    chartMarkdown: readFileSync(join(out, name + '-命盘.md'), 'utf8'),
  };
}

async function main() {
  const options = { headless: true, executablePath: process.env.ZIWEI_CHROMIUM_EXECUTABLE };
  // CI runners can supply a self-contained Chromium module as an alternative to Playwright's browser.
  if (process.env.ZIWEI_CHROMIUM_MODULE) {
    const { default: binary } = await import(process.env.ZIWEI_CHROMIUM_MODULE);
    options.executablePath = await binary.executablePath();
    options.args = binary.args.filter(arg => arg !== '--single-process');
  }
  const browser = await chromium.launch(options);
  const summaries = [];
  try {
    for (const sample of samples) {
      const folder = join(output, sample.id);
      mkdirSync(folder);
      const hours = sample.candidate === undefined ? [sample.hour] : [sample.hour, sample.candidate];
      const { out, name, result, chartMarkdown } = exported(sample, folder, hours);
      const context = await browser.newContext({
        timezoneId: 'Asia/Shanghai',
        viewport: sample.mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.clock.setFixedTime(new Date(asOfDate + 'T12:00:00+08:00'));
        assert.equal((await page.goto(new URL('/chart', base).href)).status(), 200);
        await birthForm(page, sample);
        if (sample.id === 'C') {
          await page.getByRole('checkbox', { name: '不知道出生时间' }).check();
          await page.getByRole('button', { name: /立即起盘/ }).click();
          await page.getByText(/UNKNOWN.*无法生成唯一命盘/).waitFor();
          assert.equal(await page.getByRole('heading', { name: '紫微斗数命盘' }).count(), 0);
          await page.getByRole('checkbox', { name: '不知道出生时间' }).uncheck();
        }
        await page.getByRole('button', { name: /立即起盘/ }).click();
        await page.getByRole('heading', { name: '紫微斗数命盘', exact: true }).waitFor();

        const chart = result.chart;
        const palace = chart.palaces.find(p => p.name === sample.palace);
        const row = result.annual.find(x => x.year === sample.year);
        const annualCenter = row.frame.annualPalace;
        const actualYearPaths = row.frame.paths.filter(t => t.layer === 'annual');
        const expectedTable = chartMarkdown.split('\n').filter(line => /^\| [甲乙丙丁戊己庚辛壬癸]/.test(line));
        assert.equal(expectedTable.length, 12);

        await page.getByText(sample.palace, { exact: true }).first().click();
        await page.getByRole('heading', { name: new RegExp('^' + sample.palace + ' · ' + branches[palace.branch]) }).waitFor();
        await page.getByText('查看四宫会照', { exact: true }).click();
        const four = page.locator('aside details').first();
        assert.equal(await four.locator('li').count(), 3);
        const natal = await download(page, '下载命盘与本命解读', join(folder, 'browser-natal.md'));
        assert.ok(natal.startsWith('# ' + name + ' V3'));
        for (const line of expectedTable) assert.ok(natal.includes(line), line);
        for (const t of row.frame.paths.filter(p => p.layer === 'natal')) {
          assert.ok(natal.includes(`${t.star}化${t.type}→${branches[t.targetBranch]}`));
        }

        await page.getByRole('button', { name: /^大限/ }).click();
        const current = result.annual.find(x => x.year === 2026).frame.decade;
        await page.getByRole('heading', { name: new RegExp('大限解读 · ' + current.ageRange.join('–')) }).waitFor();
        const decade = await download(page, '下载大限解读', join(folder, 'browser-decade.md'));
        assert.ok(decade.includes(`大限在${branches[current.branch]}${current.palace}`));
        assert.doesNotMatch(decade, /岁干.*化|小限在/);

        const btn = sample.year > 2026 ? '下一流年' : '上一流年';
        for (let i = 0; i < Math.abs(sample.year - 2026); i++) {
          await page.getByRole('button', { name: btn }).click();
        }
        await page.getByRole('heading', { name: sample.year + ' 年度解读', exact: true }).waitFor();
        const annual = await download(page, '下载年度解读', join(folder, 'browser-annual.md'));
        assert.ok(annual.includes(`太岁在${branches[row.frame.roots.annual]}${annualCenter.name}`));
        assert.ok(annual.includes(`当前查看本命${branches[palace.branch]}${sample.palace}`));
        const branchesInScope = [palace.branch, (palace.branch + 4) % 12, (palace.branch + 6) % 12, (palace.branch + 8) % 12];
        for (const t of actualYearPaths.filter(t => branchesInScope.includes(t.targetBranch))) {
          assert.ok(annual.includes(`岁干 ${stems[t.sourceStem]}干${t.star}化${t.type}→${branches[t.targetBranch]}`));
        }
        assert.match(annual, /小限在/);
        assert.deepEqual(errors, []);
        if (sample.candidate !== undefined) {
          const pair = JSON.parse(readFileSync(join(out, '时辰对照-V3.json'), 'utf8'));
          const cmp = readFileSync(join(out, '时辰对照-V3.md'), 'utf8');
          assert.deepEqual(pair.candidates, ['卯时', '辰时']);
          assert.match(cmp, /^# 卯时／辰时 · 时辰对照 V3/);
          assert.equal(pair.empiricalConclusion, 'NOT_TESTABLE_NO_OBSERVABLE_PREDICATES');
        }
        summaries.push({
          ...sample, branch: name, bureau: chart.wuxingJuName,
          natal: branches[chart.mingGongBranch], body: branches[chart.shenGongBranch],
          decade: `${branches[current.branch]}${current.palace} ${current.ageRange.join('–')}`,
          palaceBranch: branches[palace.branch],
          palaceStars: palace.stars.filter(s => s.type === 'major').map(s => s.name),
          palaceBorrowed: palace.borrowedStars,
          palaceFour: branchesInScope.map(i => branches[i]),
          annualCenter: branches[row.frame.roots.annual] + annualCenter.name,
          yearTransforms: actualYearPaths.map(t => t.star + t.type + branches[t.targetBranch]),
        });
      } finally {
        await context.close();
      }
    }
    const page = await browser.newPage();
    assert.equal((await page.goto(base.href)).status(), 200);
    assert.equal((await page.goto(new URL('/library', base).href)).status(), 200);
    await page.getByRole('heading', { name: /传统资料库/ }).waitFor();
    const anyBook = page.locator('a[href^="/library/"]:not([href^="/library/search"])').first();
    await anyBook.click();
    await page.waitForURL(/\/library\//);
    await page.locator('h1').waitFor();
    const search = new URL('/library/search', base);
    search.searchParams.set('q', '紫微');
    assert.equal((await page.goto(search.href)).status(), 200);
    await page.getByRole('heading', { name: /紫微/ }).waitFor();
    assert.equal((await page.goto(new URL('/knowledge', base).href)).status(), 200);
    await page.getByRole('heading', { name: /知识库/ }).waitFor();
    await page.close();
    writeFileSync(join(output, 'summary.json'), JSON.stringify(summaries, null, 2) + '\n');
    console.log('PASS 3 browser birth forms, chart and specialist views, 9 Markdown downloads, public library/search/knowledge, UNKNOWN on missing time, and non-申酉 CLI export.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
