#!/usr/bin/env python3
"""Read-only audit of the joined v3 ZIP, without extracting monthly JSONL."""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import date
import gzip
import json
import re
from zipfile import ZipFile

TOPICS=set('overview personality love career wealth health family children move friends home spirit parents'.split())

def scan(job):
    path,filename=job
    year,month=map(int,re.search(r'/(\d{4})-(\d{2})\.jsonl\.gz$',filename).groups())
    keys=set()
    counts=Counter()
    with ZipFile(path) as archive, archive.open(filename) as member, gzip.GzipFile(fileobj=member) as lines:
        for line in lines:
            item=json.loads(line)
            birth,chart,topics=(item[k] for k in ('birthInfo','chart','topics'))
            y,m,d,h,g=(birth[k] for k in ('year','month','day','hour','gender'))
            if (y,m)!=(year,month) or not 1<=d<=30 or not 0<=h<=11 or g not in ('male','female'):
                raise ValueError(f'invalid key: {birth}')
            key=(d,h,g)
            if key in keys or chart['birthInfo']!=birth or topics.keys()!=TOPICS:
                raise ValueError(f'duplicate or inconsistent row: {birth}')
            if any(not isinstance(text,str) or not text for text in topics.values()):
                raise ValueError(f'invalid topic text: {birth}')
            if len(chart['palaces'])!=12:
                raise ValueError(f'invalid palace count: {birth}')
            keys.add(key)
            try:
                date(y,m,d)
            except ValueError:
                counts['nonexistentCivilDates']+=1
            for topic,name in (('wealth','财帛'),('health','疾厄')):
                text=topics[topic]
                if '空宫，借对宫' in text and '同宫第二主星' in text:
                    palace=next((p for p in chart['palaces'] if p['name']==name),None)
                    if palace and not any(s['type']=='major' for s in palace['stars']):
                        counts[topic+'EmptyWithSecondOccupant']+=1
    if len(keys)!=720:
        raise ValueError(f'{filename}: coverage is {len(keys)}/720')
    counts['rows']=len(keys)
    return counts

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive')
    p.add_argument('--jobs',type=int,default=4)
    args=p.parse_args()
    with ZipFile(args.archive) as archive:
        names=[name for name in archive.namelist() if name.endswith('.jsonl.gz')]
    expected={f'{y}-{m:02}.jsonl.gz' for y in range(1924,1984) for m in range(1,13)}
    if len(names)!=len(expected) or {name.rsplit('/',1)[-1] for name in names}!=expected:
        raise ValueError('expected exactly 720 monthly shards')
    counts=Counter()
    with ProcessPoolExecutor(args.jobs) as workers:
        for result in workers.map(scan,((args.archive,n) for n in names),chunksize=6):
            counts.update(result)
    print(json.dumps(dict(shards=len(names),checks=dict(counts)),indent=2))
