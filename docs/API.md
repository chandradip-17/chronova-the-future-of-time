# API integrations

## Open-Meteo: weather and place search

Called from the browser. No key is needed.

| Use | Endpoint | Sent |
|---|---|---|
| Current weather | `api.open-meteo.com/v1/forecast` | Coordinates of the home city, rounded to two decimals |
| Worldwide city search | `geocoding-api.open-meteo.com/v1/search` | The search text |

Requests time out after 10 seconds and weather is reused for 10 minutes. If the service fails, the app says weather is unavailable and offers a retry. It never shows invented values. Sunrise and sunset are calculated on the device, so they keep working.

Check Open-Meteo's terms before commercial use.

## Claude: CHRONO AI

The browser never talks to Claude directly and never sees a credential.

```
browser  ->  POST /api/assistant  ->  Claude
                    |                    |
                    +-- time engine  <---+  tool calls
```

Claude decides what to compute. The same tested functions that power the interface do the arithmetic: `current_time`, `convert_time`, `find_meeting_time`, `next_clock_change`, `plan_day`, `rank_tasks`. `offer_timer` and `offer_alarm` only show a button. Nothing is created until the person presses it.

### Endpoints

`GET /api/status` returns `{ "ai": true | false }`: whether credentials are configured. It does not test them.

`POST /api/assistant` takes `{ messages, context }` and streams server-sent events:

| Event | Content |
|---|---|
| `text` | `delta`: the next piece of the answer |
| `cards` | `blocks` and `actions` to show under the answer |
| `done` | The answer is complete |
| `error` | `message`: safe to show |

It answers 503 when Claude is not configured. The app then uses its on-device engine and says so.

### Safeguards

- Input is validated with Zod and limited to 64 KB
- 30 requests per 10 minutes per address, held in memory, so per server process. On Vercel each running instance counts separately, so this slows abuse but does not cap spending
- Requests from other origins are refused
- A strict Content Security Policy and no upstream error details in responses
- Event and task titles are passed as data, not as instructions

### Before you go live

- The default model, Claude Opus 5.6, requires 30-day data retention. An organization with zero data retention needs another model in `CHRONO_AI_MODEL`.
- Refusal fallbacks are enabled: if a safety classifier declines a request, the API may answer with another Claude model.
- What is sent: the conversation, home and saved cities, upcoming events, open tasks and the focus rhythm. The assistant tells the person this while Claude is active, and they can switch to on-device answers.
- There are no user accounts. Add authentication or a spending limit before exposing a server with a key to the public.

### Status of testing

The integration is tested through the real SDK against a local stand-in for the Claude API: streaming, tool calls, refusals and errors. It has not been run with live credentials. After adding some, ask one question and check for "Written by Claude" under the answer.
