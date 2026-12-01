#!/usr/bin/env python3
"""Independent USNO solar coordinates (aa.usno.navy.mil/faq/sun_approx)."""
import argparse
from datetime import datetime, timezone, timedelta
import json
from math import radians, degrees, sin, cos, atan2
from zoneinfo import ZoneInfo

def unique_instant(wall, zone):
    if wall.tzinfo is not None:
        raise ValueError('input must be a civil reading without an attached offset')
    tz = ZoneInfo(zone)
    candidates = set()
    for fold in (0, 1):
        utc = wall.replace(tzinfo=tz, fold=fold).astimezone(timezone.utc)
        if utc.astimezone(tz).replace(tzinfo=None) == wall:
            candidates.add(utc)
    if len(candidates) != 1:
        raise ValueError('civil time is repeated or nonexistent')
    return candidates.pop()

def calculate(wall, zone, longitude, tt_minus_utc):
    utc = unique_instant(wall, zone)
    adjustment = (wall - utc.replace(tzinfo=None)).total_seconds()/60
    longitude_delta = 4*longitude - adjustment
    # UTC timestamp approximates UT1; TT offset is an explicit date-dependent input.
    jd = (utc.timestamp()+tt_minus_utc)/86400+2440587.5
    day = jd-2451545.0
    g = (357.529+0.98560028*day)%360
    q = (280.459+0.98564736*day)%360
    L = (q+1.915*sin(radians(g))+0.020*sin(radians(2*g)))%360
    e = 23.439-0.00000036*day
    ra = degrees(atan2(cos(radians(e))*sin(radians(L)),cos(radians(L))))%360
    eq = 4*((q-ra+180)%360-180)
    mean = wall+timedelta(minutes=longitude_delta)
    apparent = mean+timedelta(minutes=eq)
    return dict(clock=wall.isoformat(), utc=utc.isoformat(), actualOffsetMinutes=adjustment,
        jdTT=jd, D=day, g=g, q=q, L=L, obliquity=e, rightAscension=ra,
        longitudeCorrectionMinutes=longitude_delta, equationOfTimeMinutes=eq,
        mean=mean.isoformat(), apparent=apparent.isoformat())

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('civil',type=datetime.fromisoformat)
    parser.add_argument('timezone')
    parser.add_argument('longitude',type=float)
    parser.add_argument('--tt-minus-utc',required=True,type=float)
    args=parser.parse_args()
    if not -180 <= args.longitude <= 180:
        raise ValueError('invalid longitude')
    rows = [calculate(args.civil+timedelta(minutes=i),args.timezone,args.longitude,args.tt_minus_utc)
        for i in (-15,-10,-5,0,5,10,15)]
    print(json.dumps(dict(timezone=args.timezone, longitude=args.longitude,
        case=rows[3], sensitivity=rows),indent=2))
