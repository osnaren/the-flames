import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ baseURL: 'http://127.0.0.1:3000' });

test('mounting game controls does not repeatedly reload global preferences', async ({ page }) => {
  await page.addInitScript(() => {
    let reads = 0;
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'theme') reads++;
      return original.call(this, key);
    };
    Object.defineProperty(window, 'themeStorageReads', { get: () => reads });
  });
  await page.goto('/');
  await expect(page.locator('#name1')).toBeEnabled();
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('switch', { name: /Switch to (dark|light) theme/ })).toBeVisible();
  // One read for the pre-paint theme script and one for root hydration.
  const reads = await page.evaluate(() => (window as Window & { themeStorageReads?: number }).themeStorageReads);
  expect(reads).toBeLessThanOrEqual(2);
});

test('opening settings stays stable while extra controls load slowly', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Uses Chromium layout-shift entries and CPU throttling.');
  let delayExtraControls = false;
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    if (delayExtraControls) await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue().catch(() => {});
  });
  await page.addInitScript(() => {
    const shifts: number[] = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) shifts.push(shift.value);
      }
    }).observe({ type: 'layout-shift', buffered: true });
    Object.assign(window, { settingsShifts: shifts });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('#name1')).toBeEnabled();
  delayExtraControls = true;
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('switch', { name: /Switch to (dark|light) theme/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Seasonal theme selector' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Play|Pause) music$/ })).toBeVisible();
  await page.waitForTimeout(2000);
  const cls = await page.evaluate(() =>
    (window as Window & { settingsShifts?: number[] }).settingsShifts?.reduce((sum, value) => sum + value, 0)
  );
  expect(cls).toBeLessThanOrEqual(0.1);
});

test('settings do not preload sound effects for unplayed game stages', async ({ page }) => {
  const gameSounds: string[] = [];
  page.on('request', (request) => {
    if (/letter-strike|flames-count|result-reveal|badge-unlock/.test(request.url())) gameSounds.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('#name1')).toBeEnabled();
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Seasonal theme selector' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Play|Pause) music$/ })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(gameSounds).toEqual([]);
});

test('touch settings preserve season, music and volume choices', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Covers the compact touch settings panel.');
  await page.goto('/');
  await expect(page.locator('#name1')).toBeEnabled();
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  const choose = async (combobox: string, option: string) => {
    await page.getByRole('combobox', { name: combobox, exact: true }).tap();
    await page.getByRole('option', { name: option, exact: true }).tap();
  };
  await choose('Seasonal theme', 'Default');
  await expect(page.locator('body')).toHaveClass(/default-theme/);
  await choose('Music theme', 'Chill');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('musicTheme'))).toBe('chill');
  const volume = page.getByRole('slider', { name: 'Volume control', exact: true });
  await volume.focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(volume).toHaveValue('0.15');
  await expect.poll(() => page.evaluate(() => Number(localStorage.getItem('volume')))).toBe(0.15);
  await page.getByRole('button', { name: 'Mute music', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unmute music', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Seasonal theme', exact: true })).toHaveText(/Default/);
  await expect(page.getByRole('combobox', { name: 'Music theme', exact: true })).toHaveText(/Chill/);
  await expect(page.getByRole('slider', { name: 'Volume control', exact: true })).toHaveValue('0.15');
});

test('the tutorial simulation completes and resets on touch screens', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Covers the compact tutorial motion policy.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/how-it-works');
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await start.scrollIntoViewIfNeeded();
  await start.tap();
  await expect(page.getByText('The result is:', { exact: true })).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Reset', exact: true }).tap();
  await expect(start).toBeEnabled();
  await expect(page.getByText('The result is:', { exact: true })).toHaveCount(0);
});

