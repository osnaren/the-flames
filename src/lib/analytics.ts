'use client';

const measurementId = 'G-WQ9G6GXMS0';
const consentKey = 'flames-analytics-consent';
const disableKey = `ga-disable-${measurementId}` as const;
const origin = 'https://theflames.app';

type Consent = 'granted' | 'denied';
type GameMode = 'calculator' | 'manual_click' | 'manual_canvas';
type InteractionArea = 'game' | 'result' | 'manual' | 'navigation' | 'other';
type VitalRating = 'good' | 'needs-improvement' | 'poor';
type Events = {
  guide_download_click: { file_extension: 'pdf' | 'csv' };
  game_start: { game_mode: GameMode };
  game_complete: { game_mode: Exclude<GameMode, 'manual_canvas'> };
  game_result_view: { game_mode: 'calculator' };
  game_replay: { game_mode: Exclude<GameMode, 'manual_canvas'>; replay_method: 'reset' | 'recent_match' };
  game_animation_skip: { game_mode: 'calculator' };
  share: { game_mode: GameMode; method: 'native' | 'clipboard' | 'image'; content_type: 'flames_game' };
  share_target_click: { game_mode: 'calculator'; share_target: 'whatsapp' | 'telegram' | 'twitter' };
  result_download: { game_mode: GameMode };
  web_vital: { metric_rating: VitalRating } & (
    | {
        metric_name: 'INP';
        inp_ms: number;
        input_delay: number;
        processing_duration: number;
        presentation_delay: number;
        interaction_area: InteractionArea;
      }
    | { metric_name: 'LCP'; lcp_ms: number }
    | { metric_name: 'CLS'; cls_score: number }
  );
};
type Page = { page_location: string; page_title: string; page_referrer: string };
type AnalyticsWindow = Window & {
  [disableKey]?: boolean;
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
};
const pageTitles = new Map([
  ['/', 'FLAMES Calculator'],
  ['/share', 'Shared FLAMES Game'],
  ['/manual', 'Manual FLAMES Game'],
  ['/how-it-works', 'How FLAMES Works'],
  ['/flames-meaning', 'FLAMES Meanings'],
  ['/charts', 'FLAMES Charts'],
  ['/about', 'About FLAMES'],
  ['/privacy', 'FLAMES Privacy Policy'],
  ['/terms', 'FLAMES Terms'],
  ['/api-docs', 'FLAMES API Documentation'],
]);
const gameRoutes = new Set(['/', '/share', '/manual']);
const redactedKeys = new Set(['name1', 'name2', 'result']);

let consentOverride: Consent | undefined;
let currentPage: Page | undefined;
let tagRequested = false;
let monitoring = false;
let pendingLoad: (() => void) | undefined;
const subscribers = new Set<() => void>();

export function isAnalyticsHost() {
  return (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    (window.location.hostname === 'theflames.app' || window.location.hostname === 'www.theflames.app')
  );
}

export function getAnalyticsConsent(): Consent | undefined {
  if (consentOverride) return consentOverride;
  try {
    const stored = window.localStorage.getItem(consentKey);
    if (stored === 'granted' || stored === 'denied') return stored;
  } catch {
    // Analytics is optional when the browser restricts storage.
  }
}

const notifySubscribers = () => subscribers.forEach((notify) => notify());

