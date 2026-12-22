import { DayPlanner } from '../components/DayPlanner';
import { MeetingPlanner } from '../components/MeetingPlanner';
import { Tabs } from '../components/Tabs';
import { PageHeader } from '../components/ui';
import { go, useRouteQuery } from '../hooks/useRoute';

export default function Plan() {
  const tab = useRouteQuery().get('tab') === 'meeting' ? 'meeting' : 'day';
  return (
    <>
      <PageHeader title="Plan">Your day on one side, everyone else’s on the other. Times convert themselves.</PageHeader>
      <Tabs label="Planner views" tabs={[{ id: 'day', label: 'My day' }, { id: 'meeting', label: 'Global meeting' }]} value={tab} onChange={(t) => go(t === 'day' ? '/plan' : '/plan?tab=meeting')}>
        {tab === 'day' ? <DayPlanner /> : <MeetingPlanner />}
      </Tabs>
    </>
  );
}
