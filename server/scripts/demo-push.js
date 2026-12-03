import { createClient } from '../clients/urd-client.js';
import { drawPage } from '../src/seed.js';

// Simulates an automated test (Playwright / CI) sending a screenshot to the hub.
// Keep the dashboard open: the new entry appears by itself.
//
// Default page is /login, whose approved baseline is the original design:
//   npm run demo:push                 -> a broken /login (REGRESSION, the test would fail)
//   npm run demo:push -- base         -> same as the baseline (PASS)
//   npm run demo:push -- minor        -> a tiny change (MINOR_DIFF)
// (/checkout is different on purpose: its approved baseline is the redesign.)
const [variant = 'broken', page = '/login', label = 'staging'] = process.argv.slice(2);
if (!['base', 'minor', 'broken'].includes(variant)) {
  console.error('Variant must be base, minor or broken.');
  process.exit(1);
}

const urd = createClient({
  baseUrl: process.env.URD_URL || 'http://localhost:8787',
  apiKey: process.env.URD_KEY || 'urd_demo_key',
  label,
  source: 'playwright'
});

let result;
try {
  result = await urd.snapshot({
    step: page,
    url: `https://shop.example.com${page}`,
    image: Buffer.from(drawPage(variant), 'base64'),
    viewport: { width: 900, height: 800 },
    meta: { tag: `CI run (${variant})`, title: page.slice(1) }
  });
} catch (e) {
  console.error(`Could not reach the hub: ${e.message}`);
  console.error('Is "npm run demo" running in another terminal?');
  process.exit(2);
}

const cmp = result.vsBaseline || result.vsPrevious;
console.log(`${page} [${label}] -> ${result.verdict}${cmp ? ` (${cmp.diffPercentage}% of pixels changed)` : ''}`);
if (result.verdict === 'REGRESSION') {
  console.log('A test using snapshotPage() would fail here.');
  process.exit(1);
}
