#!/usr/bin/env python3
"""Read-only checks of v4 release shards; requires zstd and Python 3.11+."""
import argparse
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from hashlib import file_digest
import json
from pathlib import Path
import subprocess

MAJORS = set('紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军'.split())

def scan(job):
    folder, spec, topics, digest = job
    y=spec['year']
    path=folder/f'year-{y}.jsonl.zst'
    with path.open('rb') as file:
        actual=file_digest(file,'sha256').hexdigest()
    if actual!=digest or actual!=spec['sha256'] or path.stat().st_size!=spec['zstBytes']:
        raise ValueError(f'{path}: compressed size or hash mismatch')
    keys=set()
    lengths=raw_bytes=0
    with subprocess.Popen(['zstd','-dc','--long=27',str(path)],stdout=subprocess.PIPE) as proc:
        for line in proc.stdout:
            raw_bytes+=len(line)
            row=json.loads(line)
            year,month,day,hour,sex=(row[k] for k in ('y','m','d','h','g'))
            if any(type(v) is not int for v in (year,month,day,hour)) or year!=y or not 0<=hour<=11 or sex not in ('male','female'):
                raise ValueError(f'{path}: invalid civil key')
            key=f'{date(year,month,day).isoformat()}-{hour}-{sex}'
            if row['k']!=key or key in keys:
                raise ValueError(f'{path}: repeated or invalid key {key}')
            keys.add(key)
            if row['ms'] is not None and row['ms'] not in MAJORS:
                raise ValueError(f'{key}: invalid first life star')
            texts,sizes=row['c'],row['t']
            if texts.keys()!=topics or sizes.keys()!=topics:
                raise ValueError(f'{key}: invalid topic set')
            for topic,value in texts.items():
                if not isinstance(value,str) or not value or type(sizes[topic]) is not int:
                    raise ValueError(f'{key}: invalid text or size for {topic}')
                if len(value.encode('utf-16-le'))//2!=sizes[topic]:
                    raise ValueError(f'{key}: UTF-16 length mismatch for {topic}')
                lengths+=1
        if proc.wait():
            raise ValueError(f'{path}: zstd failed')
    count=len(keys)
    expected=(date(y+1,1,1)-date(y,1,1)).days*24
    if count!=expected or count!=spec['charts'] or raw_bytes!=spec['rawBytes'] or lengths!=spec['readings']:
        raise ValueError(f'{path}: coverage mismatch')
    return dict(year=y,rows=count,readings=lengths,rawBytes=raw_bytes)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    p.add_argument('--jobs',type=int,default=4)
    args=p.parse_args()
    root=args.directory
    manifest=json.loads((root/'MANIFEST.json').read_bytes())
    checksums={parts[1]:parts[0] for line in (root/'SHA256SUMS.txt').read_text().splitlines() if (parts:=line.split())}
    if [s['year'] for s in manifest['files']]!=list(range(1950,2027)):
        raise ValueError('manifest year coverage mismatch')
    jobs=[(root,s,set(manifest['topics']),checksums[f"year-{s['year']}.jsonl.zst"]) for s in manifest['files']]
    with ProcessPoolExecutor(args.jobs) as workers:
        rows=list(workers.map(scan,jobs))
    totals={k:sum(row[k] for row in rows) for k in ('rows','readings','rawBytes')}
    if totals != dict(rows=manifest['totalCharts'],readings=manifest['totalReadings'],rawBytes=manifest['rawBytes']):
        raise ValueError('manifest total mismatch')
    print(json.dumps(dict(shards=len(rows),version=manifest['contentVersion'],**totals,years=rows),indent=2))
