import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './ui';

export function Tabs<T extends string>({ label, tabs, value, onChange, children }: {
  label: string; tabs: { id: T; label: string }[]; value: T; onChange: (id: T) => void; children: ReactNode;
}) {
  const id = useId();
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length]!;
    onChange(target.id);
    refs.current.get(target.id)?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="mb-6 inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id} type="button" role="tab" id={`${id}-${t.id}`} aria-selected={t.id === value} aria-controls={`${id}-panel`} tabIndex={t.id === value ? 0 : -1}
            ref={(el) => { if (el) refs.current.set(t.id, el); }}
            onClick={() => onChange(t.id)}
            className={cx('min-h-11 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors duration-150 sm:px-5', t.id === value ? 'bg-accent text-on-accent' : 'text-on-sky hover:bg-raised')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`} key={value} className="rise">{children}</div>
    </>
  );
}
