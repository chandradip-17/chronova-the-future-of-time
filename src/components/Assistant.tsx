import { AlarmClock, ArrowUp, CalendarPlus, ExternalLink, Globe2, Sparkles, Square, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { answer, SUGGESTIONS, type Action, type AssistantContext, type Block } from '../core/assistant';
import { verdict } from '../core/meeting';
import { formatDate, formatDuration, formatTime, MINUTE } from '../core/time';
import { go } from '../hooks/useRoute';
import { askClaude, claudeAvailable } from '../services/assistant';
import { startTimer } from '../services/engine';
import { assistantOpen, chatStore, engineStore, type ChatMessage } from '../state/assistant';
import { travelTo } from '../state/clock';
import { alarmsStore, eventsStore, tasksStore } from '../state/data';
import { notice } from '../state/notices';
import { citiesStore, getHome } from '../state/places';
import { settingsStore, useSettings } from '../state/settings';
import { uid, useStore } from '../state/store';
import { Button, cx, IconButton, Segmented } from './ui';

const context = (): AssistantContext => {
  const { hour12, focusMin, breakMin } = settingsStore.get();
  return { now: Date.now(), home: getHome(), cities: citiesStore.get(), hour12, focusMin, breakMin, events: eventsStore.get(), tasks: tasksStore.get() };
};

const patch = (id: string, change: (m: ChatMessage) => ChatMessage) => chatStore.set((l) => l.map((m) => (m.id === id ? change(m) : m)));

function perform(action: Action) {
  const home = getHome();
  const { hour12, alarmSound } = settingsStore.get();
  switch (action.type) {
    case 'timer':
      startTimer({ title: action.title, autoAdvance: true, taskId: null, phases: [{ kind: /break|timer/i.test(action.title) ? 'timer' : 'focus', label: action.title, ms: action.minutes * MINUTE }] });
      notice('Timer started', `${action.minutes} minutes`, 'good');
      break;
    case 'alarm':
      alarmsStore.set((l) => [...l, { id: uid(), label: action.title, minutes: action.hour * 60 + action.minute, days: [], enabled: true, sound: alarmSound, snoozeMin: 9, snoozedUntil: null }]);
      notice('Alarm set', `It rings once, ${home.name} time, while CHRONOVA is open.`, 'good');
      break;
    case 'events':
      eventsStore.set((l) => [...l, ...action.events.map((e) => ({ ...e, title: e.title.slice(0, 120), id: uid(), zone: home.zone, remindMin: 10 }))]);
      notice(action.events.length === 1 ? 'Event added' : `${action.events.length} events added`, `First one: ${formatTime(action.events[0]!.start, home.zone, hour12)}`, 'good');
      break;
    case 'travel':
      travelTo(action.ts);
      assistantOpen.set(false);
      go('/world');
      break;
    case 'open':
      assistantOpen.set(false);
      go(action.route);
  }
}

const ACTION_ICONS = { timer: Timer, alarm: AlarmClock, events: CalendarPlus, travel: Globe2, open: ExternalLink };

function BlockView({ block, onAsk }: { block: Block; onAsk: (q: string) => void }) {
  const { hour12 } = useSettings();
  if (block.type === 'times') {
    return (
      <ul className="divide-y divide-line">
        {block.rows.map((r, i) => (
          <li key={i} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0"><span className="block font-medium">{r.city}</span><span className="block text-sm text-muted">{r.note}</span></span>
            <span className="tabular shrink-0 text-right"><span className="block font-display text-lg font-semibold">{r.time}</span><span className="block text-sm text-muted">{r.date}</span></span>
          </li>
        ))}
      </ul>
    );
  }
  if (block.type === 'windows') {
    return (
      <ol className="divide-y divide-line">
        {block.options.map((w) => (
          <li key={w.start} className="py-3">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="tabular font-display text-lg font-semibold">{formatTime(w.start, block.homeZone, hour12)}, {formatDate(w.start, block.homeZone, 'medium')}</span><span className="text-sm text-muted">{verdict(w.score).label}, {w.score}</span></p>
            <p className="tabular text-sm text-muted">{w.seats.map((s) => `${s.participant.name} ${formatTime(w.start, s.participant.zone, hour12)}`).join(', ')}</p>
          </li>
        ))}
      </ol>
    );
  }
  if (block.type === 'schedule') {
    return (
      <ol className="grid gap-0.5">
        {block.items.map((i) => (
          <li key={i.start} className={cx('flex gap-3 rounded-lg px-2 py-1.5 text-sm', i.kind === 'focus' && 'bg-raised font-medium', (i.kind === 'break' || i.kind === 'meal') && 'text-muted')}>
            <span className="tabular w-20 shrink-0">{formatTime(i.start, block.zone, hour12)}</span>
            <span className="min-w-0 flex-1">{i.title}</span>
            <span className="shrink-0 text-muted">{formatDuration(i.end - i.start)}</span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="grid gap-1.5">
      {block.items.map((i) => (
        <li key={i.title}>
          {i.detail ? <><p className="font-medium">{i.title}</p><p className="text-sm text-muted">{i.detail}</p></>
            : <button type="button" onClick={() => onAsk(i.title)} className="min-h-11 w-full rounded-xl border border-line px-3 py-2 text-left text-sm font-medium hover:bg-raised">{i.title}</button>}
        </li>
      ))}
    </ul>
  );
}

export default function Assistant() {
  const open = useStore(assistantOpen);
  const messages = useStore(chatStore);
  const preferred = useStore(engineStore);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const engine = available && preferred === 'claude' ? 'claude' : 'device';
  const busy = messages.some((m) => m.pending);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // On touch screens this would open the keyboard over the suggestions.
      if (matchMedia('(pointer: fine)').matches) field.current?.focus();
    }
    if (!open && d.open) d.close();
    if (open) void claudeAvailable().then(setAvailable);
  }, [open]);

  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: 'end' });
  }, [messages, open]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setInput('');
    const id = uid();
    const mine: ChatMessage = { id: uid(), role: 'user', text, blocks: [], actions: [] };
    const history = [...chatStore.get(), mine];
    if (engine === 'device') {
      chatStore.set([...history, { id, role: 'assistant', engine: 'device', ...answer(text, context()) }]);
      return;
    }
    chatStore.set([...history, { id, role: 'assistant', engine: 'claude', text: '', blocks: [], actions: [], pending: true }]);
    const controller = new AbortController();
    request.current = controller;
    try {
      await askClaude(history, context(), (e) => {
        if (e.type === 'text') patch(id, (m) => ({ ...m, text: m.text + e.delta }));
        if (e.type === 'cards') patch(id, (m) => ({ ...m, blocks: [...m.blocks, ...e.blocks], actions: [...m.actions, ...e.actions] }));
        if (e.type === 'error') throw new Error(e.message);
      }, controller.signal);
      patch(id, (m) => ({ ...m, pending: false }));
    } catch (err) {
      if (controller.signal.aborted) {
        patch(id, (m) => ({ ...m, pending: false, text: m.text || 'Stopped.' }));
        return;
      }
      // Fall back openly: say what failed, then answer with the on-device engine.
      const local = answer(text, context());
      patch(id, () => ({ id, role: 'assistant', engine: 'device', ...local, text: `${err instanceof Error ? err.message : 'Claude is unavailable.'} Here is the on-device answer instead. ${local.text}` }));
    }
  };

  return (
    <dialog
      ref={dialog} aria-labelledby="chrono-ai" onClose={() => assistantOpen.set(false)} onClick={(e) => e.target === dialog.current && assistantOpen.set(false)}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-lg border-l border-line bg-solid p-0 text-text backdrop:bg-black/50"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Sparkles size={20} aria-hidden className="text-accent" />
          <h2 id="chrono-ai" className="flex-1 text-lg">CHRONO AI</h2>
          {messages.length > 0 && <IconButton label="Clear the conversation" onClick={() => { request.current?.abort(); chatStore.set([]); }}><Trash2 size={18} aria-hidden /></IconButton>}
          <IconButton label="Close CHRONO AI" onClick={() => assistantOpen.set(false)}><X size={20} aria-hidden /></IconButton>
        </header>
        <div className="border-b border-line px-4 py-3 text-sm text-muted">
          {available ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented label="Answering engine" value={engine} onChange={(v) => engineStore.set(v)} options={[{ value: 'claude', label: 'Claude' }, { value: 'device', label: 'On device' }]} />
              <span>{engine === 'claude' ? 'Your question, cities, events and open tasks are sent to Claude.' : 'Nothing leaves this device.'}</span>
            </div>
          ) : (
            <p>{available === null ? 'Checking for a Claude connection…' : 'Running on this device: private, works offline, and limited to time questions. No AI service is connected.'}</p>
          )}
        </div>
        <div role="log" aria-label="Conversation" aria-live="polite" tabIndex={0} className="flex-1 overflow-y-auto px-4 py-5">
          {messages.length === 0 && (
            <div className="grid gap-4">
              <p className="font-display text-2xl font-semibold leading-tight">What would you like to do with your time?</p>
              <BlockView block={{ type: 'list', items: [...SUGGESTIONS, 'When do the clocks change in London?', 'What should I work on first?'].map((title) => ({ title, detail: '' })) }} onAsk={(q) => void ask(q)} />
            </div>
          )}
          <div className="grid gap-5">
            {messages.map((m) => m.role === 'user' ? (
              <p key={m.id} className="ml-10 justify-self-end rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-on-accent"><span className="sr-only">You: </span>{m.text}</p>
            ) : (
              <article key={m.id} className="grid gap-3" aria-busy={m.pending}>
                {m.text ? <p className="whitespace-pre-line">{m.text}</p> : m.pending && <p className="text-muted">Working it out…</p>}
                {m.blocks.map((b, i) => <div key={i} className="rounded-2xl border border-line px-4 py-2"><BlockView block={b} onAsk={(q) => void ask(q)} /></div>)}
                {m.actions.length > 0 && !m.pending && (
                  <div className="flex flex-wrap gap-2">
                    {m.actions.map((a, i) => {
                      const Icon = ACTION_ICONS[a.type];
                      return <Button key={i} onClick={() => perform(a)} className="text-left"><Icon size={17} aria-hidden />{a.label}</Button>;
                    })}
                  </div>
                )}
                {!m.pending && <p className="text-xs text-muted">{m.engine === 'claude' ? 'Written by Claude, times from the CHRONOVA engine' : 'Answered on this device'}</p>}
              </article>
            ))}
          </div>
          <div ref={end} />
        </div>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(input); }} className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <label htmlFor="ask" className="sr-only">Ask CHRONO AI</label>
          <input ref={field} id="ask" autoComplete="off" value={input} maxLength={1000} onChange={(e) => setInput(e.target.value)} placeholder="Ask about time, meetings or your day" className="min-h-12 min-w-0 flex-1 rounded-xl border border-control bg-raised px-4 text-base placeholder:text-muted" />
          {busy ? <Button className="min-h-12" onClick={() => request.current?.abort()} aria-label="Stop"><Square size={18} aria-hidden /></Button>
            : <Button look="primary" type="submit" className="min-h-12" disabled={!input.trim()} aria-label="Send"><ArrowUp size={20} aria-hidden /></Button>}
        </form>
      </div>
    </dialog>
  );
}
