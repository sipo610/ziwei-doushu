'use client';

import React, { useState } from 'react';
import { civilIso } from '@/lib/ziwei/interpretation/dynamic';
import { dimensionKeys, dimensions, readingText, renderUpstreamReading, scopeNote,
  type Dimension, type UpstreamReading } from '@/lib/ziwei/interpretation/upstream-v4/model';
import type { ZiweiChart } from '@/lib/ziwei/types';

export default function UpstreamNatalReading({chart, download}: {
  chart: ZiweiChart;
  download: (filename: string, body: string) => void;
}) {
  const [result, setResult] = useState<UpstreamReading | null>(null);
  const [problem, setProblem] = useState('');
  const [pending, setPending] = useState(false);
  const [dimension, setDimension] = useState<Dimension>('overview');
  const [original, setOriginal] = useState(false);
  const {year, month, day, hour, gender, timeUnknown} = chart.birthInfo;
  if (timeUnknown) return null;
  const load = async () => {
    setPending(true);
    setProblem('');
    try {
      const response = await fetch('/api/upstream-natal', { method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({chartDate: civilIso(year, month, day), hours: [hour], gender,
          leapMonth: chart.calculationProfile?.leapMonth}) });
      const payload = await response.json() as UpstreamReading[] | {detail: string};
      if (!response.ok || !Array.isArray(payload) || !payload[0]) {
        setProblem(Array.isArray(payload) ? '未收到原版解读记录。' : payload.detail);
        return;
      }
      setResult(payload[0]);
    } catch {
      setProblem('无法连接本机的原版解读读取服务。');
    } finally {
      setPending(false);
    }
  };
  if (result?.status !== 'available') {
    return <section className="space-y-2" aria-label="原版十三维本命">
      {result ? <p role="status">{result.detail} 下方 V3 内容为独立文献与盘面核验。</p> :
        <button className="underline" type="button" onClick={load} disabled={pending}>
          {pending ? '读取原版年份分片…' : '读取原版十三维本命'}
        </button>}
      {problem && <p role="status">{problem}</p>}
    </section>;
  }
  const save = (raw: boolean) => download(
    result.original.k + '-原版十三维-' + (raw ? '原文' : '校读') + '.md', renderUpstreamReading(result, raw));
  return <section className="space-y-3" aria-label="原版十三维本命">
    <h3 className="font-bold">原版十三维本命 · {original ? '原文' : '校读'}</h3>
    <p>{scopeNote}</p>
    <p>{result.source.profile} · <a className="underline" href={result.source.url}>{result.source.author} {result.source.release}</a> · {result.source.license}</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>解读维度 <select className="bg-slate-800" value={dimension} onChange={e => setDimension(e.target.value as Dimension)}>
        {dimensionKeys.map(d => <option key={d} value={d}>{dimensions[d]}</option>)}
      </select></label>
      <label><input type="checkbox" checked={original} onChange={e => setOriginal(e.target.checked)} /> 查看原文</label>
      <button type="button" className="underline" onClick={() => save(original)}>下载完整十三维{original ? '原文' : '校读'}</button>
    </div>
    <pre className="whitespace-pre-wrap break-words font-sans leading-relaxed">{readingText(result, dimension, original)}</pre>
    {!original && result.corrections.some(c => c.dimension === dimension) && <details>
      <summary>查看本维校订记录</summary>
      <ul>{result.corrections.filter(c => c.dimension === dimension).map(c =>
        <li key={c.offset}>原句「{c.before}」。{c.reason}</li>)}</ul>
    </details>}
  </section>;
}
