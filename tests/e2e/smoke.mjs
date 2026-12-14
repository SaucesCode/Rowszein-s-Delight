/**
 * Headless Playwright + axe-core smoke test for Rowszein's Delight.
 * Serves the built frontend/dist with `vite preview` and mocks /api/* so it runs
 * deterministically in CI without a live backend or database.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FRONTEND = path.join(ROOT, 'frontend');
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const requireBase = process.env.E2E_NODE_MODULES
  ? path.join(process.env.E2E_NODE_MODULES, '_anchor.js')
  : import.meta.url;
const require = createRequire(requireBase);
const { chromium } = require('playwright');
const axe = require('axe-core');

const ALL_WEEK_OPEN = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  is_open: true,
  opens: '10:00',
  closes: '18:00',
}));

const FIXTURES = {
  settings: {
    messenger_url: 'https://m.me/rowszeinsdelight',
    facebook_url: 'https://www.facebook.com/rowszeinsdelight',
    email: 'hello@rowszeinsdelight.com',
    phone: '0917 123 4567',
    notice: '',
    orders_paused: false,
    pause_message: '',
    lead_days: 1,
    order_cutoff: '15:00',
    payment_methods: ['gcash', 'cod'],
    hours: ALL_WEEK_OPEN,
    towns: [
      { id: 1, name: 'Lucena City', fee: '40.00' },
      { id: 2, name: 'Tayabas', fee: '60.00' },
    ],
    days_off: [],
    meetup_places: [
      {
        id: 10,
        name: 'SM City Lucena, main entrance',
        note: 'Look for our pink box by the drop-off.',
        hours: ALL_WEEK_OPEN,
      },
    ],
  },
  categories: [
    { id: 1, slug: 'classic-donuts', name: 'Classic Donuts', description: 'Everyday glazes', is_active: true, sort_order: 1 },
  ],
  products: [
    {
      id: 101,
      name: 'Strawberry Sprinkle',
      description: 'Blush strawberry glaze with sprinkles.',
      price: '42.00',
      image: null,
      image_url: null,
      category: 1,
      category_name: 'Classic Donuts',
      is_available: true,
      is_featured: true,
      box_extra: '0.00',
      partner: null,
      partner_name: null,
      shape: 'donut',
    },
  ],
  boxes: {
    sizes: [{ id: 1, size: 8, price: '280.00', max_flavors: 2 }],
    assortments: [],
  },
};

function startPreview() {
  const viteBin = path.join(FRONTEND, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
  return spawn(viteBin, ['preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: FRONTEND,
    stdio: 'ignore',
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Preview server did not respond at ${url} within ${timeoutMs}ms`);
}

async function runAxe(page, label) {
  await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(async () => {
    return window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
    });
  });
  const blocking = results.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  if (blocking.length > 0) {
    const summary = blocking.map(v => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes)`).join('\n');
    throw new Error(`axe-core violations on ${label}:\n${summary}`);
  }
  console.log(`PASS axe-core (${label}): 0 serious/critical violations (${results.passes.length} rules passed)`);
}

async function installApiMocks(page, state) {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    const method = route.request().method();

    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ success: status < 400, data, message: '' }),
      });

    if (pathname === '/api/shop/settings/' && method === 'GET') return json(FIXTURES.settings);
    if (pathname === '/api/products/categories/' && method === 'GET') {
      return json({ count: FIXTURES.categories.length, next: null, previous: null, results: FIXTURES.categories });
    }
    if (pathname === '/api/products/' && method === 'GET') {
      return json({ count: FIXTURES.products.length, next: null, previous: null, results: FIXTURES.products });
    }
    if (pathname === '/api/products/boxes/' && method === 'GET') return json(FIXTURES.boxes);

    if (pathname === '/api/orders/' && method === 'POST') {
      const payload = route.request().postDataJSON();
      state.lastOrderPayload = payload;
      return json(
        {
          fulfilment: payload.fulfilment,
          fulfilment_line: `Meet-up: SM City Lucena, main entrance, ${payload.delivery_date}, 2:00 PM`,
          meetup_place_name: 'SM City Lucena, main entrance',
          meetup_place_note: 'Look for our pink box by the drop-off.',
          meetup_time: payload.meetup_time,
          number: 'RD-261214-TEST',
          token: 'demo-token-123',
          status: 'waiting',
          delivery_date: payload.delivery_date,
          town_name: '',
          items: [{ product: 101, name: 'Strawberry Sprinkle', unit_price: '42.00', quantity: 1, line_total: '42.00', partner: null }],
          boxes: [],
          subtotal: '42.00',
          delivery_fee: '0.00',
          total: '42.00',
          owner_message: '',
          created_at: new Date().toISOString(),
        },
        201,
      );
    }

    if (pathname === '/api/orders/status/demo-token-123/' && method === 'GET') {
      return json({
        fulfilment: 'meetup',
        fulfilment_line: 'Meet-up: SM City Lucena, main entrance, Sat, Dec 19, 2:00 PM',
        meetup_place_name: 'SM City Lucena, main entrance',
        meetup_place_note: 'Look for our pink box by the drop-off.',
        meetup_time: '14:00',
        number: 'RD-261214-TEST',
        status: 'confirmed',
        delivery_date: '2026-12-19',
        town_name: '',
        customer_first_name: 'Ana',
        payment_instructions: 'GCash 0917 123 4567 (Rose D.) — send receipt on Messenger.',
        items: [{ product: 101, name: 'Strawberry Sprinkle', unit_price: '42.00', quantity: 1, line_total: '42.00', partner: null }],
        boxes: [],
        subtotal: '42.00',
        delivery_fee: '0.00',
        total: '42.00',
        owner_message: '',
        created_at: new Date().toISOString(),
      });
    }

    if (pathname === '/api/auth/me/' && method === 'GET') {
      return json({ id: 1, username: 'rowszeins_delight', role: 'admin' });
    }

    if (pathname === '/api/orders/manage/' && method === 'GET') {
      return json({
        results: [
          {
            id: 1,
            fulfilment: 'meetup',
            fulfilment_line: 'Meet-up: SM City Lucena, main entrance, Sat, Dec 19, 2:00 PM',
            number: 'RD-261214-TEST',
            status: 'confirmed',
            customer_name: 'Ana Cruz',
            town_name: '',
            delivery_date: '2026-12-19',
            total: '42.00',
            created_at: new Date().toISOString(),
          },
        ],
        count: 1,
        next: null,
        previous: null,
        waiting_count: 0,
        email_problem: false,
        email_problem_text: '',
      });
    }

    if (pathname === '/api/orders/manage/prep/' && method === 'GET') {
      const targetDate = url.searchParams.get('date') || '2026-12-19';
      return json({
        date: targetDate,
        confirmed_count: 1,
        waiting_count: 0,
        delivery_count: 0,
        meetup_count: 1,
        donuts: [{ product: 101, name: 'Strawberry Sprinkle', total_quantity: 12, singles: 4, in_boxes: 8 }],
        partner_items: [],
        boxes: [{ name: 'Box of 8', size: 8, count: 1 }],
        orders: [
          {
            id: 1,
            number: 'RD-261214-TEST',
            customer_name: 'Ana Cruz',
            fulfilment: 'meetup',
            fulfilment_line: 'Meet-up: SM City Lucena, main entrance, Sat, Dec 19, 2:00 PM',
            town_name: '',
            meetup_place_name: 'SM City Lucena, main entrance',
            meetup_time: '14:00',
            note: 'Extra napkins please',
            item_count: 4,
            box_count: 1,
            total: '448.00',
          },
        ],
      });
    }

    console.error(`Unmocked API request: ${method} ${pathname}`);
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Not mocked' }) });
  });
}

async function run() {
  const server = startPreview();
  const state = { lastOrderPayload: null };
  let browser;
  try {
    await waitForServer(BASE_URL);
    browser = await chromium.launch({ headless: true });

    for (const viewport of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 375, height: 812 }]) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
      page.on('console', msg => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });

      await installApiMocks(page, state);

      // 1. Public shop + Meet-up spots
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.getByText('Strawberry Sprinkle').first().waitFor();
      await page.getByText('Meet-up spots').waitFor();
      await runAxe(page, `shop-${viewport.name}`);

      // 2. Meet-up checkout flow with locked +63 phone, calendar + time chips (run full checkout on desktop)
      if (viewport.name === 'desktop') {
        await page.locator('#case button', { hasText: 'Strawberry Sprinkle' }).first().click();
        await page.locator('.shop-box-button').click();
        const dialog = page.locator('dialog.box-sheet');
        await dialog.getByRole('button', { name: /Continue to order details/i }).click();

        await dialog.getByLabel('Your name').fill('Ana Cruz');
        const phoneInput = dialog.getByLabel('Mobile number');
        await phoneInput.fill('0917123456789');
        assert.equal(await phoneInput.inputValue(), '917 123 4567');

        await dialog.getByRole('radio', { name: 'Meet-up' }).check();
        // Single meet-up place auto-selects.
        assert.equal(await dialog.getByRole('radio', { name: /SM City Lucena/i }).isChecked(), true);

        // Pick first enabled day in the custom CheckoutCalendar.
        const firstDay = dialog.locator('.checkout-calendar-day:not([disabled])').first();
        await firstDay.waitFor();
        await firstDay.click();

        // Pick first time-slot chip.
        const firstSlot = dialog.locator('.checkout-time-chip').first();
        await firstSlot.waitFor();
        await firstSlot.click();

        await dialog.getByRole('radio', { name: 'GCash' }).check();
        await runAxe(page, 'checkout-meetup-desktop');
        await dialog.getByRole('button', { name: 'Send order' }).click();

        await dialog.getByText('RD-261214-TEST').waitFor();
        await dialog.getByRole('button', { name: /Copy tracking link/i }).waitFor();
        assert.equal(state.lastOrderPayload?.fulfilment, 'meetup');
        assert.equal(state.lastOrderPayload?.phone, '+639171234567');
        assert.equal(state.lastOrderPayload?.town, null);
        assert.equal(state.lastOrderPayload?.address, '');
        assert.ok(state.lastOrderPayload?.meetup_time);
        console.log('PASS checkout locked +63 phone + meet-up calendar + time chips + order sent');
      }

      // 3. Confirmed order status page with payment instructions
      await page.goto(`${BASE_URL}/order/demo-token-123`, { waitUntil: 'networkidle' });
      await page.getByText('How to pay').waitFor();
      await page.getByText(/GCash 0917 123 4567/).waitFor();
      await runAxe(page, `order-status-${viewport.name}`);

      // 4. Owner Orders + Prep Sheet
      if (viewport.name === 'desktop') {
        await page.goto(`${BASE_URL}/orders`, { waitUntil: 'networkidle' });
        await page.getByPlaceholder('Order # or customer').waitFor();
        await page.getByRole('button', { name: /Prep sheet/i }).click();
        await page.getByText('Donuts to bake').waitFor();
        await page.getByText('Packing checklist (1)').waitFor();
        await runAxe(page, 'owner-prep-sheet-desktop');
      }

      assert.deepEqual(errors, [], `Runtime errors on ${viewport.name}: ${errors.join('; ')}`);
      await context.close();
    }

    console.log(JSON.stringify({ browser_tests: true, axe_checked: true, failures: 0 }));
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
    server.unref();
  }
}

run()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error);
    process.exit(1);
  });