test('manual navigation does not wait for slow sound files', async ({ page }) => {
  let releaseAudio!: () => void;
  const audioBlocked = new Promise<void>((resolve) => {
    releaseAudio = resolve;
  });
  await page.route('**/sounds/**', async (route) => {
    await audioBlocked;
    await route.abort().catch(() => {});
  });
  try {
    await page.goto('/manual');
    await page.locator('#name1').fill('Rahul');
    await page.locator('#name2').fill('Priya');
    await page.getByRole('button', { name: /Interactive/ }).click();
    await expect(page.getByRole('button', { name: 'Back to Input', exact: true })).toBeVisible({ timeout: 3000 });
    await page.getByRole('button', { name: 'Back to Input', exact: true }).click();
    await expect(page.locator('#name1')).toBeVisible({ timeout: 3000 });
    await expect(page.locator('#name1')).toHaveValue('Rahul');
    await page.getByRole('button', { name: 'Creative Draw like pen on paper', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Go back to input', exact: true })).toBeVisible({ timeout: 3000 });
    await page.getByRole('button', { name: 'Switch to erasing mode', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Switch to drawing mode', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 3000 }
    );
    await page.getByRole('button', { name: 'Switch to drawing mode', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Switch to erasing mode', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
      { timeout: 3000 }
    );
    await page.getByRole('button', { name: 'Go back to input', exact: true }).click();
    await expect(page.locator('#name1')).toBeVisible({ timeout: 3000 });
  } finally {
    releaseAudio();
  }
});

test.beforeEach(async ({ page }) => {
  await page.route('**/*.sentry.io/**', (route) => route.abort());
  await page.route('**/*.supabase.co/rest/v1/**', (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 201, json: [] }) : route.continue()
  );
  await page.route('https://example.supabase.co/functions/v1/get-country', (route) =>
    route.fulfill({ json: { country: 'IN' } })
  );
});

test('initial calculator loading does not fetch optional media or external fonts', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const startedAudio: string[] = [];
    // Record playback intent without depending on the host's audio codecs.
    HTMLMediaElement.prototype.play = function () {
      startedAudio.push(this.src);
      return Promise.resolve();
    };
    Object.assign(window, { startedAudio });
  });
  const optionalRequests: string[] = [];
  page.on('request', (request) => {
    if (/fonts\.googleapis|fonts\.gstatic|dotlottie|logo\.lottie|\/sounds\/|supabase\.co/.test(request.url())) {
      optionalRequests.push(request.url());
    }
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('#name1')).toBeVisible();
  if (isMobile) {
    // Phones start with the compositor-only ambient background; the particle
    // canvas is only added once the page has loaded and gone idle.
    await expect(page.locator('[data-background="ambient"]')).toBeAttached();
    await expect(page.locator('[data-background] canvas')).toHaveCount(0);
  }
  await page.waitForTimeout(2000);
  expect(optionalRequests).toEqual([]);
  // Deferred music must remain available after a real interaction.
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as Window & { startedAudio?: string[] }).startedAudio?.some((url) => url.includes('/sounds/bgm/'))
      )
    )
    .toBe(true);
});

test('reduced motion keeps the logo lightweight even on hover', async ({ page }) => {
  const animationRequests: string[] = [];
  page.on('request', (request) => {
    if (/dotlottie|logo\.lottie/.test(request.url())) animationRequests.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'FLAMES Home', exact: true }).hover();
  await page.waitForTimeout(500);
  expect(animationRequests).toEqual([]);
});

test('music can be enabled after loading with a saved disabled preference', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bgm', 'false');
    const startedAudio: string[] = [];
    HTMLMediaElement.prototype.play = function () {
      startedAudio.push(this.src);
      return Promise.resolve();
    };
    Object.assign(window, { startedAudio });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await page.getByRole('button', { name: 'Turn on music', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as Window & { startedAudio?: string[] }).startedAudio?.some((url) => url.includes('/sounds/bgm/'))
      )
    )
    .toBe(true);
});

for (const historyCount of [0, 5]) {
  test(`calculator load stays stable with ${historyCount} saved matches`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'LayoutShift entries are supported by Chromium.');
    await page.addInitScript((count) => {
      const history = Array.from({ length: count }, (_, i) => ({
        id: `perf-${i}`,
        name1: 'Rahul',
        name2: 'Priya',
        result: 'M',
        timestamp: Date.now() - i * 60000,
      }));
      localStorage.setItem('flames-pairing-history', JSON.stringify(history));
      const shifts: number[] = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (!shift.hadRecentInput) shifts.push(shift.value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
      Object.assign(window, { measuredShifts: shifts });
    }, historyCount);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Recent matches history' })).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2000);
    const totalShift = await page.evaluate(() =>
      (window as Window & { measuredShifts?: number[] }).measuredShifts?.reduce((a, b) => a + b, 0)
    );
    expect(totalShift).toBeLessThanOrEqual(0.1);
  });
}

test('the animated game keeps the page stable through its final result', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'LayoutShift entries are supported by Chromium.');
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const shifts: { value: number; time: number }[] = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) shifts.push({ value: shift.value, time: shift.startTime });
      }
    }).observe({ type: 'layout-shift', buffered: true });
    Object.assign(window, { gameShifts: shifts });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.locator('#name1').fill('Rahul');
  await page.locator('#name2').fill('Priya');
  await page.getByRole('button', { name: /Reveal Your FLAMES/ }).click();
  await expect(page).toHaveURL(/name1=Rahul&name2=Priya/);
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(4000);
  const cls = await page.evaluate(() => {
    const shifts = (window as Window & { gameShifts?: { value: number; time: number }[] }).gameShifts || [];
    let max = 0,
      total = 0,
      start = 0,
      previous = 0;
    for (const shift of shifts) {
      if (shift.time - previous > 1000 || shift.time - start > 5000) {
        total = 0;
        start = shift.time;
      }
      total += shift.value;
      max = Math.max(max, total);
      previous = shift.time;
    }
    return max;
  });
  expect(cls).toBeLessThanOrEqual(0.1);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('#name1')).toBeVisible();
  await expect(page).not.toHaveURL(/name1=/);
});

