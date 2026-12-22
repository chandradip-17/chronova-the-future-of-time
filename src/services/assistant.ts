import type { Action, AssistantContext, Block } from '../core/assistant';
import type { ChatMessage } from '../state/assistant';

export type StreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'cards'; blocks: Block[]; actions: Action[] }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** Whether this deployment has Claude behind it. Static hosting answers false. */
export async function claudeAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/status', { signal: AbortSignal.timeout(4000) });
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return false;
    return ((await res.json()) as { ai?: boolean }).ai === true;
  } catch {
    return false;
  }
}

export async function askClaude(history: ChatMessage[], ctx: AssistantContext, onEvent: (e: StreamEvent) => void, signal: AbortSignal) {
  const usable = history.filter((m) => m.text && !m.error).slice(-19);
  while (usable.length && usable[0]!.role !== 'user') usable.shift();
  const { home, cities, hour12, focusMin, breakMin, now } = ctx;
  const res = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      messages: usable.map((m) => ({ role: m.role, text: m.text.slice(0, 4000) })),
      context: {
        home, cities: cities.slice(0, 40), hour12, focusMin, breakMin,
        events: ctx.events.filter((e) => e.end > now).slice(0, 50).map(({ id, title, start, end }) => ({ id, title, start, end })),
        tasks: ctx.tasks.filter((t) => !t.done).slice(0, 50).map(({ id, title, priority, done, due }) => ({ id, title, priority, done, due })),
      },
    }),
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'The assistant server did not answer.');
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const frames = buffer.split('\n\n');
    buffer = frames.pop()!;
    for (const frame of frames) {
      if (!frame.startsWith('data: ')) continue;
      const event = JSON.parse(frame.slice(6)) as StreamEvent;
      if (event.type === 'done' || event.type === 'error') finished = true;
      onEvent(event);
    }
  }
  if (!finished) throw new Error('The connection closed before the answer was complete.');
}
