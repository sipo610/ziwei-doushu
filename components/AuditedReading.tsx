'use client';
import React from 'react';
import { BRANCHES } from '@/lib/ziwei/constants';
import { natalReading, palaceReadingLine } from '@/lib/ziwei/interpretation/report';
import type { Palace, ZiweiChart } from '@/lib/ziwei/types';

export default function AuditedReading({ chart, selectedPalace }: { chart: ZiweiChart; selectedPalace: Palace | null }) {
  const palace = selectedPalace ?? chart.palaces.find(p=>p.isMingGong);
  if (!palace || chart.birthInfo.timeUnknown) return <p>UNKNOWN · 缺少命宫或时辰数据。</p>;
  const { inference } = natalReading(chart);
  const conclusions = inference.conclusions.filter(hit=>hit.branch===palace.branch);
  const traces = inference.traces.filter(trace=>trace.targetBranch===palace.branch);
  return (
    <aside className="flex flex-col h-[min(44rem,80dvh)] min-h-0 min-w-0 overflow-hidden rounded-xl card-glass">
      <h2 className="flex-shrink-0 px-4 pt-4 pb-2 font-bold">{palace.name} · {BRANCHES[palace.branch]} · 规则解读</h2>
      <div className="flex-1 overflow-y-auto overscroll-contain min-h-0 space-y-3 p-4">
        <p>{palaceReadingLine(chart,palace)}</p>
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
