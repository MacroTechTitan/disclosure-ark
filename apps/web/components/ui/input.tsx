import * as React from 'react';
import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-10 w-full rounded-sm border border-input bg-ink-900 px-3 py-2 text-base text-ivory placeholder:text-ivory-faint md:text-sm',
        'focus-visible:border-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/30',
        'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
