import { AlarmClock } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatTime } from '../core/time';
import { audioBlocked } from '../services/audio';
import { dismissAlarm, snoozeAlarm } from '../services/engine';
import { ringingStore } from '../state/notices';
import { useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { Button } from './ui';

export function AlarmOverlay() {
  const ringing = useStore(ringingStore);
  const home = useHome();
  const { hour12, volume } = useSettings();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    // Focus lands on Snooze, the first button: a stray key press should not silence an alarm for good.
    if (ringing && !d.open) d.showModal();
    if (!ringing && d.open) d.close();
  }, [ringing]);

  return (
    <dialog
      ref={ref} role="alertdialog" aria-labelledby="ringing-label"
      onCancel={(e) => { e.preventDefault(); snoozeAlarm(); }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-bg text-text backdrop:bg-black"
    >
      {ringing && (
        <div className="grid min-h-full place-content-center justify-items-center gap-8 p-6 text-center">
          <span className="relative grid size-28 place-items-center">
            <span aria-hidden className="ring-out absolute inset-0 rounded-full border-2 border-accent" />
            <span className="grid size-28 place-items-center rounded-full bg-accent text-on-accent"><AlarmClock size={48} aria-hidden /></span>
          </span>
          <div>
            <p className="tabular font-display text-[clamp(4rem,18vw,11rem)] font-semibold leading-none tracking-tight">{formatTime(ringing.at, home.zone, hour12)}</p>
            <h2 id="ringing-label" className="mt-4 text-2xl sm:text-3xl">{ringing.label}</h2>
            {(volume === 0 || audioBlocked()) && (
              <p className="mt-3 text-muted">{volume === 0 ? 'Sound is off in the Studio.' : 'Your browser is blocking sound until you interact with the page.'}</p>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            <Button className="min-h-14 px-8 text-base" onClick={snoozeAlarm}>Snooze {ringing.snoozeMin} min</Button>
            <Button look="primary" className="min-h-14 px-10 text-base" onClick={dismissAlarm}>Stop alarm</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
