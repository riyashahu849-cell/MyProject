import { expect, test } from '@playwright/test';

test('runs a deterministic lab, opens history, and compares algorithms', async ({ page }) => {
  const remoteRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) remoteRequests.push(request.url());
  });
  await page.goto('/#/live');
  await expect(page.getByRole('heading', { name: 'Live simulation' })).toBeVisible();
  await page.getByText('Server pool configuration', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Server count' }).selectOption('4');
  await page.getByRole('spinbutton', { name: 'Requests / sec' }).fill('4');
  await page.getByRole('spinbutton', { name: 'Duration milliseconds' }).fill('1000');
  await page.getByRole('slider', { name: 'Playback speed' }).fill('20');
  await page.getByRole('button', { name: 'Start run' }).click();

  await expect(page.getByText('Run completed and saved to the local database.', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-metric="Completed"]')).toHaveText('4');
  await expect(page.locator('[data-server-row]')).toHaveCount(4);
  await expect(page.locator('[data-field="completedCount"]')).toHaveText(['1', '1', '1', '1']);
  await expect(page.locator('[data-field="activeConnections"]')).toHaveText(['0', '0', '0', '0']);
  await expect(page.locator('.live-summary-section > .section-label')).toContainText('Live run summary');
  await expect(page.locator('[data-summary-status]')).toHaveText('Final');
  await expect(page.locator('[data-summary-progress-label]')).toHaveText('4 / 4');
  await expect(page.locator('[data-summary-server] strong')).toHaveText(['1', '1', '1', '1']);
  await expect(page.locator('.topology-routes path')).toHaveCount(5);
  await expect(page.locator('.server-node')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Requests served over time' })).toBeVisible();
  await expect(page.locator('#server-completed-chart')).toHaveAttribute('data-series-count', '4');
  await expect(page.locator('#server-completed-chart')).toHaveAttribute('data-sample-count', /[1-9]\d*/);
  await expect(page.locator('#server-active-chart')).toHaveAttribute('data-series-count', '4');
  await expect(page.locator('#server-active-chart')).toHaveAttribute('data-sample-count', /[1-9]\d*/);

  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('failure-recovery');
  await page.getByRole('spinbutton', { name: 'Duration milliseconds' }).fill('2000');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(page.getByText('Run completed and saved to the local database.', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.event-list').getByText('server.health_changed')).toHaveCount(2);

  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('steady');
  await page.getByRole('combobox', { name: 'Mode' }).selectOption('http');
  await page.getByRole('spinbutton', { name: 'Requests / sec' }).fill('4');
  await page.getByRole('spinbutton', { name: 'Duration milliseconds' }).fill('3000');
  await page.getByRole('slider', { name: 'Playback speed' }).fill('1');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(page.locator('.form-message')).toContainText('is live');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('[data-fail="server-1"]').click();
  await expect(page.locator('.event-list li').filter({ hasText: 'server-1' })).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('[data-recover="server-1"]').click();
  await expect(page.locator('.event-list li').filter({ hasText: 'server-1' })).toHaveCount(2);
  await expect(page.getByText('Run completed and saved to the local database.', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.getByRole('link', { name: 'Run history' }).click();
  await expect(page.getByRole('heading', { name: 'Run history' })).toBeVisible();
  await expect(page.locator('.history-row')).not.toHaveCount(0);

  await page.getByRole('link', { name: 'Compare' }).click();
  await expect(page.getByRole('heading', { name: 'Algorithm comparison' })).toBeVisible();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page.locator('[data-progress]')).toHaveText('Complete', { timeout: 10_000 });
  await expect(page.locator('.comparison-table tbody tr')).toHaveCount(4);
  await expect(page.getByText('Comparison completed and saved to the local database.', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('heading', { name: 'How this lab explains load balancing' })).toBeVisible();
  await expect(page.locator('.side-rail nav .ui-icon')).toHaveCount(6);
  const detailedGuide = page.getByRole('switch', { name: 'Show algorithm curves, scenario meanings, and mode details' });
  await expect(page.locator('[data-algorithm-curve]:visible')).toHaveCount(0);
  await detailedGuide.check();
  await expect(page.locator('[data-algorithm-curve]:visible')).toHaveCount(6);
  await expect(page.getByRole('heading', { name: 'What each workload changes' })).toBeVisible();
  await expect(page.locator('.scenario-reference article')).toHaveCount(7);
  await expect(page.locator('.mode-reference tbody tr')).toHaveCount(2);
  expect(remoteRequests).toEqual([]);
});

test('shows an actionable local-service error when startup metadata is unavailable', async ({ page }) => {
  await page.route('**/api/algorithms', (route) => route.abort());
  await page.goto('/#/live');
  await expect(page.getByRole('heading', { name: 'Start the LBS API and local database.' })).toBeVisible();
  await expect(page.getByText('npm run dev', { exact: true })).toBeVisible();
});

test('keeps controls usable and the page contained at a mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/live');
  await expect(page.getByRole('heading', { name: 'Live simulation' })).toBeVisible();
  await page.getByText('Server pool configuration', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Server count' }).selectOption('6');
  await expect(page.locator('[data-config-server]:visible')).toHaveCount(6);
  expect(await page.locator('[data-config-server]:visible input[name^="serverWeight-"]').evaluateAll((inputs) => inputs.map((input) => input.value))).toEqual(['1', '2', '3', '4', '5', '6']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  await expect(page.getByText('healthy', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'About' }).click();
  await page.getByRole('switch', { name: 'Show algorithm curves, scenario meanings, and mode details' }).check();
  await expect(page.locator('[data-algorithm-curve]:visible')).toHaveCount(6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
