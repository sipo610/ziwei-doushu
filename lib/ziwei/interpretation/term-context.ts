import { Solar } from 'lunar-javascript';
import { isValidGregorianDate } from '../true-solar-time';

interface KnownCivilClock {
  year:number; month:number; day:number; hour:number; minute:number; second?:number;
  actualOffsetMinutes:number;
}

/** Independent of Ziwei's lunar-year boundary. A known civil instant is required. */
export function termPillarsAt(input:KnownCivilClock,lateZiDay:'next-day'|'current-day') {
  const {year,month,day,hour,minute,second=0,actualOffsetMinutes}=input;
  if(!isValidGregorianDate(year,month,day)
    ||![hour,minute,second,actualOffsetMinutes].every(Number.isInteger)
    ||hour<0||hour>23||minute<0||minute>59||second<0||second>59
    ||Math.abs(actualOffsetMinutes)>840
    ||!['next-day','current-day'].includes(lateZiDay)) throw new RangeError('invalid civil or pillar convention');
  // Lunar-javascript's solar-term instants are on UTC+8. Normalize the supplied instant.
  const reference=new Date(Date.UTC(year,month-1,day,hour,minute+480-actualOffsetMinutes,second));
  const chart=Solar.fromYmdHms(reference.getUTCFullYear(),reference.getUTCMonth()+1,reference.getUTCDate(),
    reference.getUTCHours(),reference.getUTCMinutes(),reference.getUTCSeconds()).getLunar().getEightChar();
  chart.setSect(lateZiDay==='next-day'?1:2);
  return {year:chart.getYear(),month:chart.getMonth(),day:chart.getDay(),hour:chart.getTime(),
    convention:'lunar-javascript-utc+8' as const,lateZiDay,
    utc8Wall:reference.toISOString().slice(0,19)};
}
