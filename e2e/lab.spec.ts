import { expect, test } from '@playwright/test';
import { SHELL } from './helpers';

test('lab draws the particle field and runs the container effects', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${SHELL}/lab`);

  const canvas = page.locator('[data-lab] canvas').first();
  await expect(canvas).toBeVisible();
  const drawn = await canvas.evaluate((element: HTMLCanvasElement) => element.width > 0);
  expect(drawn).toBe(true);

  await page.mouse.click(400, 300);
  await page.getByRole('button', { name: 'Pulse field' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/screenshots/lab.png' });

  await page.getByRole('button', { name: 'Dissolve panel' }).click();
  await expect(page.locator('[data-lab-panel]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reform panel' }).click();
  await expect(page.locator('[data-lab-panel]')).toBeVisible();

  await page.getByRole('button', { name: 'Swap content' }).click();
  await expect(page.locator('[data-lab-liquid]')).toContainText('1');
  await page.waitForTimeout(700);
  await expect(page.locator('canvas[aria-hidden="true"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('reduced motion keeps the lab static and readable', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${SHELL}/lab`);
  await page.getByRole('button', { name: 'Dissolve panel' }).click();
  await expect(page.locator('[data-lab-panel]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reform panel' }).click();
  await expect(page.locator('[data-lab-panel]')).toBeVisible();
  await context.close();
});
