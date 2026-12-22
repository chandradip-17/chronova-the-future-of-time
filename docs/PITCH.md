# Presentation script

About three minutes. Before you start: open the home page, set a home city in the Studio, clear old test data, and turn the sound on.

## 0:00 Opening, on the home page

> Every clock you have ever used answers one question: what time is it here?
> But we work, study and love across the whole planet. The real question is: what is this moment like for everyone else?
> This is CHRONOVA. One timeline for the whole planet.

**Do:** drag the timeline slowly into the evening.

> I am moving one thing. The clock, the cities, the globe and the sky all follow. This light is calculated from the real position of the sun.

## 0:40 World

**Do:** open World. Pick a date in the other half of the year.

> Clock changes are handled too. Six months from now, New York has a different offset, and CHRONOVA knows it.

**Do:** press Return to now.

## 1:00 Global meeting

**Do:** open Plan, then Global meeting, with London, New York and Singapore.

> These three have no shared working hours. Most tools show a grid and leave you to argue. CHRONOVA scores every start time, protects the person who suffers most, and tells you why.

**Do:** press Add to my planner.

## 1:40 CHRONO AI

**Do:** press Ctrl K and choose "Find a meeting time for London, Tokyo and New York".

If Claude is not connected:

> This answer came from the device, and it says so. With a key on the server, Claude takes over the conversation, but it still calls our tested engine for every calculation.

If Claude is connected:

> Claude understands the question. Our tested engine does the maths. And nothing changes until I press the button.

## 2:15 Focus

**Do:** open Focus, then CHRONO Insights, with demo data.

> This is demo data, and the app labels it. Your own insights separate what was recorded from what you estimated.

## 2:35 Close, in the cinematic clock

**Do:** press the full screen button in the header. Let the controls fade.

> No account. No tracking. It works offline.
> We did not build another clock. We built a way to see time from everywhere at once.

## Likely questions

**Is the AI real?** The Claude integration is built and tested against a stand-in for the API. Say whether you have run it with live credentials. Without them, the on-device engine answers.

**Do alarms ring when the app is closed?** No. A web page cannot do that reliably, and the app says so. A native companion is the next step.

**How do you know the times are right?** Zone data comes from the browser's IANA database. Tests cover clock changes, skipped and repeated hours, and half-hour and 45-minute offsets.

**What was hardest?** Making every view agree on one moment, and keeping timers exact in throttled tabs and after a reload.

**How does it scale?** The work happens on each device. The server only serves files and relays assistant requests.
