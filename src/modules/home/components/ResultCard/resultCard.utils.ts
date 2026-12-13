import { canShareFiles, DEFAULT_CAPTURE_OPTIONS, prepareForCapture, shareImageBlob } from '@/utils/canvasColor';
import { captureElementAsBlob } from '@/utils/html2canvas';

/**
 * Captures the result card element as an image blob
 * Uses html2canvas-pro with native oklch/oklab color support
 */
export async function captureResultCardAsImage(element: HTMLElement): Promise<Blob | null> {
  if (!element) {
    console.warn('captureResultCardAsImage: No element provided');
    return null;
  }

  try {
    return await captureElementAsBlob(element, {
      ...DEFAULT_CAPTURE_OPTIONS,
      // Keep the card, its layout ancestors and document styles. Skip unrelated
      // branches such as the background canvas, guide and floating controls.
      ignoreElements: (node) =>
        document.body.contains(node) &&
        !node.matches('style, link') &&
        !node.contains(element) &&
        !element.contains(node),
      backgroundColor: '#1a1a2e', // Dark background for better appearance
      onclone: async (clonedDoc, clonedElement) => {
        // A capture iframe can be ready before linked CSS arrives on mobile.
        // Recover the loaded application styles without another network request.
        const surface = clonedElement.querySelector('[data-capture-target="card-bg"]');
        const view = clonedDoc.defaultView;
        if (surface && view && view.getComputedStyle(surface).position === 'static') {
          for (const sheet of Array.from(document.styleSheets)) {
            if (!sheet.href || new URL(sheet.href).origin !== location.origin || sheet.disabled) continue;
            const style = clonedDoc.createElement('style');
            style.textContent = Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n');
            clonedDoc.head.appendChild(style);
          }
          if (view.getComputedStyle(surface).position === 'static') throw new Error('Missing result card styles');
          await clonedDoc.fonts.ready;
        }
        prepareForCapture(clonedElement, {
          showWatermark: true,
          watermarkSelector: '#watermark',
        });
      },
    });
  } catch (error) {
    console.error('captureResultCardAsImage failed:', error);
    return null;
  }
}

/**
 * Shares an image blob using the Web Share API with files
 * Returns true if shared successfully or user cancelled, false if share unavailable/failed
 */
export async function shareAsImage(
  imageBlob: Blob,
  name1?: string,
  name2?: string,
  result?: string | null
): Promise<boolean> {
  if (!canShareFiles()) {
    return false;
  }

  const text =
    name1 && name2 && result
      ? `${name1} ❤️ ${name2} = ${result}! Check your FLAMES result too! ✨`
      : 'Check out my FLAMES result! 🔥✨';

  return shareImageBlob(imageBlob, {
    filename: `flames-result-${Date.now()}.png`,
    title: '🔥 FLAMES Game Result 🔥',
    text,
  });
}

/**
 * Downloads the image blob as a file
 * Exported for direct download without share attempt
 */
export { downloadBlob as downloadImage } from '@/utils/canvasColor';
