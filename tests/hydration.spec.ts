import { expect, test } from '@playwright/test';

test('the first settings tap works after a delayed hydration', async ({ page }) => {
  const scripts = /\/_next\/static\/.*\.js(?:\?|$)/;
  let unblock!: () => void;
  const hydration = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  await page.route(scripts, async (route) => {
    await hydration;
    await route.continue();
  });

  const settings = page.getByRole('button', { name: 'Open settings', exact: true });
  try {
    await page.goto('/', { waitUntil: 'commit' });
    await expect(settings).toBeDisabled();
  } finally {
    unblock();
  }
  await settings.click();
  await expect(page.getByRole('switch', { name: /Switch to (dark|light) theme/ })).toBeVisible();
});

test.use({ baseURL: 'http://127.0.0.1:3000', contextOptions: { reducedMotion: 'reduce' } });

test('the Netlify hosting comment does not interrupt hydration', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const response = await request.get('/');
  expect(response.ok()).toBe(true);
  const html = await response.text();
  const comment =
    '<!-- This site is hosted on Netlify. Netlify hosting facts for this site: served via Netlify Edge. -->';
  const marked = html.replace(/(<meta charset="utf-8"\s*\/?>)/i, `$1\n${comment}\n`);
  expect(marked).not.toBe(html);
  await page.route('http://127.0.0.1:3000/', (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: marked })
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('switch', { name: /Switch to (dark|light) theme/ })).toBeVisible();
  expect(await page.evaluate(() => document.head.innerHTML.includes('This site is hosted on Netlify.'))).toBe(true);
  expect(errors).toEqual([]);
});

for (const route of ['/', '/manual', '/charts']) {
  test(`${route} hydrates without React errors when reduced motion is enabled`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // The local production build uses a placeholder backend. Keep country
    // detection deterministic without hiding application exceptions.
    await page.route('https://example.supabase.co/functions/v1/get-country', (route) =>
      route.fulfill({ json: { country: 'IN' } })
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(route);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    if (route === '/charts') {
      await expect(page.getByText('All games', { exact: true })).toBeVisible({ timeout: 20000 });
    } else {
      await page.locator('#name1').fill('Regression');
      await expect(page.locator('#name1')).toHaveValue('Regression');
    }
    expect(errors).toEqual([]);
  });
}

test('a shared calculator loads its names and allows editing after hydration', async ({ page }) => {
  await page.goto('/?name1=Rahul&name2=Priya');
  await expect(page.locator('#name1')).toHaveValue('Rahul');
  await expect(page.locator('#name2')).toHaveValue('Priya');
  await page.locator('#name1').fill('Alexandra');
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  await expect(page.locator('#name1')).toHaveValue('Alexandra');
});

test('a shared manual game hydrates and opens the saved names', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/manual?name1=Rahul&name2=Priya');
  await expect(page.getByRole('heading', { name: 'First Name: RAHUL', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Second Name: PRIYA', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('changing motion preferences preserves an in-progress calculator entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.locator('#name1').fill('Keep my name');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#name1')).toHaveValue('Keep my name');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('#name1')).toHaveValue('Keep my name');
});
