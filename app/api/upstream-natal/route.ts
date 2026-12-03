import { readUpstream, validInput } from '@/lib/ziwei/interpretation/upstream-v4/read';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const response = (payload: unknown, status = 200) =>
    Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });

  if (process.env.ZIWEI_V4_ENABLE !== '1') {
    return response({ detail: '原版阅读未启用。请在私人本地实例设置 ZIWEI_V4_ENABLE=1，或使用命令行导出。' }, 503);
  }
  // This source contains separately licensed quotations. Keep the reader local to the user's instance.
  const host = request.headers.get('host') ?? '';
  const origin = request.headers.get('origin');
  if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host) ||
    (origin !== `http://${host}` && origin !== `https://${host}`)) {
    return response({ detail: '原版阅读仅开放给本机同源页面。' }, 403);
  }
  let input: unknown;
  try {
    const body = await request.text();
    if (body.length > 512) return response({ detail: '输入过长。' }, 400);
    input = JSON.parse(body);
  } catch {
    return response({ detail: '无效的排盘参数。' }, 400);
  }
  if (!validInput(input)) return response({ detail: '无效的排盘参数。' }, 400);
  try {
    return response(await readUpstream(input));
  } catch (error) {
    const detail = error instanceof Error && error.message.includes('SHA-256')
      ? '原版分片 SHA-256 校验未通过。'
      : '无法取得或读取原版分片。请检查年份分片、本机 zstd 与网络设置。';
    return response({ detail }, 502);
  }
}
