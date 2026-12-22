import { CalendarClock, Clock3, Globe2, Maximize, Settings2, Sparkles, Target, Timer } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlarmOverlay } from './components/AlarmOverlay';
import { Backdrop } from './components/Earth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Notices } from './components/Notices';
import { TimerPill } from './components/TimerPill';
import { Button, cx, IconButton } from './components/ui';
import { useApplyTheme } from './hooks/useTheme';
import { go, useRoute, type Route } from './hooks/useRoute';
import { Home } from './pages/Home';
import { assistantOpen } from './state/assistant';
import { returnToNow, travelStore } from './state/clock';
import { useStore } from './state/store';

const World = lazy(() => import('./pages/World'));
const Plan = lazy(() => import('./pages/Plan'));
const TimeTools = lazy(() => import('./pages/TimeTools'));
const Focus = lazy(() => import('./pages/Focus'));
const Studio = lazy(() => import('./pages/Studio'));
const Cinema = lazy(() => import('./pages/Cinema'));
const Assistant = lazy(() => import('./components/Assistant'));

const NAV: { to: Route; label: string; icon: typeof Clock3 }[] = [
  { to: '/', label: 'Now', icon: Clock3 },
  { to: '/world', label: 'World', icon: Globe2 },
  { to: '/plan', label: 'Plan', icon: CalendarClock },
  { to: '/time', label: 'Timers', icon: Timer },
  { to: '/focus', label: 'Focus', icon: Target },
];
const TITLES: Record<Route, string> = {
  '/': 'Now', '/world': 'World', '/plan': 'Plan', '/time': 'Timers', '/focus': 'Focus', '/studio': 'Studio', '/cinema': 'Cinematic clock',
};

function Loading() {
  return <div role="status" className="grid min-h-[50vh] place-items-center text-on-sky">Loading…</div>;
}

export function App() {
  useApplyTheme();
  const route = useRoute();
  const open = useStore(assistantOpen);
  const travel = useStore(travelStore);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [assistantUsed, setAssistantUsed] = useState(false);
  if (open && !assistantUsed) setAssistantUsed(true);

  useEffect(() => {
    document.title = route === '/' ? 'CHRONOVA, the future of time' : `${TITLES[route]} | CHRONOVA`;
    if (first.current) first.current = false;
    else {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }, [route]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        assistantOpen.set((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (route === '/cinema') {
    return (
      <>
        <ErrorBoundary><Suspense fallback={<Loading />}><Cinema /></Suspense></ErrorBoundary>
        <Notices />
        <AlarmOverlay />
      </>
    );
  }

  const links = (mobile: boolean) => NAV.map(({ to, label, icon: Icon }) => (
    <a
      key={to} href={`#${to}`} aria-current={route === to ? 'page' : undefined}
      className={cx(
        'rounded-xl font-medium transition-colors duration-150',
        mobile ? 'grid min-h-14 flex-1 place-content-center justify-items-center gap-0.5 text-xs' : 'flex min-h-11 items-center px-4 text-sm',
        route === to ? 'bg-raised-hover text-text' : 'text-on-sky hover:text-text',
      )}
    >
      {mobile && <Icon size={21} aria-hidden className={route === to ? 'text-accent' : undefined} />}
      {label}
    </a>
  ));

  return (
    <>
      <Backdrop />
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-3 focus:text-on-accent">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
        <div className="glass mx-auto flex max-w-7xl items-center gap-2 rounded-2xl p-1.5 pl-4">
          <a href="#/" className="flex min-h-11 items-center gap-2.5 rounded-xl font-display text-lg font-bold tracking-tight" aria-label="CHRONOVA, go to Now">
            <img src="/icon.svg" alt="" width="28" height="28" className="rounded-lg" />
            <span className="max-[400px]:hidden">CHRONOVA</span>
          </a>
          <nav aria-label="Main" className="mx-auto hidden gap-1 md:flex">{links(false)}</nav>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <TimerPill />
            {travel !== 0 && route !== '/' && route !== '/world' && <Button look="primary" onClick={returnToNow}>Return to now</Button>}
            <Button look="quiet" onClick={() => assistantOpen.set(true)} aria-label="Ask CHRONO AI" aria-keyshortcuts="Control+K Meta+K" className="max-lg:px-3">
              <Sparkles size={18} aria-hidden className="text-accent" /><span className="max-lg:hidden">Ask CHRONO AI</span>
            </Button>
            <IconButton label="Cinematic clock" onClick={() => go('/cinema')}><Maximize size={19} aria-hidden /></IconButton>
            <a href="#/studio" aria-label="Customization studio" title="Customization studio" aria-current={route === '/studio' ? 'page' : undefined} className={cx('inline-grid size-11 place-items-center rounded-xl hover:bg-raised-hover', route === '/studio' && 'bg-raised-hover')}>
              <Settings2 size={19} aria-hidden />
            </a>
          </div>
        </div>
      </header>
      <main ref={main} id="main" tabIndex={-1} className="outline-none">
        <ErrorBoundary key={route}>
          <Suspense fallback={<Loading />}>
            {route === '/' ? <Home /> : (
              <div className="rise mx-auto max-w-7xl px-4 pb-32 pt-8 sm:px-6 md:pb-16 md:pt-12">
                {route === '/world' && <World />}
                {route === '/plan' && <Plan />}
                {route === '/time' && <TimeTools />}
                {route === '/focus' && <Focus />}
                {route === '/studio' && <Studio />}
              </div>
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      <nav aria-label="Main" className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex gap-1 rounded-2xl p-1.5 md:hidden">{links(true)}</nav>
      {assistantUsed && <Suspense fallback={null}><Assistant /></Suspense>}
      <Notices />
      <AlarmOverlay />
    </>
  );
}
