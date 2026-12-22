import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { dismissNotice, noticesStore } from '../state/notices';
import { useStore } from '../state/store';
import { cx, IconButton } from './ui';

const ICONS = { info: Info, good: CheckCircle2, warn: AlertTriangle };
const TONES = { info: 'text-accent', good: 'text-good', warn: 'text-warn' };

export function Notices() {
  const notices = useStore(noticesStore);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-24 z-50 grid justify-items-end gap-2 md:bottom-5 md:left-auto md:right-5 md:w-96">
      {notices.map((n) => {
        const Icon = ICONS[n.tone];
        return (
          <div key={n.id} className="rise pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-line bg-solid p-3 pl-4 shadow-2xl">
            <Icon size={20} aria-hidden className={cx('mt-2.5 shrink-0', TONES[n.tone])} />
            <div className="min-w-0 flex-1 py-2 text-sm">
              <p className="font-semibold">{n.title}</p>
              {n.detail && <p className="text-muted">{n.detail}</p>}
            </div>
            <IconButton label="Dismiss" onClick={() => dismissNotice(n.id)}><X size={18} aria-hidden /></IconButton>
          </div>
        );
      })}
    </div>
  );
}
