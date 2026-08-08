import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#email', { timeout: 15000 });
await page.fill('#email', 'waseemabbas8132@gmail.com');
await page.fill('#password', 'Password123!');
await page.click('button[type="submit"]');
await page.waitForURL(/customer/, { timeout: 15000 });
console.log('--- logged in, url:', page.url());

await page.goto('http://localhost:5173/pricing', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);

console.log('--- clicking Subscribe on Unlimited Images ---');
await page.getByText('Unlimited Images').waitFor();
const card = page.locator('div', { has: page.getByRole('heading', { name: 'Unlimited Images' }) }).first();

// Click the Subscribe button within the Unlimited Images card specifically
const subscribeButtons = await page.getByRole('button', { name: /Subscribe|Buy now/ }).all();
console.log('found', subscribeButtons.length, 'subscribe/buy buttons');

await page.getByRole('heading', { name: 'Unlimited Images' }).locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]').getByRole('button', { name: 'Subscribe' }).click();

await page.waitForTimeout(3000);
console.log('--- url after clicking Subscribe:', page.url());
await page.screenshot({ path: 'pw-shots/after-subscribe.png' });
console.log('CONSOLE_ERRORS:', JSON.stringify(errors));
await browser.close();
