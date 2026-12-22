import { Insights } from '../components/Insights';
import { FocusSession } from '../components/FocusSession';
import { Tabs } from '../components/Tabs';
import { PageHeader } from '../components/ui';
import { go, useRouteQuery } from '../hooks/useRoute';

export default function Focus() {
  const tab = useRouteQuery().get('tab') === 'insights' ? 'insights' : 'session';
  return (
    <>
      <PageHeader title="Focus">Pick one task, start the clock, and see where your attention really goes.</PageHeader>
      <Tabs label="Focus views" tabs={[{ id: 'session', label: 'Session' }, { id: 'insights', label: 'CHRONO Insights' }]} value={tab} onChange={(t) => go(t === 'session' ? '/focus' : '/focus?tab=insights')}>
        {tab === 'session' ? <FocusSession /> : <Insights />}
      </Tabs>
    </>
  );
}
