import { AlarmsTab } from '../components/AlarmsTab';
import { StopwatchTab } from '../components/StopwatchTab';
import { Tabs } from '../components/Tabs';
import { TimerTab } from '../components/TimerTab';
import { PageHeader } from '../components/ui';
import { go, useRouteQuery } from '../hooks/useRoute';

const TABS = [{ id: 'alarms', label: 'Alarms' }, { id: 'timer', label: 'Timer' }, { id: 'stopwatch', label: 'Stopwatch' }] as const;
type Tab = (typeof TABS)[number]['id'];

export default function TimeTools() {
  const asked = useRouteQuery().get('tab');
  const tab: Tab = TABS.find((t) => t.id === asked)?.id ?? 'alarms';
  return (
    <>
      <PageHeader title="Timers">Alarms, countdowns and laps. They keep running while you move around the app and survive a reload.</PageHeader>
      <Tabs label="Time tools" tabs={[...TABS]} value={tab} onChange={(t) => go(`/time?tab=${t}`)}>
        {tab === 'alarms' && <AlarmsTab />}
        {tab === 'timer' && <TimerTab />}
        {tab === 'stopwatch' && <StopwatchTab />}
      </Tabs>
    </>
  );
}
