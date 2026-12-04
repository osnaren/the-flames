import type { ErrorEvent } from '@sentry/nextjs';

// Exact operations from the single text-assistance extension burst in Sentry.
const textAssistanceTimeouts = new Set(
  [
    'ac_wordsDistributor.getValue',
    'appSettingsDistributor.getValue',
    'availableLanguagesDistributor.getValue',
    'availableTextCheckLanguagesDistributor.getValue',
    'de_wordsDistributor.getValue',
    'DefineExpirationForLanguagePacks.getValue',
    'dictateStateDistributor.getValue',
    'dictionariesDistributor.getValue',
    'en_wordsDistributor.getValue',
    'es_wordsDistributor.getValue',
    'fr_wordsDistributor.getValue',
    'getDictionariesByLanguageId',
    'isDictateAvailable',
    'isMathOcrAvailable',
    'isPredictionAvailable',
    'lettersVoicesDistributor.getValue',
    'nb-NO_wordsDistributor.getValue',
    'nn-NO_wordsDistributor.getValue',
    'predictionDistributor.getValue',
    'ru_wordsDistributor.getValue',
    'speechVoicesDistributor.getValue',
    'textCheckersDistributor.getValue',
    'topicsDistributor.getValue',
    'ua_wordsDistributor.getValue',
    'userDistributor.getValue',
  ].map((operation) => `Non-Error promise rejection captured with value: Request timeout ${operation}`)
);

const rootPageFrame = /^(?:app:\/\/\/|https?:\/\/[^/]+\/)$/i;

/** Ignore confirmed host/browser injections, preserving mixed application errors. */
export function filterBrowserEvent(event: ErrorEvent): ErrorEvent | null {
  const exceptions = event.exception?.values;
  const browserInjectionOnly =
    exceptions?.length &&
    exceptions.every((exception) => {
      const frames = exception.stacktrace?.frames;
      const unhandledBrowserError =
        exception.mechanism?.type === 'auto.browser.global_handlers.onerror' && exception.mechanism.handled === false;
      const unhandledRejection =
        exception.mechanism?.type === 'auto.browser.global_handlers.onunhandledrejection' &&
        exception.mechanism.handled === false;
      const detachedNativeLogger =
        exception.value === 'Error invoking postMessage: Java object is gone' &&
        frames?.some((frame) =>
          /^(?:app:\/\/)?navigation_performance_logger_android(?::|$)/.test(frame.filename || '')
        );

      // Brave iOS injects this assignment as a single line in the page context.
      // Match its exact global-code location, never application bundle frames.
      const walletInjection =
        exception.type === 'TypeError' &&
        exception.value === "undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')" &&
        unhandledBrowserError &&
        frames?.length === 1 &&
        frames[0].function === 'global code' &&
        frames[0].lineno === 1 &&
        frames[0].colno === 16 &&
        rootPageFrame.test(frames[0].filename || '');

      // WebKit's extension runtime can reject without a stack after a tab closes.
      // The app has no extension messaging; framed or manually captured errors stay.
      const extensionTabClosed =
        exception.type === 'Error' &&
        exception.value === 'Invalid call to runtime.sendMessage(). Tab not found.' &&
        unhandledRejection &&
        !frames?.length;

      const textAssistanceTimeout =
        exception.type === 'UnhandledRejection' &&
        unhandledRejection &&
        !frames?.length &&
        textAssistanceTimeouts.has(exception.value ?? '');

      // X and Facebook webviews inject these scripts into the host page.
      const webviewFooter =
        exception.type === 'ReferenceError' &&
        exception.value === "Can't find variable: CONFIG" &&
        unhandledBrowserError &&
        frames?.length === 2 &&
        frames[0].function === 'updateFooterPositions' &&
        frames[1].function === 'updateGapFiller' &&
        frames.every((frame) => rootPageFrame.test(frame.filename || ''));

      const webviewDeclutter =
        exception.type === 'SyntaxError' &&
        exception.value === 'Unexpected end of input' &&
        unhandledBrowserError &&
        frames?.length === 1 &&
        /^(?:app:\/\/)?browser_declutter$/.test(frames[0].filename || '');

      // The first frame is Sentry's timer wrapper. The last two frames are the
      // injected WebKit scroll bridge running from the page, outside our bundles.
      const webviewScrollBridge =
        exception.type === 'TypeError' &&
        exception.value === "undefined is not an object (evaluating 'window.webkit.messageHandlers')" &&
        exception.mechanism?.type === 'auto.browser.browserapierrors.setTimeout' &&
        exception.mechanism.handled === false &&
        frames?.length === 3 &&
        frames[2].function === 'sendScrollEvent' &&
        rootPageFrame.test(frames[1].filename || '') &&
        rootPageFrame.test(frames[2].filename || '');

      return (
        detachedNativeLogger ||
        walletInjection ||
        extensionTabClosed ||
        textAssistanceTimeout ||
        webviewFooter ||
        webviewDeclutter ||
        webviewScrollBridge
      );
    });
  return browserInjectionOnly ? null : event;
}
