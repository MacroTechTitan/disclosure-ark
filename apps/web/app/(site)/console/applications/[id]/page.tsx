import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireKeyholder, rpcRows } from '@/lib/console';
import { Flash, fmt } from '@/components/console/chain-badge';
import { STATUS_LABEL, TYPE_LABEL, type ConsoleApplication } from '@/components/console/types';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { reviewApplication } from '../../actions';

export const metadata = { title: 'Application' };

const suggestCode = (name: string) =>
  name
    .split(/\s+/)
    .map((w, i, all) => (i === all.length - 1 ? w : w.charAt(0)))
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);

export default async function ApplicationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const { supabase, viewer } = await requireKeyholder(`/console/applications/${id}`);
  const { ok, error } = await searchParams;
  const data = await rpcRows<ConsoleApplication>(supabase.rpc('console_applications'));
  const a = data?.find((x) => x.id === id);
  if (!a) notFound();
  const open = a.status === 'submitted' || a.status === 'info_requested';
  const own = a.user_id === viewer.userId;
  const refs = (a.references ?? []).map((r) => (typeof r === 'string' ? r : r.text ?? '')).filter(Boolean);
  const details = Object.entries(a.details ?? {}).filter(([, v]) => v && (typeof v !== 'object' || (Array.isArray(v) && v.length)));

  const facts: [string, React.ReactNode][] = [
    ['Type', TYPE_LABEL[a.type]],
    ['Status', <span key="s" data-testid="application-status">{STATUS_LABEL[a.status]}</span>],
    ['Applicant', `${a.public_name} (${a.email})`],
    ['Account name', a.display_name],
    ['Field', a.field],
    ['Subject', a.subject],
    ['Years', a.years],
    ['Estimated size', a.est_size_gb != null ? `${a.est_size_gb} GB` : null],
    ['File types', a.file_types?.join(', ')],
    ['Received', fmt(a.created_at)],
    ['Last change', fmt(a.updated_at)],
  ];

  return (
    <>
      <PageIntro eyebrow={TYPE_LABEL[a.type]} title={a.public_name} />
      <p className="-mt-6 mb-8 text-sm"><Link className="text-amber underline underline-offset-4" href="/console/applications">All applications</Link></p>
      <Flash ok={ok} error={error} />
      <dl className="mb-10 grid max-w-3xl grid-cols-[180px_1fr] gap-x-6 gap-y-2 text-sm">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-ivory-faint">{k}</dt><dd className="text-ivory">{v}</dd></div>
        ))}
      </dl>
      <div className="mb-10 grid max-w-3xl gap-6">
        {a.material_description ? <Block title="Material">{a.material_description}</Block> : null}
        {a.rights_statement ? <Block title="Rights statement">{a.rights_statement}</Block> : null}
        {details.map(([k, v]) => (
          <Block key={k} title={k.replace(/_/g, ' ')}>{Array.isArray(v) ? v.join('\n') : String(v)}</Block>
        ))}
        {refs.length ? <Block title="References">{refs.join('\n')}</Block> : null}
        {a.decision_note ? <Block title="Last decision note">{a.decision_note}</Block> : null}
      </div>
      {a.type === 'keyholder' ? (
        <p className="mb-6 text-sm text-ivory-dim" data-testid="approval-count">
          Keyholder approvals: {a.approvals} of 2{a.approved_by_me ? ' (including yours)' : ''}. A site admin can approve alone.
        </p>
      ) : null}

      {!open ? null : own ? (
        <p className="text-ivory-dim">You cannot review your own application.</p>
      ) : (
        <form action={reviewApplication} className="grid max-w-2xl gap-5 rounded-md border border-hairline p-6" data-testid="review-form">
          <input type="hidden" name="id" value={a.id} />
          <h2 className="font-display text-xl text-ivory">Decision</h2>
          {a.type === 'researcher_deposit' ? (
            <fieldset className="grid gap-4 sm:grid-cols-3">
              <legend className="mb-2 text-sm text-ivory-dim">Used only when approving: the new Researcher Archive.</legend>
              <div className="grid gap-2">
                <Label htmlFor="archive_code">Archive code</Label>
                <Input id="archive_code" name="archive_code" defaultValue={suggestCode(a.public_name)} pattern="[A-Za-z0-9]{2,12}" maxLength={12} />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="archive_name">Archive name</Label>
                <Input id="archive_name" name="archive_name" defaultValue={`${a.public_name} Archive`} maxLength={160} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="quota_gb">Quota (GB)</Label>
                <Input id="quota_gb" name="quota_gb" inputMode="decimal" defaultValue={String(Math.max(50, Math.ceil(Number(a.est_size_gb ?? 0) * 1.5)))} />
              </div>
            </fieldset>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor="reason">Reason (recorded in the audit log)</Label>
            <textarea id="reason" name="reason" required rows={3} maxLength={5000} className="ark-textarea" />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" name="decision" value="approved" disabled={a.approved_by_me}>
              {a.type === 'keyholder' ? (a.approved_by_me ? 'You approved' : 'Approve') : 'Approve and create archive'}
            </Button>
            <Button type="submit" name="decision" value="info_requested" variant="outline">Request more info</Button>
            <Button type="submit" name="decision" value="declined" variant="ghost">Decline</Button>
          </div>
        </form>
      )}
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 font-mono text-xs uppercase tracking-[0.18em] text-ivory-faint">{title}</h2>
      <p className="whitespace-pre-wrap text-ivory-dim">{children}</p>
    </section>
  );
}
