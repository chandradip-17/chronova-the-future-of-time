import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alarmsStore, eventsStore, timerStore } from '../state/data';
import { assistantOpen, chatStore } from '../state/assistant';
import { updateSettings } from '../state/settings';
import { AlarmsTab } from './AlarmsTab';
import Assistant from './Assistant';
import { ErrorBoundary } from './ErrorBoundary';
import { TimerTab } from './TimerTab';

beforeEach(() => {
  updateSettings({ hour12: false });
  alarmsStore.set([]);
  eventsStore.set([]);
  chatStore.set([]);
});
afterEach(() => vi.restoreAllMocks());

describe('AlarmsTab', () => {
  it('creates an alarm, switches it off, and asks before deleting it', async () => {
    const user = userEvent.setup();
    render(<AlarmsTab />);
    await user.click(screen.getByRole('button', { name: 'Create your first alarm' }));
    await user.type(screen.getByLabelText('Label'), 'Tea');
    await user.click(screen.getByRole('button', { name: 'Save alarm' }));
    expect(alarmsStore.get()).toMatchObject([{ label: 'Tea', minutes: 420, enabled: true }]);

    await user.click(screen.getByRole('switch', { name: /Alarm 0?7:00/ }));
    expect(alarmsStore.get()[0]!.enabled).toBe(false);

    await user.click(screen.getByRole('button', { name: /Delete alarm 0?7:00/ }));
    expect(alarmsStore.get()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Delete alarm' }));
    expect(alarmsStore.get()).toHaveLength(0);
  });
});

describe('TimerTab', () => {
  it('cannot start an empty countdown and clamps impossible values', async () => {
    const user = userEvent.setup();
    render(<TimerTab />);
    const field = screen.getByLabelText('Minutes');
    await user.clear(field);
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await user.type(field, '999');
    expect(field).toHaveValue(59);
    expect(timerStore.get().status).toBe('idle');
  });
});

describe('Assistant', () => {
  const open = () => { render(<Assistant />); act(() => assistantOpen.set(true)); };

  it('is honest when no AI service answers, and creates events only after a press', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    const user = userEvent.setup();
    open();
    expect(await screen.findByText(/No AI service is connected/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Ask CHRONO AI' }), 'Find a meeting time for London and New York{Enter}');
    const add = await within(screen.getByRole('log')).findByRole('button', { name: 'Add the best time to my planner' });
    expect(eventsStore.get()).toHaveLength(0);
    await user.click(add);
    await waitFor(() => expect(eventsStore.get()).toHaveLength(1));
  });
});

describe('ErrorBoundary', () => {
  it('replaces a broken view with a way back', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let broken = true;
    const View = () => { if (broken) throw new Error('boom'); return <p>Fine again</p>; };
    render(<ErrorBoundary><View /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Fine again')).toBeInTheDocument();
  });
});
