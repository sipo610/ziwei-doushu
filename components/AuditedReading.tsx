'use client';
import React from 'react';
import { BRANCHES } from '@/lib/ziwei/constants';
import { palaceReadingLine } from '@/lib/ziwei/interpretation/report';
import { interpretYear, natalInterpretation } from '@/lib/ziwei/interpretation/v3/inference';
import { periodReading, readFourPalaces, renderChart, renderNatalReport } from '@/lib/ziwei/interpretation/v3/render';
import { civilIso, DEFAULT_TIMING_PROFILE } from '@/lib/ziwei/interpretation/dynamic';
import { getDaXianStartYear } from '@/lib/ziwei/yunxian-context';
import type { Palace, ZiweiChart } from '@/lib/ziwei/types';
import type { ChartTimeSelection } from './ChartBoard';
import UpstreamNatalReading from './UpstreamNatalReading';

function downloadMarkdown(filename: string, markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AuditedReading({ chart, selectedPalace, timeSelection }: {
  chart: ZiweiChart; selectedPalace: Palace | null; timeSelection?: ChartTimeSelection;
}) {
  const palace = selectedPalace ?? chart.palaces.find(p=>p.isMingGong);
  if (!palace || chart.birthInfo.timeUnknown) return <p>UNKNOWN · 缺少命宫或时辰数据。</p>;
  const mode = timeSelection?.view;
  const {year, month, day, hour, gender} = chart.birthInfo;
  const reader = <UpstreamNatalReading key={[year,month,day,hour,gender,chart.calculationProfile?.leapMonth].join(':')}
    chart={chart} download={downloadMarkdown} />;
  if (chart.calculationProfile?.brightnessSchool !== 'QS') {
    return <aside className="h-[min(44rem,80dvh)] overflow-y-auto p-4">
      {mode !== 'daxian' && mode !== 'liunian' && reader}
      <p>当前亮度配置未接入全书 V3 规则。</p>
    </aside>;
  }
  const inference = natalInterpretation(chart);
  if (timeSelection && (mode === 'daxian' || mode === 'liunian')) {
    const year = mode === 'daxian' ? getDaXianStartYear(chart, chart.currentDaXianIndex) : timeSelection.year;
    if(year === null || year > 2099) return <p role="status">当前大限不在可读的运限范围。</p>;
    const today = new Date();
    const row = interpretYear(chart,inference,year,DEFAULT_TIMING_PROFILE,
      civilIso(today.getFullYear(),today.getMonth()+1,today.getDate()));
    const decade = row.frame.decade;
    const title = mode === 'daxian' && decade.status === 'DECADE'
      ? `大限解读 · ${decade.ageRange.join('–')} 虚岁` : `${year} 年度解读`;
    const lines = periodReading(chart,row,mode === 'daxian'?'decade':'annual',selectedPalace?.branch);
    const download = () => downloadMarkdown(title.replaceAll(' ', '-') + '.md',
      `# ${title}\n\n${lines.join('\n\n')}\n`);
    return (
      <aside className="flex flex-col h-[min(44rem,80dvh)] min-h-0 min-w-0 overflow-hidden rounded-xl card-glass">
        <div className="flex-shrink-0 px-4 pt-4 pb-2">
          <h2 className="font-bold">{title}</h2>
          <button type="button" onClick={download}>下载{mode==='daxian'?'大限':'年度'}解读</button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain min-h-0 space-y-3 p-4">
          {lines.map(line=><p key={line}>{line}</p>)}
        </div>
        <p className="flex-shrink-0 px-4 pb-4 pt-2">《紫微斗数全书》卷二、卷三 · 传统读盘</p>
      </aside>
    );
  }
  const conclusions = inference.conclusions.filter(hit=>hit.branch===palace.branch);
  const traces = inference.traces.filter(trace=>trace.targetBranch===palace.branch);
  const downloadNatal = () => {
    const { year, month, day, hour, gender, origInput } = chart.birthInfo;
    const chartDate = civilIso(year, month, day);
    const inputDate = origInput ? civilIso(origInput.year, origInput.month, origInput.day) : chartDate;
    const identity = `公历出生 ${inputDate} · 排盘日 ${chartDate} · ${gender === 'male' ? '男' : '女'}`;
    const summary = renderChart(chart, DEFAULT_TIMING_PROFILE, identity);
    downloadMarkdown(`${chartDate}-${BRANCHES[hour]}时-命盘.md`,
      `${summary}\n\n${renderNatalReport(chart, inference).replace(/^# /, '## ')}`);
  };
  return (
    <aside className="flex flex-col h-[min(44rem,80dvh)] min-h-0 min-w-0 overflow-hidden rounded-xl card-glass">
      <div className="flex-shrink-0 px-4 pt-4 pb-2">
        <h2 className="font-bold">{palace.name} · {BRANCHES[palace.branch]} · 规则解读</h2>
        <button type="button" onClick={downloadNatal}>下载命盘与本命解读</button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain min-h-0 space-y-3 p-4">
        {reader}
        <h3 className="font-bold">V3 盘面与文献核验</h3>
        <p>{palaceReadingLine(chart,palace)}</p>
        <details>
          <summary>查看四宫会照</summary>
          <ul>{readFourPalaces(chart,palace.branch).slice(1).map(line=><li key={line}>{line}</li>)}</ul>
        </details>
        {conclusions.map(hit=>(
          <div key={hit.topic}>
            <strong>{hit.status} · {hit.topic}</strong>
            {hit.status==='MATCH' && hit.alternatives.map(a=><p key={a.value}>{a.text}</p>)}
          </div>
        ))}
        {traces.length>0 && (
          <details>
            <summary>规则与出处</summary>
            <ul>{traces.map(t=>(
              <li key={t.ruleId}>{t.ruleId} · {t.status} · {t.source.url
                ? <a href={t.source.url}>{t.source.locator}</a> : t.source.locator}</li>
            ))}</ul>
          </details>
        )}
      </div>
      <p className="flex-shrink-0 px-4 pb-4 pt-2">现实事件：UNKNOWN</p>
    </aside>
  );
}
