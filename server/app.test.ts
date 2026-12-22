// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cityById } from '../src/core/cities';
import { createApp, type AppOptions } from './app';

const open: Server[] = [];
const listen = async (server: Server) => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  open.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const serve = (options: AppOptions) => listen(createServer(createApp({ dist: 'does-not-exist', ...options })));
afterEach(() => {
  open.splice(0).forEach((s) => { s.closeAllConnections(); s.close(); });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const context = {
  home: cityById('mumbai'), cities: [cityById('london')], hour12: true, focusMin: 25, breakMin: 5,
  events: [{ id: '1', title: 'Standup', start: Date.now() + 3_600_000, end: Date.now() + 5_400_000 }],
  tasks: [{ id: '1', title: 'Report', priority: 'high', done: false, due: null }],
};
const ask = (base: string, body: unknown, headers = {}) =>
  fetch(`${base}/api/assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const valid = { messages: [{ role: 'user', text: 'Convert 9 AM to London' }], context };
const events = async (res: Response) => (await res.text()).split('\n\n').filter(Boolean).map((f) => JSON.parse(f.slice(6)));

describe('api', () => {
  it('reports honestly whether Claude is connected', async () => {
    expect(await (await fetch(`${await serve({ aiEnabled: false })}/api/status`)).json()).toEqual({ ai: false });
    expect(await (await fetch(`${await serve({ aiEnabled: true })}/api/status`)).json()).toEqual({ ai: true });
  });
  it('sets security headers and hides the framework', async () => {
    const res = await fetch(`${await serve({ aiEnabled: false })}/api/status`);
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });
  it('sends the same security headers from Vercel as from this server', async () => {
    const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] };
    const res = await fetch(`${await serve({ aiEnabled: false })}/api/status`);
    for (const { key, value } of headers[0]!.headers) expect(res.headers.get(key), key).toBe(value);
  });

  it('refuses when no credentials are configured', async () => {
    expect((await ask(await serve({ aiEnabled: false }), valid)).status).toBe(503);
  });
  it('rejects invalid, oversized and cross-site requests before calling Claude', async () => {
    const run = vi.fn();
    const base = await serve({ aiEnabled: true, run });
    const statuses = await Promise.all([
      ask(base, {}), ask(base, { ...valid, messages: [{ role: 'system', text: 'x' }] }),
      ask(base, { ...valid, context: { ...context, home: { ...context.home, zone: 'Mars/Base' } } }),
      ask(base, { ...valid, pad: 'x'.repeat(70_000) }), ask(base, valid, { Origin: 'https://evil.example' }),
    ].map(async (r) => (await r).status));
    expect(statuses).toEqual([400, 400, 400, 413, 403]);
    expect(run).not.toHaveBeenCalled();
  });
  it('limits how often one address can ask', async () => {
    const base = await serve({ aiEnabled: true, limit: 2, run: async () => {} });
    const codes = [];
    for (let i = 0; i < 3; i++) codes.push((await ask(base, valid)).status);
    expect(codes).toEqual([200, 200, 429]);
  });
  it('streams an error message without leaking internals', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const base = await serve({ aiEnabled: true, run: async () => { throw new Error('secret sk-ant-123'); } });
    const out = await events(await ask(base, valid));
    expect(out).toEqual([{ type: 'error', message: 'Claude could not answer just now.' }]);
  });
});

/** A stand-in for the Messages API that answers with scripted streams. */
async function fakeClaude(turns: object[][]) {
  const requests: { headers: Record<string, unknown>; body: any }[] = [];
  const url = await listen(createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c)).on('end', () => {
      requests.push({ headers: req.headers, body: JSON.parse(raw) });
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const e of turns[requests.length - 1] ?? []) res.write(`event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.end();
    });
  }));
  vi.stubEnv('ANTHROPIC_BASE_URL', url);
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  return requests;
}
const turn = (block: object, delta: object, stop_reason: string) => [
  { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: block },
  { type: 'content_block_delta', index: 0, delta },
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 5 } },
  { type: 'message_stop' },
];
const text = (t: string, stop = 'end_turn') => turn({ type: 'text', text: '' }, { type: 'text_delta', text: t }, stop);
const tool = (name: string, input: object) => turn({ type: 'tool_use', id: 't1', name, input: {} }, { type: 'input_json_delta', partial_json: JSON.stringify(input) }, 'tool_use');

describe('Claude, through the real SDK', () => {
  it('runs the time engine as a tool and streams the answer', async () => {
    const requests = await fakeClaude([tool('convert_time', { time: '9 AM', from: 'home', to: ['London'], day: 0 }), text('Early for London.')]);
    const out = await events(await ask(await serve({ aiEnabled: true }), valid));
    expect(out.map((e) => e.type)).toEqual(['cards', 'text', 'done']);
    expect(out[0].blocks[0].rows.map((r: { city: string }) => r.city)).toEqual(['Mumbai', 'London']);
    expect(out[1].delta).toBe('Early for London.');

    const [first, second] = requests;
    expect(String(first!.headers.authorization ?? first!.headers['x-api-key'])).toMatch(/test-key$/);
    expect(first!.body).toMatchObject({ model: 'claude-opus-5-6', stream: true, fallbacks: 'default', output_config: { effort: 'low' } });
    expect(first!.body.messages.at(-1).content).toContain('Standup');
    // The computed times go back to the model.
    const result = second!.body.messages.at(-1).content[0];
    expect(result).toMatchObject({ type: 'tool_result', tool_use_id: 't1' });
    expect(JSON.stringify(result)).toContain('London');
  });
  it('returns an unknown city to the model as a tool error', async () => {
    const requests = await fakeClaude([tool('current_time', { cities: ['Zzyzx'] }), text('I do not know that place.')]);
    const out = await events(await ask(await serve({ aiEnabled: true }), valid));
    expect(out.at(-1)).toEqual({ type: 'done' });
    expect(requests[1]!.body.messages.at(-1).content[0].is_error).toBe(true);
  });
  it('explains a refusal instead of showing an empty answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await fakeClaude([text('', 'refusal')]);
    const out = await events(await ask(await serve({ aiEnabled: true }), valid));
    expect(out.at(-1)).toMatchObject({ type: 'error', message: expect.stringContaining('declined') });
  });
});
