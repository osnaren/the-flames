import { onINP } from 'web-vitals/attribution';
import { trackAnalyticsEvent } from './analytics';

export function monitorInp() {
  onINP(
    ({ value, rating, attribution }) => {
      const target = attribution.interactionTarget;
      const area =
        target === 'game' || target === 'result' || target === 'manual' || target === 'navigation' ? target : 'other';
      trackAnalyticsEvent('web_vital', {
        metric_name: 'INP',
        metric_rating: rating,
        inp_ms: Math.round(value),
        input_delay: Math.round(attribution.inputDelay),
        processing_duration: Math.round(attribution.processingDuration),
        presentation_delay: Math.round(attribution.presentationDelay),
        interaction_area: area,
      });
    },
    {
      // Do not send selectors, input values, or any text from the page.
      generateTarget: (node) =>
        node instanceof Element ? (node.closest('[data-inp-area]')?.getAttribute('data-inp-area') ?? 'other') : 'other',
    }
  );
}
