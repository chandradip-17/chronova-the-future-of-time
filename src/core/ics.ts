/** iCalendar export, readable by Google Calendar, Outlook and Apple Calendar. */
export interface IcsEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  remindMin: number | null;
}

const stamp = (ts: number) => `${new Date(ts).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Lines longer than 75 bytes must be folded (RFC 5545, 3.1). */
function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > 74) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += ch;
    bytes += size;
  }
  return [...out, current].join('\r\n');
}

export function toIcs(events: IcsEvent[], now: number): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CHRONOVA//Planner//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@chronova`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`, `SUMMARY:${escape(e.title)}`);
    if (e.remindMin !== null) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(e.title)}`, `TRIGGER:-PT${e.remindMin}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