function allowAnalytics(consent: Consent | undefined) {
  const analytics = window as AnalyticsWindow;
  analytics[disableKey] = consent !== 'granted' || !isTrackablePage();
  analytics.gtag?.('consent', 'update', { analytics_storage: consent ?? 'denied' });
  if (consent === 'granted') return;

  pendingLoad?.();
  pendingLoad = undefined;
  currentPage = undefined;
  if (!tagRequested) {
    delete analytics.gtag;
    if (analytics.dataLayer) analytics.dataLayer.length = 0;
  }
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim();
    if (name !== '_ga' && name !== `_ga_${measurementId.slice(2)}`) continue;
    document.cookie = `${name}=; Max-Age=0; Path=/; Secure`;
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=theflames.app; Secure`;
  }
}

function syncConsent(event: StorageEvent) {
  if (event.key !== consentKey && event.key !== null) return;
  consentOverride = undefined;
  if (isAnalyticsHost()) allowAnalytics(getAnalyticsConsent());
  notifySubscribers();
}

export function subscribeToAnalyticsConsent(notify: () => void) {
  if (subscribers.size === 0) window.addEventListener('storage', syncConsent);
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
    if (subscribers.size === 0) window.removeEventListener('storage', syncConsent);
  };
}

export function setAnalyticsConsent(consent: Consent) {
  consentOverride = consent;
  try {
    window.localStorage.setItem(consentKey, consent);
  } catch {
    // Keep the choice for this page if storage is unavailable.
  }
  if (isAnalyticsHost()) allowAnalytics(consent);
  notifySubscribers();
}

function isTrackableUrl(url: URL) {
  if (!pageTitles.has(url.pathname)) return false;
  return [...url.searchParams.keys()].every((key) => gameRoutes.has(url.pathname) && redactedKeys.has(key));
}

function isTrackablePage() {
  const location = new URL(window.location.href);
  if (!isTrackableUrl(location)) return false;
  if (!document.referrer) return true;
  const referrer = new URL(document.referrer);
  if (referrer.origin === location.origin) return isTrackableUrl(referrer);
  return referrer.pathname === '/' && !referrer.search;
}

function getLandingReferrer() {
  try {
    const referrer = new URL(document.referrer);
    if (referrer.origin === window.location.origin) {
      return pageTitles.has(referrer.pathname) ? origin + referrer.pathname : origin;
    }
    if (referrer.protocol === 'https:' || referrer.protocol === 'http:') return referrer.origin;
  } catch {
    // Direct visit.
  }
  return '';
}

function getDocumentPage(): Page | undefined {
  // The regular Web Vitals observers measure the document across client-side
  // navigation. location.href may already point to a different route.
  const [navigation] = performance.getEntriesByType('navigation');
  if (!navigation) return;
  const url = new URL(navigation.name);
  if (url.origin !== window.location.origin || !isTrackableUrl(url)) return;
  const title = pageTitles.get(url.pathname);
  if (!title) return;
  return {
    page_location: origin + url.pathname,
    page_title: title,
    page_referrer: getLandingReferrer(),
  };
}

function scheduleTag() {
  if (tagRequested || pendingLoad) return;
  const load = () => {
    pendingLoad = undefined;
    if (getAnalyticsConsent() !== 'granted' || !isTrackablePage()) return;
    const script = document.createElement('script');
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    script.async = true;
    script.referrerPolicy = 'origin';
    script.addEventListener(
      'error',
      () => {
        script.remove();
        // The next navigation can retry a temporary network failure.
        tagRequested = false;
      },
      { once: true }
    );
    tagRequested = true;
    document.head.append(script);
  };
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(load);
    pendingLoad = () => window.cancelIdleCallback(id);
  } else {
    const id = window.setTimeout(load, 500);
    pendingLoad = () => window.clearTimeout(id);
  }
}

export function syncAnalyticsPage(pathname: string) {
  if (!isAnalyticsHost() || getAnalyticsConsent() !== 'granted') return;
  const analytics = window as AnalyticsWindow;
  // GA may use browser URL fields for automatic events. Load only on known
  // routes and allow URL parameters already covered by stream redaction.
  if (!isTrackablePage()) {
    analytics[disableKey] = true;
    currentPage = undefined;
    return;
  }
  analytics[disableKey] = false;
  const title = pageTitles.get(pathname);
  const location = title ? origin + pathname : origin + '/404';
  const newPage = currentPage?.page_location !== location;
  if (newPage) {
    currentPage = {
      page_location: location,
      page_title: title ?? 'FLAMES',
      page_referrer: currentPage?.page_location ?? getLandingReferrer(),
    };
  }
  if (!analytics.gtag) {
    analytics[disableKey] = false;
    const dataLayer = (analytics.dataLayer ??= []);
    analytics.gtag = function () {
      dataLayer.push(arguments);
    };
    analytics.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    analytics.gtag('js', new Date());
    analytics.gtag('config', measurementId, {
      ...currentPage,
      send_page_view: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 90 * 24 * 60 * 60,
      cookie_update: false,
    });
  } else if (newPage) {
    // Explicitly update the destination defaults for automatic engagement events.
    analytics.gtag('config', measurementId, {
      ...currentPage,
      send_page_view: false,
      update: true,
    });
    analytics.gtag('event', 'page_view', currentPage);
  }
  scheduleTag();
  const documentPage = monitoring ? undefined : getDocumentPage();
  if (documentPage) {
    monitoring = true;
    void import('./analytics-vitals')
      .then(({ monitorVitals }) => monitorVitals((fields) => sendAnalyticsEvent('web_vital', fields, documentPage)))
      .catch(() => {
        monitoring = false;
      });
  }
}

function sendAnalyticsEvent<Name extends keyof Events>(name: Name, fields: Events[Name], page: Page) {
  if (!currentPage || getAnalyticsConsent() !== 'granted') return;
  const analytics = window as AnalyticsWindow;
  if (analytics[disableKey]) return;
  analytics.gtag?.('event', name, { ...page, ...fields });
}

export type WebVitalFields = Events['web_vital'];

export function trackAnalyticsEvent<Name extends Exclude<keyof Events, 'web_vital'>>(name: Name, fields: Events[Name]) {
  const page = currentPage;
  if (!isAnalyticsHost() || getAnalyticsConsent() !== 'granted' || !page) return;
  const send = () => sendAnalyticsEvent(name, fields, page);
  // Keep the tag's synchronous event handling off the interaction's critical path.
  if (document.visibilityState === 'hidden') send();
  else window.setTimeout(send, 0);
}
