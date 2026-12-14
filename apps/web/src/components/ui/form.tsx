import * as React from 'react';
import { cn } from '@/lib/utils';

// Border at ≥3:1 against white (WCAG 1.4.11) so empty fields are easy to spot; brand ring on focus, red when invalid.
const field = 'block w-full rounded-lg border border-line-strong bg-white px-3 text-sm text-ink shadow-xs placeholder:text-ink-muted/60 transition-colors hover:border-ink-muted focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-100 disabled:bg-sand-50 disabled:hover:border-line-strong aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/15';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(field, 'h-11', className)} {...p} />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(field, 'min-h-24 py-2', className)} {...p} />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(field, 'h-11 pr-8', className)} {...p} />
));
Select.displayName = 'Select';

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-1.5 block text-sm font-medium text-ink', className)} {...p} />;
}

/** Label + control + help/error text, wired up for screen readers. */
export function Field({ id, label, error, help, required, children, className }: { id: string; label: React.ReactNode; error?: string; help?: React.ReactNode; required?: boolean; children: React.ReactElement<Record<string, unknown>>; className?: string }) {
  const describedBy = [error ? `${id}-error` : null, help ? `${id}-help` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Label>
      {React.cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {help && !error && <p id={`${id}-help`} className="mt-1 text-xs text-ink-muted">{help}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function Checkbox({ label, className, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-start gap-2.5 text-sm leading-5 text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60', className)}>
      {/* Pinned to the first line of the label so long, wrapping labels stay aligned. */}
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 cursor-[inherit] rounded border-line accent-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500" {...p} />
      <span className="min-w-0 flex-1">{label}</span>
    </label>
  );
}
