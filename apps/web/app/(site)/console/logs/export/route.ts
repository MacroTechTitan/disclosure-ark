import { NextResponse, type NextRequest } from 'next/server';
import { createClient, getViewer } from '@/lib/supabase/server';
import type { AccessRow } from '@/components/console/access-table';
import { logArgs } from '../page';

const cell = (v: unknown) => {
  const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Quote everything; neutralise spreadsheet formulas (CSV injection).
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** CSV export of the filtered access log. The export itself is written to the audit log. */
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.access.is_keyholder) return new NextResponse('Keyholders only', { status: 403 });
  const p = request.nextUrl.searchParams;
  const filters = { member: p.get('member') ?? undefined, record: p.get('record') ?? undefined, from: p.get('from') ?? undefined, to: p.get('to') ?? undefined };
  const supabase = await createClient();
  const { data: raw, error } = await supabase.rpc('console_access_log', logArgs(filters, 10000));
  const data = (Array.isArray(raw) ? raw : []) as AccessRow[];
  if (error) return new NextResponse('Export failed', { status: 500 });
  const audit = await supabase.rpc('console_log_action', {
    p_action: 'console.access_log.export',
    p_reason: null,
    p_meta: { filters, rows: data.length },
  });
  if (audit.error) return new NextResponse('Export refused: it could not be audited', { status: 500 });
  const header = ['id', 'at', 'user_id', 'email', 'action', 'record_id', 'ark_id', 'ip', 'user_agent', 'meta', 'row_hash'];
  const body = [header.join(','), ...data.map((r) => [r.id, r.at, r.user_id, r.email, r.action, r.record_id, r.ark_id, r.ip, r.ua, r.meta, r.row_hash].map(cell).join(','))].join('\r\n');
  return new NextResponse(body + '\r\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="access-log-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
