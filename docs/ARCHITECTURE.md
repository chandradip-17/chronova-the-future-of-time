# Architecture

## The idea in code

One store holds one number: how far the timeline is from now. Every view reads the same moment from it.

```
             travel offset (state/clock)
                        |
   clock   globe   map   city rows   sky   planner
                        |
              pure time engine (src/core)
                        |
       interface   on-device assistant   Claude tools on the server
```

## Layers

| Folder | Role | May depend on |
|---|---|---|
| `src/core` | Time zones, sun position, meetings, alarms, timers, planning, insights. Pure functions, no browser or React. | nothing |
| `src/state` | Small stores saved in localStorage, checked when read | core |
| `src/services` | Alarm engine, audio, weather, assistant client | core, state |
| `src/components`, `src/pages` | Interface. Pages load on demand. | all of the above |
| `server` | API, Claude integration, static files | core |
| `api` | The same API as a Vercel function | server |

## Decisions

**Time zones come from the platform.** `Intl` and IANA zone names supply offsets and clock changes, so there is no offset table to go stale. Local times that a clock change skips or repeats are handled and tested.

**Elapsed time is never counted.** Timers and the stopwatch store timestamps and subtract. A ticker only decides when to redraw, so throttled tabs, reloads and sleep do not cause drift.

**One tab rings.** With several tabs open, Web Locks choose one to run alarms and timers. A worker provides ticks, because background tabs slow page timers down. Tabs share data through storage events.

**The sky is computed.** Solar altitude colours the background, the city rows, the globe and the map, so day and night agree everywhere.

**Stored data is not trusted.** Every store validates what it reads and falls back to defaults, so a corrupted entry cannot break the app.

**The assistant cannot act alone.** Both engines return the same answer format: text, cards and buttons. Changes happen only on a press.

**The model does no time arithmetic.** Claude calls the engine as tools, so answers match what the interface shows.

## Meeting score

Each person's moment gets a comfort value: working hours 100, within two hours of them 60, personal time 25, day off 10, sleep 0. The score is 60% the least comfortable person and 40% the average. Weighting the worst seat stops one person from always paying for everyone else. The interface explains this and the reason for each score.

## Scaling

The site is static files and the time engine runs on each device, so more users add little server load. The server keeps no user data. Running several instances needs a shared store for the rate limit, which is in memory today. Accounts and sync could be added behind the stores without changing the views.
