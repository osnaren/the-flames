'use client';

import {
  getAnalyticsConsent,
  isAnalyticsHost,
  setAnalyticsConsent,
  subscribeToAnalyticsConsent,
  syncAnalyticsPage,
} from '@/lib/analytics';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

const serverSnapshot = () => undefined;
const isServer = () => false;
const noSubscription = () => () => {};

function ConsentButtons({ consent }: { consent: ReturnType<typeof getAnalyticsConsent> }) {
  const buttonClass =
    'min-h-11 rounded-lg border border-current px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2';
  return (
    <div className="flex flex-wrap gap-2">
      {consent !== 'granted' && (
        <button type="button" className={buttonClass} onClick={() => setAnalyticsConsent('granted')}>
          Allow analytics
        </button>
      )}
      {consent !== 'denied' && (
        <button type="button" className={buttonClass} onClick={() => setAnalyticsConsent('denied')}>
          {consent === 'granted' ? 'Turn off analytics' : 'Decline analytics'}
        </button>
      )}
    </div>
  );
}

export function AnalyticsConsent() {
  const live = useSyncExternalStore(noSubscription, isAnalyticsHost, isServer);
  const consent = useSyncExternalStore(subscribeToAnalyticsConsent, getAnalyticsConsent, serverSnapshot);
  const pathname = usePathname();
  useEffect(() => {
    if (consent === 'granted' && pathname) syncAnalyticsPage(pathname);
  }, [consent, pathname]);

  if (!live || consent || pathname === '/privacy') return null;
  return (
    <aside
      aria-label="Optional analytics"
      className="bg-surface text-on-surface fixed bottom-3 left-3 z-50 max-w-[calc(100vw-1.5rem)] rounded-xl border border-current/20 p-3 text-sm shadow-lg sm:max-w-sm"
    >
      <p className="mb-2">
        Allow optional analytics to help improve FLAMES?{' '}
        <Link href="/privacy#analytics-preferences" className="underline underline-offset-2">
          Privacy settings
        </Link>
      </p>
      <ConsentButtons consent={consent} />
    </aside>
  );
}

export function AnalyticsPreferences() {
  const live = useSyncExternalStore(noSubscription, isAnalyticsHost, isServer);
  const consent = useSyncExternalStore(subscribeToAnalyticsConsent, getAnalyticsConsent, serverSnapshot);
  if (!live) return null;
  return (
    <div id="analytics-preferences" className="mt-4 scroll-mt-24 space-y-2">
      <h3 className="font-semibold">Analytics preferences</h3>
      <p role="status">Optional analytics {consent === 'granted' ? 'are on.' : 'are off.'}</p>
      <ConsentButtons consent={consent} />
    </div>
  );
}
