'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient, getViewer } from '@/lib/supabase/server';
import { friendlyDbError } from '@/lib/db-errors';

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 20);

async function requireMember(path: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!viewer.access.is_member) redirect('/verify');
  return viewer;
}

/** "Request to deposit your research archive" (SPEC §2, §3 applications, homepage card). */
export async function submitDeposit(form: FormData) {
  await requireMember('/apply');
  const size = Number(text(form, 'est_size_gb', 20));
  const row = {
    type: 'researcher_deposit' as const,
    public_name: text(form, 'public_name', 160),
    field: text(form, 'field', 200) || null,
    subject: text(form, 'subject', 500) || null,
    years: text(form, 'years', 120) || null,
    material_description: text(form, 'material_description', 10000),
    est_size_gb: Number.isFinite(size) && size >= 0 ? size : null,
    file_types: text(form, 'file_types', 500).split(/[,\s]+/).map((t) => t.replace(/^\./, '').toLowerCase()).filter(Boolean).slice(0, 40),
    rights_statement: text(form, 'rights_statement', 5000),
    references: lines(text(form, 'references', 4000)).map((l) => ({ text: l })),
  };
  if (row.public_name.length < 2 || !row.material_description || !row.rights_statement) {
    redirect('/apply?error=' + encodeURIComponent('Your public name, a description of the material and a rights statement are required.'));
  }
  const supabase = await createClient();
  const { error } = await supabase.from('applications').insert(row);
  if (error) redirect('/apply?error=' + encodeURIComponent(friendlyDbError(error)));
  revalidatePath('/apply');
  redirect('/apply?submitted=1');
}

/** "Request to become a Keyholder" (homepage card: who you are, history, why; references). */
export async function submitKeyholder(form: FormData) {
  await requireMember('/apply/keyholder');
  const row = {
    type: 'keyholder' as const,
    public_name: text(form, 'public_name', 160),
    field: text(form, 'field', 200) || null,
    details: {
      who: text(form, 'who', 4000),
      history: text(form, 'history', 6000),
      motivation: text(form, 'motivation', 4000),
      references: lines(text(form, 'references', 4000)),
      location: text(form, 'location', 200),
    },
  };
  if (row.public_name.length < 2 || !row.details.history || !row.details.motivation) {
    redirect('/apply/keyholder?error=' + encodeURIComponent('Your name, your history with the field and why you want to help are required.'));
  }
  const supabase = await createClient();
  const { error } = await supabase.from('applications').insert(row);
  if (error) redirect('/apply/keyholder?error=' + encodeURIComponent(friendlyDbError(error)));
  revalidatePath('/apply/keyholder');
  redirect('/apply/keyholder?submitted=1');
}

/** Answer a keyholder's request for more information. */
export async function answerInfoRequest(form: FormData) {
  const back = text(form, 'back', 100) === '/apply/keyholder' ? '/apply/keyholder' : '/apply';
  await requireMember(back);
  const answer = text(form, 'answer', 6000);
  if (!answer) redirect(`${back}?error=` + encodeURIComponent('Write your answer first.'));
  const supabase = await createClient();
  const { error } = await supabase.rpc('resubmit_application', {
    p_id: text(form, 'id', 64),
    p_details: { answer, answered_at: new Date().toISOString() },
  });
  if (error) redirect(`${back}?error=` + encodeURIComponent(friendlyDbError(error)));
  revalidatePath(back);
  redirect(`${back}?submitted=1`);
}
