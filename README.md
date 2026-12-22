# CHRONOVA

One timeline for the whole planet. Drag it, and every clock, city, map, sky colour and meeting suggestion moves to the same moment.

CHRONOVA combines a live world clock, a meeting finder, a planner, alarms, timers, focus tracking and an assistant. It runs in the browser, keeps data on the device and needs no account or API key.

## Start

Needs Node 22.12 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5180. This starts the web app and the small API server together.

## What it does

| Area | Features |
|---|---|
| **Now** | Live clock with 6 styles, 12/24 hours and milliseconds. Timeline that travels up to a chosen date. Next event, weather, sun times, focus goal. |
| **World** | Add, search, favorite, compare and sort cities. Day and night map computed from the position of the sun. Correct across clock changes. |
| **Plan** | Day planner with events in any time zone, reminders and `.ics` export. Global meeting finder that scores every start time and explains the score. |
| **Timers** | Alarms with repeat and snooze, countdown, Pomodoro, study, workout and break timers, stopwatch with laps. |
| **Focus** | Tasks, focus sessions, goals and CHRONO Insights. Recorded and estimated time are kept apart. Demo data is optional and labelled. |
| **CHRONO AI** | Conversions, meetings, schedules and priorities in plain language. Works on the device; uses Claude when the server is set up for it. |
| **Cinematic clock** | Full screen, soundscapes, ambient mode, and the screen stays on where the browser allows it. |
| **Studio** | Theme, accent, backdrop, clock style, home modules, sounds, home city, backup and restore. |

Shortcuts: `Ctrl/⌘ K` opens CHRONO AI. In the cinematic clock, `F` full screen, `C` style, `B` backdrop, `S` sound, `E` earth, `A` ambient, `Esc` leave.

## Connect Claude (optional)

Copy `.env.example` to `.env`, then use one of these on the machine that runs the server:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

With the sign-in, also set `CHRONO_AI_ENABLED=1`. A deployed server should use `ANTHROPIC_API_KEY` from its secret store. Restart the server afterwards. The assistant always shows which engine answered. Details: [docs/API.md](docs/API.md).

| Variable | Purpose | Default |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude key, read by the server only | empty |
| `CHRONO_AI_ENABLED` | `1` to use an `ant auth login` sign-in | empty |
| `CHRONO_AI_MODEL` | Claude model | `claude-opus-5-6` |
| `PORT` | Server port | `8787` |
| `TRUST_PROXY` | `1` behind a reverse proxy | empty |

Never give these a `VITE_` prefix: Vite would copy them into the browser bundle.

## Test

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

- `npm test`: Vitest and Testing Library. Time zones, clock changes, sun position, meetings, timers, alarms, storage, components, and the server against a local stand-in for the Claude API.
- `npm run test:e2e`: Playwright against the production build. Every page and main flow, accessibility (axe) in both themes, overflow from 320 to 2560 px, corrupted data, and service failures. Any console error fails a test.

Browser tests use the installed Chrome. To use a bundled browser, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

## Build for production

```bash
npm run build
npm start
```

`npm start` serves the site and the API on http://localhost:8787. `dist/` can also be hosted as static files; the assistant then runs on the device only. Use HTTPS in production: browsers require it for notifications, wake lock and offline support.

### Vercel

Import the repository; `vercel.json` holds the settings. Vercel serves `dist/`, and `api/index.ts` runs the same API as `npm start`. To connect Claude, add `ANTHROPIC_API_KEY` under Settings, Environment Variables, mark it as sensitive, then redeploy. Read [Before you go live](docs/API.md#before-you-go-live) first: anyone who can open the site can then use your credits.

To run the browser tests against a deployed site, set `PW_BASE_URL` to its address. Run them once with `--workers=1`, not repeatedly: Vercel answers many automated requests with a security check, which then fails the tests.

## Known limits

- **Alarms, timers and reminders ring only while CHRONOVA is open** in a tab. Browsers do not let a web page wake itself after it is closed. The app says so on the alarm screen.
- Data lives in one browser. Move it with a backup from the Studio.
- There is no external calendar sync. Export to `.ics` works with calendar apps.
- Weather and worldwide city search need a connection. Everything else works offline after the first visit.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API integrations](docs/API.md)
- [What is different](docs/INNOVATION.md)
- [Presentation script](docs/PITCH.md)
