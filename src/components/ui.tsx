import { X } from 'lucide-react';
import {
  useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

const BUTTONS = {
  primary: 'bg-accent text-on-accent hover:brightness-110',
  soft: 'bg-raised text-text hover:bg-raised-hover border border-line',
  quiet: 'text-text hover:bg-raised',
  danger: 'text-bad border border-current hover:bg-raised',
} as const;

export function Button({ look = 'soft', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTONS }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-[background-color,filter,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100',
        BUTTONS[look], className,
      )}
      {...rest}
    />
  );
}

export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-grid size-11 shrink-0 place-items-center rounded-xl text-text transition-colors duration-150 hover:bg-raised-hover disabled:opacity-40', className)}
      {...rest}
    />
  );
}

export function Panel({ title, action, children, className, id }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={title ? headingId : undefined} className={cx('glass min-w-0 rounded-3xl p-5 sm:p-6', className)}>
      {title && (
        <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id={headingId} className="text-lg">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-2 text-on-sky">{children}</p>
      </div>
      {action}
    </header>
  );
}

export function Switch({ checked, onChange, label, hideLabel }: { checked: boolean; onChange: (v: boolean) => void; label: string; hideLabel?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className={hideLabel ? 'sr-only' : 'text-sm'}>{label}</span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full border border-control bg-raised transition-colors duration-150 peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
        <span className="absolute left-1 top-1 size-5 rounded-full bg-text transition-transform duration-150 peer-checked:translate-x-5 peer-checked:bg-on-accent" />
      </span>
    </label>
  );
}

export interface Option<T extends string | number> {
  value: T;
  label: ReactNode;
  name?: string;
}

/** A radio group that looks like a segmented control. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className }: {
  label: string; value: T; options: Option<T>[]; onChange: (v: T) => void; className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-line bg-raised p-1">
        {options.map((o) => (
          <label key={o.value} className="relative">
            <input type="radio" name={name} className="peer absolute inset-0 cursor-pointer opacity-0" checked={o.value === value} onChange={() => onChange(o.value)} aria-label={o.name} />
            <span className="flex min-h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium text-muted transition-colors duration-150 peer-checked:bg-accent peer-checked:text-on-accent peer-hover:not-peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const FIELD = 'min-h-11 w-full min-w-0 rounded-xl border border-control bg-raised px-3 text-base text-text placeholder:text-muted sm:text-sm';

export function Field({ label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input id={id} className={cx(FIELD, error && 'border-bad')} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...rest} />
      {note && <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cx('mt-1.5 text-sm', error ? 'text-bad' : 'text-muted')}>{note}</p>}
    </div>
  );
}

export function SelectField({ label, hideLabel, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hideLabel?: boolean }) {
  const id = useId();
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium'}>{label}</label>
      <select id={id} className={FIELD} {...rest}>{children}</select>
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, format, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; format: (v: number) => string; onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex justify-between text-sm">
        <label htmlFor={id}>{label}</label>
        <span className="tabular text-muted">{format(value)}</span>
      </div>
      <input
        id={id} type="range" className="slider" min={min} max={max} step={step} value={value} aria-valuetext={format(value)}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/** Native dialog: focus trapping, Escape and inert background come from the browser. */
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal focuses the first button, which is Close. A form should start in its first field.
      d.querySelector<HTMLElement>('input, select, textarea')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx('m-auto max-h-[92dvh] w-[min(94vw,var(--w))] overflow-y-auto rounded-3xl border border-line bg-solid p-0 text-text shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm', wide ? '[--w:44rem]' : '[--w:30rem]')}
    >
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={id} className="text-xl">{title}</h2>
            <IconButton label="Close" onClick={onClose}><X size={20} aria-hidden /></IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({ open, title, body, confirm, onConfirm, onClose }: {
  open: boolean; title: string; body: string; confirm: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <p className="text-muted">{body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button onClick={onClose}>Keep it</Button>
        <Button look="danger" onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
      </div>
    </Dialog>
  );
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-2 rounded-2xl border border-dashed border-control px-5 py-7">
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="max-w-prose text-sm text-muted">{children}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function DayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Repeat on</legend>
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <label key={d} className="relative">
            <input
              type="checkbox" className="peer absolute inset-0 cursor-pointer opacity-0" checked={value.includes(d)} aria-label={names[d]}
              onChange={(e) => onChange(e.target.checked ? [...value, d].sort() : value.filter((x) => x !== d))}
            />
            <span className="grid size-11 place-items-center rounded-xl border border-control text-sm text-muted peer-checked:border-accent peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              {names[d]!.slice(0, 2)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
