import { expect } from '@playwright/test';
import console from 'node:console';
import process from 'node:process';
import { URL, URLSearchParams } from 'node:url';
import { chromium, devices } from 'playwright';

const revision = process.env.FLAMES_RELEASE;
if (!/^[a-f0-9]{40}$/i.test(revision ?? '')) {
  throw new Error('Set FLAMES_RELEASE to the deployed Git commit.');
}

const origin = 'https://theflames.app';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ...devices['Pixel 5'], serviceWorkers: 'block' });
  const events = [];

  // Run the production tag and inspect its requests without recording QA plays in GA4.
  await context.route(/https:\/\/[^/]*(?:google-analytics\.com|analytics\.google\.com)\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/g/collect') {
      for (const line of request.postData()?.split('\n') ?? ['']) {
        events.push(Object.fromEntries([...url.searchParams, ...new URLSearchParams(line)]));
      }
    }
    await route.fulfill({ status: 204 });
  });
  await context.addInitScript(() => {
    globalThis.localStorage.setItem('flames-analytics-consent', 'granted');
  });

  const page = await context.newPage();
  const response = await page.goto(`${origin}/share?name1=ProbeAlpha&name2=ProbeBeta`, { waitUntil: 'load' });
  expect(response?.headers()['x-app-revision']).toBe(revision);
  await expect.poll(() => events.some(({ en }) => en === 'page_view'), { timeout: 15_000 }).toBe(true);

  const input = page.locator('#name1');
  await expect(input).toHaveValue('ProbeAlpha');
  await input.evaluate((element) => {
    // Guarantee a measurable interaction in this headless test.
    element.addEventListener(
      'pointerdown',
      () => {
        const until = globalThis.performance.now() + 130;
        while (globalThis.performance.now() < until) {
          // Delay only this test interaction.
        }
      },
      { once: true }
    );
  });
  await input.tap();

  const navigationStarted = await page.evaluate(() => globalThis.performance.timeOrigin);
  await page
    .locator('footer')
    .getByRole('link', { name: /privacy/i })
    .first()
    .click();
  await expect(page).toHaveURL(`${origin}/privacy`);
  expect(await page.evaluate(() => globalThis.performance.timeOrigin)).toBe(navigationStarted);
  await expect.poll(() => events.some(({ en, dl }) => en === 'page_view' && dl === `${origin}/privacy`)).toBe(true);

  // Headless Chrome does not hide a foreground page reliably when switching tabs.
  await page.evaluate(() => {
    Object.defineProperty(globalThis.document, 'visibilityState', { configurable: true, value: 'hidden' });
    globalThis.dispatchEvent(new globalThis.Event('visibilitychange'));
  });
  const metric = (name) => events.find((event) => event.en === 'web_vital' && event['ep.metric_name'] === name);
  for (const name of ['LCP', 'CLS', 'INP']) {
    await expect.poll(() => metric(name), { timeout: 15_000 }).toBeTruthy();
    expect(metric(name).dl).toBe(`${origin}/share`);
    expect(metric(name).dt).toBe('Shared FLAMES Game');
  }
  expect(metric('INP')['ep.interaction_area']).toBe('game');
  expect(events.some((event) => /ProbeAlpha|ProbeBeta/.test(JSON.stringify(event)))).toBe(false);
  console.log('GA4 uses the document entry page for all three Web Vitals and the live route for page views.');
} finally {
  await browser.close();
}
