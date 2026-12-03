const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { chromium } = require('playwright');

async function run() {
  const localOrigin = new URL(process.argv[2] || 'http://127.0.0.1:3184').origin;
  assert.ok(localOrigin.startsWith('http://127.0.0.1:'), 'use a local test instance');
  const settings = {};
  if (process.env.ZIWEI_CHROMIUM_MODULE) {
    const {default: binary} = await import(process.env.ZIWEI_CHROMIUM_MODULE);
    settings.executablePath = await binary.executablePath();
    settings.args = binary.args.filter(arg => !['--single-process', '--disable-web-security'].includes(arg));
  }
  const browser = await chromium.launch(settings);
  try {
    const context = await browser.newContext({ timezoneId:'Asia/Shanghai', acceptDownloads:true });
    const page = await context.newPage();
    await page.goto(localOrigin + '/chart');
    const fields = [1950,1,1,'北京市','北京',0,30];
    for (const [i, value] of fields.entries()) {
      await page.locator('form select').nth(i).selectOption(String(value));
    }
    await page.getByRole('button', {name:'♂ 男',exact:true}).click();
    await page.getByRole('button', {name:/立即起盘/}).click();
    await page.getByRole('heading', {name:'紫微斗数命盘',exact:true}).waitFor();
    const waiting = page.waitForResponse(r=>r.url().endsWith('/api/upstream-natal'), { timeout: 15000 });
    await page.getByRole('button',{name:'读取原版十三维本命',exact:true}).click();
    const response = await waiting;
    assert.equal(response.status(),200,await response.text());
    const [row] = await response.json();
    assert.equal(row.status,'available');
    assert.equal(row.original.k,'1950-01-01-0-male');
    await page.getByRole('checkbox',{name:'查看原文'}).check();
    const source = page.getByRole('region',{name:'原版十三维本命'});
    const select = source.getByRole('combobox', {name:'解读维度'});
    assert.equal(await select.locator('option').count(),13);
    for (const [dimension, text] of Object.entries(row.original.c)) {
      await select.selectOption(dimension);
      assert.equal(await source.locator('pre').textContent(),text,dimension);
    }
    const after = page.waitForEvent('download');
    await page.getByRole('button',{name:'下载完整十三维原文',exact:true}).click();
    const saved = await readFile(await (await after).path(),'utf8');
    for (const text of Object.values(row.original.c)) assert.ok(saved.includes(text));
    await page.getByRole('button',{name:/^大限/}).click();
    await page.getByRole('button',{name:'下载大限解读',exact:true}).waitFor();
    await page.getByRole('button',{name:/^流年/}).click();
    await page.getByRole('button',{name:'下载年度解读',exact:true}).waitFor();
    const denied = await context.request.post(localOrigin+'/api/upstream-natal',
      {headers:{origin:'https://example.invalid'}, data:{chartDate:'1950-01-01',hours:[0],gender:'male',leapMonth:'split'}});
    assert.equal(denied.status(),403);
    console.log('PASS browser: generic birth form, 13 exact original dimensions, full Markdown download, separate decade and annual views, rejected cross-origin');
  } finally {
    await browser.close();
  }
}
run().catch(error=>{ console.error(error.message);process.exitCode=1; });
