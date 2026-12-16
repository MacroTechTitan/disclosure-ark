'use client';

import { useActionState, useState } from 'react';
import { createInvite, type InviteState } from '@/app/(site)/console/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(createInvite, {});
  const [role, setRole] = useState<'member' | 'researcher'>('researcher');
  return (
    <form action={action} className="grid max-w-2xl gap-5 rounded-md border border-hairline p-6" data-testid="invite-form">
      <h2 className="font-display text-xl text-ivory">Invite someone</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input id="invite-email" name="email" type="email" required maxLength={254} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="invite-role">Invite as</Label>
          <select id="invite-role" name="role" className="ark-select" value={role} onChange={(e) => setRole(e.target.value as 'member' | 'researcher')}>
            <option value="researcher">Researcher (skips the application, not KYC)</option>
            <option value="member">Reader</option>
          </select>
        </div>
      </div>
      {role === 'researcher' ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="invite-code">Archive code</Label>
            <Input id="invite-code" name="archive_code" required pattern="[A-Za-z0-9]{2,12}" maxLength={12} />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="invite-archive">Archive name</Label>
            <Input id="invite-archive" name="archive_name" required maxLength={160} placeholder="Jane Doe Archive" />
          </div>
        </div>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor="invite-reason">Reason (recorded in the audit log)</Label>
        <Input id="invite-reason" name="reason" required maxLength={2000} />
      </div>
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      {state.ok ? (
        <div role="status" className="grid gap-2 rounded-sm border border-amber/40 bg-amber/5 p-4 text-sm text-ivory" data-testid="invite-result">
          <p>{state.ok}</p>
          {state.link ? (
            <>
              <p className="text-ivory-dim">This link is shown once. It expires in 7 days.</p>
              <code className="break-all font-mono text-xs text-amber" data-testid="invite-link">{state.link}</code>
            </>
          ) : null}
        </div>
      ) : null}
      <div><Button type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create invitation'}</Button></div>
    </form>
  );
}