test('the mobile game finishes a long count with the winning icon still loading', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Covers the result handoff in a narrow viewport.');
  await page.addInitScript(() => {
    const loading = new Set<HTMLMediaElement>();
    const playing = new Set<HTMLMediaElement>();
    const { load, play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.load = function () {
      if (!this.src.endsWith('/flames-count.mp3')) return load.call(this);
      loading.add(this);
      setTimeout(() => this.dispatchEvent(new Event('canplaythrough')), 700);
    };
    HTMLMediaElement.prototype.play = function () {
      if (!this.src.endsWith('/flames-count.mp3')) return play.call(this);
      playing.add(this);
      return Promise.resolve();
    };
    Object.defineProperty(window, 'countAudio', { get: () => ({ loads: loading.size, players: playing.size }) });
  });
  let releaseIcon!: () => void;
  const iconBlocked = new Promise<void>((resolve) => {
    releaseIcon = resolve;
  });
  const iconUrl = '**/assets/game/siblings.webp';
  await page.route(iconUrl, async (route) => {
    await iconBlocked;
    await route.abort().catch(() => {});
  });

  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.locator('#name1').fill('A'.repeat(50));
    await page.locator('#name2').fill('B'.repeat(50));
    const iconRequested = page.waitForRequest(iconUrl);
    await page.getByRole('button', { name: /Reveal Your FLAMES/ }).tap();
    await iconRequested;
    await expect(page.getByText('100 remaining letters', { exact: true })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('🎉 Your result is ready!', { exact: true })).toBeVisible({ timeout: 12000 });

    const card = page.getByRole('region', { name: 'FLAMES Result: Siblings' });
    const title = card.getByRole('heading', { name: 'Siblings' });
    await expect(title).toBeInViewport({ timeout: 2500 });
    await expect(card.getByText('👫', { exact: true })).toBeInViewport();
    const support = page.getByRole('button', { name: 'Support Us', exact: true });
    await expect(support).toBeVisible();
    await expect(page.locator('.support-button').filter({ has: support })).toHaveCSS('position', 'relative');
    expect(await page.evaluate(() => (window as Window & { countAudio?: unknown }).countAudio)).toEqual({
      loads: 1,
      players: 1,
    });
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('flames-pairing-history') ?? '[]').length))
      .toBe(1);
  } finally {
    releaseIcon();
  }
});

test('skipping the count shows the result without opening the hero', async ({ page }) => {
  test.setTimeout(45000);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.locator('#name1').fill('Rahul');
  await page.locator('#name2').fill('Priya');
  await page.getByRole('button', { name: /Reveal Your FLAMES/ }).click();
  await page.getByRole('button', { name: /Skip animation/ }).click();
  await expect(page.getByRole('region', { name: 'FLAMES Result: Marriage' })).toBeVisible({ timeout: 3000 });
  await expect(page.locator('[data-result-hero]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.getByRole('button', { name: 'Close share menu' }).click();
  await expect(page.getByRole('button', { name: 'Close share menu' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('#name1')).toBeEmpty();
});

test('draft validation survives edits and the result can be saved twice', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Checks the PNG download fallback in Chromium.');
  test.setTimeout(75000);
  await page.addInitScript(() => {
    localStorage.setItem('flames-analytics-consent', 'denied');
    Object.defineProperty(navigator, 'canShare', { value: () => false });
  });
  await page.route('**/rest/v1/flames_matches*', (route) => route.fulfill({ status: 200, json: [] }));
  await page.goto('/');
  const first = page.locator('#name1');
  const second = page.locator('#name2');
  const submit = page.getByRole('button', { name: /Reveal Your FLAMES/ });
  await first.fill('Rahul');
  await second.fill('   ');
  await expect(submit).toBeDisabled();
  await second.fill('Priya');
  await expect(submit).toBeEnabled();
  await first.clear();
  await expect(submit).toBeDisabled();
  await first.pressSequentially('Rahul');
  await first.press('Enter');
  await expect(page.getByRole('region', { name: /FLAMES Result:.*Marriage/i })).toBeVisible({ timeout: 45000 });
  const save = page.getByRole('button', { name: 'Save Image', exact: true });
  const images = [];
  for (let i = 0; i < 2; i++) {
    const downloaded = page.waitForEvent('download');
    await save.click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    expect(await download.failure()).toBeNull();
    images.push(await readFile(await download.path()));
    await expect(save).toBeEnabled();
  }
  expect(images[0].equals(images[1])).toBe(true);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(first).toBeEnabled();
});
