import { chromium } from 'playwright-core';

export async function openGame({ width, height, touch = false }) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|fonts/.test(m.text()) && errors.push(m.text().slice(0, 900)));
  await page.goto(new URL('../dist/index.html', import.meta.url).href);
  await page.waitForFunction(() => window.understory, null, { timeout: 90000 }).catch((e) => {
    throw new Error(`${e.message}\n${errors.join('\n')}`);
  });
  return { browser, page, errors };
}
