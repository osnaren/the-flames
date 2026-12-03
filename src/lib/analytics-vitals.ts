import { onCLS, onLCP } from 'web-vitals';
import { onINP } from 'web-vitals/attribution';
import type { WebVitalFields } from './analytics';

export function monitorVitals(report: (fields: WebVitalFields) => void) {
  onLCP(({ value, rating }) => {
    report({ metric_name: 'LCP', metric_rating: rating, lcp_ms: Math.round(value) });
  });
  onCLS(({ value, rating }) => {
    report({ metric_name: 'CLS', metric_rating: rating, cls_score: value });
  });
  onINP(
    ({ value, rating, attribution }) => {
      const target = attribution.interactionTarget;
      const area =
        target === 'game' || target === 'result' || target === 'manual' || target === 'navigation' ? target : 'other';
      report({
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
