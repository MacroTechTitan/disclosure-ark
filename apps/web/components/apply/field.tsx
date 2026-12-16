import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = { id: string; label: string; hint?: string; required?: boolean; maxLength?: number };

export function TextField({ id, label, hint, required, maxLength, ...rest }: Props & { type?: string; inputMode?: 'decimal'; defaultValue?: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}{required ? '' : ' (optional)'}</Label>
      <Input id={id} name={id} required={required} maxLength={maxLength} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint ? <p id={`${id}-hint`} className="text-xs text-ivory-faint">{hint}</p> : null}
    </div>
  );
}

export function TextArea({ id, label, hint, required, maxLength, rows = 5 }: Props & { rows?: number }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}{required ? '' : ' (optional)'}</Label>
      <textarea id={id} name={id} required={required} maxLength={maxLength} rows={rows} className="ark-textarea" aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint ? <p id={`${id}-hint`} className="text-xs text-ivory-faint">{hint}</p> : null}
    </div>
  );
}
