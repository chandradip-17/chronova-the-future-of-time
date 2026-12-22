// Timers in a worker are not slowed down when the tab is in the background.
setInterval(() => postMessage(0), 500);
