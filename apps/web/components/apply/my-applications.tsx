import { createClient } from '@/lib/supabase/server';
import { answerInfoRequest } from '@/app/(site)/apply/actions';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const STATUS: Record<string, string> = {
  submitted: 'Received, waiting for review',
  info_requested: 'More information requested',
  approved: 'Approved',
  declined: 'Declined',
};

/** The signed-in member's own applications of one type (RLS shows only their own). */
export async function MyApplications({ type, back }: { type: 'researcher_deposit' | 'keyholder'; back: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('applications')
    .select('id, public_name, status, decision_note, created_at')
    .eq('type', type)
    .order('created_at', { ascending: false });
  if (!data?.length) return null;
  return (
    <section aria-labelledby="my-apps" className="mb-12 rounded-md border border-hairline p-6" data-testid="my-applications">
      <h2 id="my-apps" className="font-display text-xl text-ivory">Your requests</h2>
      <ul className="mt-4 grid gap-6">
        {data.map((a) => (
          <li key={a.id} className="grid gap-2">
            <p className="text-ivory">
              {a.public_name} · <span className="font-mono text-sm text-amber" data-testid="application-status">{STATUS[a.status] ?? a.status}</span>
            </p>
            <p className="text-xs text-ivory-faint">Sent {new Date(a.created_at).toUTCString()}</p>
            {a.status === 'info_requested' ? (
              <form action={answerInfoRequest} className="grid max-w-2xl gap-3">
                <p className="text-sm text-ivory-dim">A Keyholder asked: {a.decision_note}</p>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="back" value={back} />
                <Label htmlFor={`answer-${a.id}`}>Your answer</Label>
                <textarea id={`answer-${a.id}`} name="answer" required rows={4} className="ark-textarea" />
                <div><Button type="submit">Send answer</Button></div>
              </form>
            ) : a.status === 'declined' && a.decision_note ? (
              <p className="text-sm text-ivory-dim">Note from the Keyholders: {a.decision_note}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
