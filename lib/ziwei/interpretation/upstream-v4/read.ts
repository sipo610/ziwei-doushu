import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { generateChart } from '../../algorithm';
import { isCivilIso } from '../dynamic';
import { findCorrections } from './corrections';
import { dimensionKeys, upstreamSource, type UpstreamReading, type UpstreamRow } from './model';
import yearHashes from './year-sha256.json';

const manifest: Record<string, string> = yearHashes;
const run = promisify(execFile);
const downloads = new Map<number, Promise<string>>();
const maximumBytes = 8_000_000;

export type ReadingInput = {
  chartDate: string; hours: number[]; gender: 'male' | 'female'; leapMonth: string;
};

export function validInput(value: unknown): value is ReadingInput {
  if (!value || typeof value !== 'object') return false;
  const { chartDate, hours, gender, leapMonth } = value as Partial<ReadingInput>;
  return typeof chartDate === 'string' && isCivilIso(chartDate)
    && Array.isArray(hours) && hours.length > 0 && hours.length <= 2 && new Set(hours).size === hours.length
    && hours.every(h => Number.isInteger(h) && h >= 0 && h < 12)
    && (gender === 'male' || gender === 'female')
    && typeof leapMonth === 'string' && ['split', 'next-month', 'prev-month', 'origin-month'].includes(leapMonth);
}

async function verified(path: string, year: number) {
  const {size} = await stat(path);
  if (size <= 0 || size > maximumBytes) throw new Error('原版年份分片大小无效');
  const sha = createHash('sha256');
  for await (const bytes of createReadStream(path)) sha.update(bytes);
  if (sha.digest('hex') !== manifest[year]) throw new Error('原版年份分片 SHA-256 不匹配');
  return path;
}

async function ensureShard(year: number): Promise<string> {
  const customDir = process.env.ZIWEI_V4_DATA_DIR;
  const dir = customDir || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ziwei-v4-13d');
  const name = `year-${year}.jsonl.zst`;
  const file = join(dir, name);
  if (customDir) return verified(file, year);
  const pending = downloads.get(year);
  if (pending) return pending;
  const load = (async () => {
    const exists = await access(file).then(() => true, (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      return false;
    });
    if (exists) return verified(file, year);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const tmp = await mkdtemp(join(dir, 'download-'));
    try {
      const path = join(tmp, name);
      await run('curl', ['--fail', '--silent', '--show-error', '--location', '--proto', '=https',
        '--proto-redir', '=https', '--max-time', '70', '--max-filesize', String(maximumBytes), '--output', path,
        `https://github.com/Renhuai123/ziwei-doushu/releases/download/v4.0-13d/${name}`]);
      await verified(path, year);
      await rename(path, file);
      return file;
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  })();
  downloads.set(year, load);
  try {
    return await load;
  } finally {
    downloads.delete(year);
  }
}

async function findRows(path: string, keys: string[]) {
  const pending = new Set(keys);
  const rows = new Map<string, UpstreamRow>();
  const zstd = spawn('zstd', ['-dc', '--long=27', '--', path], { stdio: ['ignore', 'pipe', 'ignore'] });
  const exit = new Promise<number | null>((resolve, reject) => {
    zstd.once('error', reject);
    zstd.once('close', resolve);
  });
  // A missing zstd may reject before the reader ends.
  void exit.catch(() => {});
  const lines = createInterface({ input: zstd.stdout, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      const key = /^\{"k":"([^"]+)"/.exec(line)?.[1];
      if (!key || !pending.has(key)) continue;
      const row = JSON.parse(line) as UpstreamRow;
      if (!row.c || Object.keys(row.c).length !== dimensionKeys.length
        || dimensionKeys.some(d => typeof row.c[d] !== 'string' || !row.c[d].trim())) {
        throw new Error('原版数据行的十三维结构不完整');
      }
      rows.set(key, row);
      pending.delete(key);
      if (pending.size === 0) break;
    }
    if (pending.size > 0 && await exit !== 0) throw new Error('原版年份分片解压失败');
  } finally {
    lines.close();
    if (zstd.exitCode === null) zstd.kill();
    await exit;
  }
  return rows;
}

export async function readUpstream(input: ReadingInput): Promise<UpstreamReading[]> {
  if (!validInput(input)) throw new RangeError('invalid upstream reading input');
  const { chartDate, hours, gender, leapMonth } = input;
  const [year, month, day] = chartDate.split('-').map(Number);
  if (!Object.hasOwn(manifest, year)) return hours.map(() =>
    ({ status: 'out-of-range', detail: '原版十三维数据仅覆盖 1950–2026 年的公历排盘日。' }));
  if (leapMonth !== 'split') return hours.map(() =>
    ({ status: 'unsupported-profile', detail: '当前使用非闰月分半配置；原版十三维数据只提供闰月分半的记录。' }));
  const keys = hours.map(hour => `${chartDate}-${hour}-${gender}`);
  const rows = await findRows(await ensureShard(year), keys);
  return hours.map((hour, index) => {
    const row = rows.get(keys[index]);
    if (!row) return { status: 'no-record', detail: '原版分片中未找到这个排盘日、时辰及性别的完整记录。' };
    if (row.y !== year || row.m !== month || row.d !== day || row.h !== hour || row.g !== gender) {
      return { status: 'chart-mismatch', detail: '原版行键与记录的排盘参数不一致。' };
    }
    const sourceChart = generateChart({ year, month, day, hour, gender }, { brightnessSchool: 'XD2', leapMonth: 'split' });
    const chief = sourceChart.palaces.find(p => p.isMingGong)?.stars.find(s => s.type === 'major')?.name ?? null;
    if (chief !== row.ms) return { status: 'chart-mismatch', detail: '原版记录的命宫首主星与现代修正 v2 复算不一致。' };
    return { status: 'available', source: upstreamSource, sha256: manifest[year], original: row,
      corrections: findCorrections(row, sourceChart) };
  });
}
